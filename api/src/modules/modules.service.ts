import { HttpStatus, Injectable } from '@nestjs/common';
import { and, asc, eq } from 'drizzle-orm';
import { AppException } from '../common/app-exception';
import { DatabaseService } from '../db/database.service';
import { organizationLockedModules, organizations } from '../db/schema';
import { type ProductModule, PRODUCT_MODULES } from './product-modules';
import { EntitlementsService } from '../commercial/entitlements.service';
import { isOperating, suspendedMessage } from '../organizations/organization-status';

const LABELS: Record<ProductModule, string> = { SIMULATOR: 'Simulateur', TRAINING: 'Académie', RISK: 'Risque humain', SENTINEL: 'Sentinel' };

@Injectable()
export class ModulesService {
  constructor(
    private readonly database: DatabaseService,
    private readonly entitlements: EntitlementsService,
  ) {}

  async lockedFor(organizationId: string): Promise<ProductModule[]> {
    const rows = await this.database.client.select({ module: organizationLockedModules.module }).from(organizationLockedModules).where(eq(organizationLockedModules.organizationId, organizationId));
    return rows.map((r) => r.module);
  }

  /** Every organization with the modules locked for it — the Humely team's view of what each client has bought.
   * `requestedPlan` is what the prospect configured on /tarification before signing up (see
   * auth/requested-plan.ts) — surfaced here so it's actually usable by whoever sets up the real commercial
   * terms, instead of sitting unread in a column nobody looks at. */
  async listOrganizations() {
    const orgs = await this.database.client.select({ id: organizations.id, name: organizations.name, requestedPlan: organizations.requestedPlan }).from(organizations).orderBy(asc(organizations.name));
    const locks = await this.database.client.select().from(organizationLockedModules);
    return orgs.map((org) => ({ ...org, locked: locks.filter((l) => l.organizationId === org.id).map((l) => l.module) }));
  }

  /** The single chokepoint every product-module access goes through — whether triggered by an HTTP request
   * (via ModuleGuard), a cron-driven program run, or an AI assistant tool. Gates, in order: an organisation its owner suspended or archived; a module
   * Humely staff explicitly locked (organizationLockedModules — unrelated to billing, can lock out a paying customer too, e.g. for a contractual
   * reason); whether the organisation may use the product at all (subscription, trial, payment grace, partner or contract billing); then whether its
   * OFFER includes the module. The last two come from ONE place, commercial/entitlements.ts, so a module, a feature, a seat cap and a quota can never
   * disagree about what the organisation bought (grants — a beta, a contract term — are part of that answer). */
  async assertEnabled(organizationId: string, module: ProductModule, options: { write?: boolean } = {}) {
    const [[locked], [organization], resolved] = await Promise.all([
      this.database.client
        .select({ module: organizationLockedModules.module })
        .from(organizationLockedModules)
        .where(and(eq(organizationLockedModules.organizationId, organizationId), eq(organizationLockedModules.module, module))),
      this.database.client.select({ status: organizations.status }).from(organizations).where(eq(organizations.id, organizationId)),
      this.entitlements.resolve(organizationId),
    ]);
    if (organization && !isOperating(organization.status)) {
      throw new AppException('ORGANIZATION_SUSPENDED', suspendedMessage(organization.status), HttpStatus.FORBIDDEN);
    }
    if (locked) {
      throw new AppException('MODULE_NOT_ENABLED', `Le module ${LABELS[module]} n'est pas activé pour votre organisation. Contactez l'équipe Humely.`, HttpStatus.FORBIDDEN);
    }
    if (!resolved.hasAccess) {
      throw new AppException('SUBSCRIPTION_REQUIRED', `Votre période d'essai est terminée. Ajoutez un moyen de paiement pour continuer à utiliser le module ${LABELS[module]}.`, HttpStatus.PAYMENT_REQUIRED);
    }
    // `write` is true unless a caller says it only reads: cron jobs, AI tools and services are actions, and a consult-only organisation (READ_ONLY) must run none.
    if (resolved.readOnly && (options.write ?? true)) throw EntitlementsService.readOnly(resolved, `le module ${LABELS[module]}`);
    if (!resolved.modules.includes(module)) throw this.entitlements.moduleNotIncluded(module, resolved.effectivePlan);
  }

  /**
   * The subscription gate alone — for paid features that belong to no single module. Same rule and same 402 as the access gate of assertEnabled.
   */
  async assertProductAccess(organizationId: string, featureLabel: string, options: { write?: boolean } = {}) {
    const [organization] = await this.database.client.select({ status: organizations.status }).from(organizations).where(eq(organizations.id, organizationId));
    if (organization && !isOperating(organization.status)) {
      throw new AppException('ORGANIZATION_SUSPENDED', suspendedMessage(organization.status), HttpStatus.FORBIDDEN);
    }
    const resolved = await this.entitlements.resolve(organizationId);
    if (!resolved.hasAccess) throw EntitlementsService.subscriptionRequired(featureLabel);
    if (resolved.readOnly && (options.write ?? true)) throw EntitlementsService.readOnly(resolved, featureLabel);
  }

  async setLocked(organizationId: string, module: ProductModule, locked: boolean, actorId: string) {
    if (locked) {
      await this.database.client
        .insert(organizationLockedModules)
        .values({ organizationId, module, lockedBy: actorId })
        .onConflictDoNothing();
    } else {
      await this.database.client.delete(organizationLockedModules).where(and(eq(organizationLockedModules.organizationId, organizationId), eq(organizationLockedModules.module, module)));
    }
    return this.lockedFor(organizationId);
  }

  isProductModule(value: string): value is ProductModule {
    return (PRODUCT_MODULES as readonly string[]).includes(value);
  }
}
