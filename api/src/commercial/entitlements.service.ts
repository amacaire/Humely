import { HttpStatus, Injectable } from '@nestjs/common';
import { and, eq, isNull } from 'drizzle-orm';
import { AppException } from '../common/app-exception';
import { DatabaseService } from '../db/database.service';
import { entitlementGrants, organizations, partnerClientBilling } from '../db/schema';
import { FEATURES, MODULE_LABELS, PLAN_MARKETING, cheapestPlanWith, type Feature, type PlanId, type ProductModule } from './catalog';
import { resolveEntitlements, type CommercialState, type Grant, type GrantKind, type GrantSource, type Resolved, type BillingMode } from './entitlements';

/** An organisation that does not exist (deleted mid-request) resolves to "no access" rather than throwing: the caller's own tenant check reports the 404. */
const NOBODY: Resolved = resolveEntitlements(
  { plan: null, subscriptionStatus: null, trialEndsAt: new Date(0), currentPeriodEnd: null, cancelAtPeriodEnd: false, pastDueSince: null, subscriptionEmployees: null, billingMode: 'DIRECT', partnerPlan: null, partnerSeatCap: null, orgStatus: 'ARCHIVED' },
  [],
  new Date(),
);

/**
 * The server-side authority on "what may this organisation use right now". Every product-module gate (ModulesService), every paid-feature gate
 * (FeatureGuard, background jobs, AI tools), the seat cap and the quota windows read what the pure resolver (commercial/entitlements.ts) computes
 * from the organisation's real state: nothing is decided in the browser, and nothing is cached past a request, so a cancellation, an exception or
 * a plan change takes effect on the next call.
 */
@Injectable()
export class EntitlementsService {
  constructor(private readonly database: DatabaseService) {}

  async loadState(organizationId: string): Promise<{ state: CommercialState; grants: Grant[] } | null> {
    const [org] = await this.database.client
      .select({
        plan: organizations.subscriptionPlan, status: organizations.subscriptionStatus, trialEndsAt: organizations.trialEndsAt, periodEnd: organizations.subscriptionCurrentPeriodEnd,
        cancel: organizations.subscriptionCancelAtPeriodEnd, pastDueSince: organizations.pastDueSince, employees: organizations.subscriptionEmployees,
        billingMode: organizations.billingMode, orgStatus: organizations.status,
      })
      .from(organizations)
      .where(eq(organizations.id, organizationId));
    if (!org) return null;
    const [partner] = org.billingMode === 'PARTNER'
      ? await this.database.client.select({ plan: partnerClientBilling.plan, cap: partnerClientBilling.seatCap }).from(partnerClientBilling).where(eq(partnerClientBilling.organizationId, organizationId))
      : [];
    const rows = await this.database.client.select().from(entitlementGrants).where(and(eq(entitlementGrants.organizationId, organizationId), isNull(entitlementGrants.revokedAt)));
    return {
      state: {
        plan: org.plan, subscriptionStatus: org.status, trialEndsAt: org.trialEndsAt, currentPeriodEnd: org.periodEnd, cancelAtPeriodEnd: org.cancel, pastDueSince: org.pastDueSince,
        subscriptionEmployees: org.employees, billingMode: (org.billingMode as BillingMode) ?? 'DIRECT', partnerPlan: partner?.plan ?? null, partnerSeatCap: partner?.cap ?? null, orgStatus: org.orgStatus,
      },
      grants: rows.map((r): Grant => ({
        id: r.id, kind: r.kind as GrantKind, key: r.key, value: r.value as Grant['value'], source: r.source as GrantSource, reason: r.reason,
        startsAt: r.startsAt, expiresAt: r.expiresAt, revokedAt: r.revokedAt,
      })),
    };
  }

  async resolve(organizationId: string, now: Date = new Date()): Promise<Resolved> {
    const loaded = await this.loadState(organizationId);
    return loaded ? resolveEntitlements(loaded.state, loaded.grants, now) : NOBODY;
  }

  /** The 402 every gate answers once the trial is over (or the subscription has lapsed) with nothing paid. */
  static subscriptionRequired(what: string): AppException {
    return new AppException('SUBSCRIPTION_REQUIRED', `Votre période d'essai est terminée. Ajoutez un moyen de paiement pour continuer à utiliser ${what}.`, HttpStatus.PAYMENT_REQUIRED);
  }

  /**
   * The 402 a WRITE gets while the data is only consultable (the trial is over, no subscription): nothing is created, launched or sent, but everything can still be
   * read, exported, and the offer chosen. The message says until when the data stays consultable.
   */
  static readOnly(resolved: Resolved, what: string): AppException {
    const until = resolved.readOnlyEndsAt ? resolved.readOnlyEndsAt.toLocaleDateString('fr-FR', { day: 'numeric', month: 'long', year: 'numeric', timeZone: 'Europe/Paris' }) : null;
    return new AppException(
      'READ_ONLY',
      `Votre période d'essai est terminée : vos données restent consultables${until ? ` jusqu'au ${until}` : ''}, mais ${what} demande une offre. Choisissez-en une pour continuer.`,
      HttpStatus.PAYMENT_REQUIRED,
      { readOnlyEndsAt: resolved.readOnlyEndsAt?.toISOString() ?? null },
    );
  }

  /**
   * Throws unless the organisation may use `feature` right now. The error carries what the interface needs to offer the right upgrade. `write` is true by default:
   * a background job or a service call is an action, and an organisation that can only consult its data (READ_ONLY) must not run one. HTTP reads say `write: false`.
   */
  async assertFeature(organizationId: string, feature: Feature, options: { write?: boolean } = {}): Promise<Resolved> {
    const r = await this.resolve(organizationId);
    if (!r.hasAccess) throw EntitlementsService.subscriptionRequired(FEATURES[feature].label);
    if (r.readOnly && (options.write ?? true)) throw EntitlementsService.readOnly(r, FEATURES[feature].label.toLowerCase());
    if (!r.features.includes(feature)) {
      const required = cheapestPlanWith('feature', feature);
      const current = r.effectivePlan ? PLAN_MARKETING[r.effectivePlan].name : null;
      throw new AppException(
        'FEATURE_NOT_INCLUDED',
        `${FEATURES[feature].label} n'est pas inclus dans votre offre${current ? ` ${current}` : ''}${required ? ` : il l'est dans l'offre ${PLAN_MARKETING[required].name}` : ''}. Comparez les offres depuis Paramètres > Abonnement.`,
        HttpStatus.FORBIDDEN,
        { feature, requiredPlan: required, currentPlan: r.effectivePlan },
      );
    }
    return r;
  }

  /** Same decision without throwing: for background jobs and for features that degrade instead of failing (the dashboard card, the League). */
  async can(organizationId: string, feature: Feature, options: { write?: boolean } = {}): Promise<boolean> {
    const r = await this.resolve(organizationId);
    if (r.readOnly && (options.write ?? true)) return false;
    return r.hasAccess && r.features.includes(feature);
  }

  async canModule(organizationId: string, module: ProductModule, options: { write?: boolean } = {}): Promise<boolean> {
    const r = await this.resolve(organizationId);
    if (r.readOnly && (options.write ?? true)) return false;
    return r.hasAccess && r.modules.includes(module);
  }

  moduleNotIncluded(module: ProductModule, plan: PlanId | null): AppException {
    const required = cheapestPlanWith('module', module);
    const name = plan ? PLAN_MARKETING[plan].name : null;
    return new AppException(
      'MODULE_NOT_INCLUDED_IN_PLAN',
      `Le module ${MODULE_LABELS[module]} n'est pas inclus dans votre offre${name ? ` ${name}` : ''}${required ? ` : il l'est dans l'offre ${PLAN_MARKETING[required].name}` : ''}. Changez d'offre depuis Paramètres > Abonnement pour y accéder.`,
      HttpStatus.FORBIDDEN,
      { module, requiredPlan: required, currentPlan: plan },
    );
  }

  /**
   * Writes the seat cap the database trigger enforces, from the resolved entitlements. Called whenever an input changes (subscription synced, grant
   * added or revoked, partner assignment, trial extended) and nightly (a grant that expired lowers the cap back). Idempotent, one UPDATE.
   */
  async sync(organizationId: string): Promise<number | null> {
    const r = await this.resolve(organizationId);
    // An organisation with no access has nothing to cap: it cannot add people anyway, and a cap of 0 would make restoring access awkward.
    const limit = r.hasAccess ? r.seatLimit : null;
    await this.database.client.update(organizations).set({ seatLimit: limit }).where(eq(organizations.id, organizationId));
    return limit;
  }
}
