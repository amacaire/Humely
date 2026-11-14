import { BadRequestException, ConflictException, Injectable, NotFoundException } from '@nestjs/common';
import { and, desc, eq, gt, isNull, or, sql } from 'drizzle-orm';
import { AuditService } from '../audit/audit.service';
import { DatabaseService } from '../db/database.service';
import { auditLogs, entitlementGrants, organizations, partnerClientBilling } from '../db/schema';
import { ACTIVE_PRICE_BOOK, PLAN_IDS, SELF_SERVE_PLAN_IDS, type PlanId, type SelfServePlanId, type BillingPeriod } from './catalog';
import { resolvePhase, validateGrantInput, type BillingMode, type GrantSource } from './entitlements';
import { EntitlementsService } from './entitlements.service';
import { quote } from './pricing-engine';
import { QuotaService } from './quota.service';
import { SeatsService } from './seats.service';

const DAY_MS = 24 * 60 * 60 * 1000;
export const COMMERCE_AUDIT_ACTIONS = ['ENTITLEMENT_GRANTED', 'ENTITLEMENT_REVOKED', 'TRIAL_EXTENDED', 'BILLING_MODE_CHANGED', 'BILLING_RESYNCED'] as const;

/**
 * The commercial administration, reserved to Humely staff (PlatformAdminGuard on the controller; an ordinary organisation administrator never reaches it).
 * Every write is recorded in the PLATFORM audit log (organizationId null, kept five years) with who, what, why and the before/after, and re-materialises the
 * organisation's seat cap. Nothing here touches Stripe: a subscription is only ever changed by its owner or by Stripe itself.
 */
@Injectable()
export class AdminCommerceService {
  constructor(
    private readonly database: DatabaseService,
    private readonly entitlements: EntitlementsService,
    private readonly seats: SeatsService,
    private readonly quotas: QuotaService,
    private readonly audit: AuditService,
  ) {}

  private async requireOrg(organizationId: string) {
    const [org] = await this.database.client.select().from(organizations).where(eq(organizations.id, organizationId));
    if (!org) throw new NotFoundException('Organisation introuvable.');
    return org;
  }

  /** One page of organisations with their commercial state. Filters are by name and billing mode; the phase is computed per row with the same rule as every gate. */
  async list(input: { search?: string; billingMode?: string; page?: number }) {
    const page = Math.max(1, input.page ?? 1);
    const limit = 50;
    const search = input.search?.trim() ? `%${input.search.trim().replace(/[%_\\]/g, (c) => `\\${c}`)}%` : null;
    const mode = ['DIRECT', 'PARTNER', 'CONTRACT'].includes(input.billingMode ?? '') ? input.billingMode! : null;
    const rows = await this.database.client.execute(sql`
      select o.id, o.name, o.created_at, o.status, o.billing_mode, o.subscription_plan, o.subscription_status, o.subscription_billing, o.subscription_employees,
             o.seat_limit, o.trial_ends_at, o.subscription_current_period_end, o.subscription_cancel_at_period_end, o.past_due_since,
             pcb.plan as partner_plan, pcb.seat_cap as partner_seat_cap,
             (select count(*) from employees e where e.organization_id = o.id and e.status = 'ACTIVE' and e.deleted_at is null and e.email not like '%@deleted.invalid')::int as billable,
             (select count(*) from entitlement_grants g where g.organization_id = o.id and g.revoked_at is null and (g.expires_at is null or g.expires_at > now()))::int as grants
      from organizations o left join partner_client_billing pcb on pcb.organization_id = o.id
      where (${search}::text is null or o.name ilike ${search}) and (${mode}::text is null or o.billing_mode = ${mode})
      order by o.created_at desc limit ${limit + 1} offset ${(page - 1) * limit}`);
    const now = new Date();
    const items = (rows as unknown as Array<Record<string, unknown>>).slice(0, limit).map((r) => {
      const { phase, hasAccess } = resolvePhase({
        plan: (r.subscription_plan as string | null) ?? null, subscriptionStatus: (r.subscription_status as string | null) ?? null, trialEndsAt: r.trial_ends_at ? new Date(r.trial_ends_at as string) : null,
        currentPeriodEnd: r.subscription_current_period_end ? new Date(r.subscription_current_period_end as string) : null, cancelAtPeriodEnd: Boolean(r.subscription_cancel_at_period_end),
        pastDueSince: r.past_due_since ? new Date(r.past_due_since as string) : null, subscriptionEmployees: (r.subscription_employees as number | null) ?? null,
        billingMode: r.billing_mode as BillingMode, partnerPlan: (r.partner_plan as string | null) ?? null, partnerSeatCap: (r.partner_seat_cap as number | null) ?? null, orgStatus: r.status as string,
      }, now);
      return {
        id: r.id, name: r.name, createdAt: r.created_at, status: r.status, billingMode: r.billing_mode, plan: r.subscription_plan, subscriptionStatus: r.subscription_status, billing: r.subscription_billing,
        paidEmployees: r.subscription_employees, billable: r.billable, seatLimit: r.seat_limit, trialEndsAt: r.trial_ends_at, partnerPlan: r.partner_plan, grants: r.grants, phase, hasAccess,
      };
    });
    return { page, hasMore: (rows as unknown as unknown[]).length > limit, items };
  }

  /** Everything staff need to understand one organisation's commercial situation, including its exceptions and the commercial history. */
  async detail(organizationId: string) {
    const org = await this.requireOrg(organizationId);
    const [resolved, seats, ai, grants, history] = await Promise.all([
      this.entitlements.resolve(organizationId),
      this.seats.status(organizationId),
      this.quotas.usage(organizationId, 'ai.requests'),
      this.database.client.select().from(entitlementGrants).where(eq(entitlementGrants.organizationId, organizationId)).orderBy(desc(entitlementGrants.createdAt)),
      this.database.client.select({ id: auditLogs.id, action: auditLogs.action, actorEmail: auditLogs.actorEmail, metadata: auditLogs.metadata, createdAt: auditLogs.createdAt }).from(auditLogs)
        .where(and(eq(auditLogs.resourceId, organizationId), or(isNull(auditLogs.organizationId), eq(auditLogs.organizationId, organizationId)), sql`(${auditLogs.action} like 'BILLING_%' or ${auditLogs.action} like 'ENTITLEMENT_%' or ${auditLogs.action} = 'TRIAL_EXTENDED')`))
        .orderBy(desc(auditLogs.createdAt)).limit(40),
    ]);
    const now = Date.now();
    return {
      organization: {
        id: org.id, name: org.name, status: org.status, createdAt: org.createdAt, billingMode: org.billingMode, plan: org.subscriptionPlan, subscriptionStatus: org.subscriptionStatus, billing: org.subscriptionBilling,
        paidEmployees: org.subscriptionEmployees, catalogVersion: org.subscriptionCatalogVersion, cancelAtPeriodEnd: org.subscriptionCancelAtPeriodEnd, currentPeriodEnd: org.subscriptionCurrentPeriodEnd,
        trialEndsAt: org.trialEndsAt, pastDueSince: org.pastDueSince, seatLimit: org.seatLimit, stripeCustomerId: org.stripeCustomerId, stripeSubscriptionId: org.stripeSubscriptionId,
      },
      resolved: { phase: resolved.phase, hasAccess: resolved.hasAccess, effectivePlan: resolved.effectivePlan, modules: resolved.modules, features: resolved.features, sources: resolved.sources, seatLimit: resolved.seatLimit, trialDaysLeft: resolved.trialDaysLeft },
      seats,
      aiUsage: ai,
      grants: grants.map((g) => ({ ...g, active: g.revokedAt === null && g.startsAt.getTime() <= now && (g.expiresAt === null || g.expiresAt.getTime() > now) })),
      history,
    };
  }

  /** A traceable exception: a beta access, a temporary feature, a raised seat cap, a larger AI quota. Never edits an existing grant: revoke and grant again. */
  async grant(actorEmail: string, organizationId: string, input: { kind: string; key: string; value?: unknown; expiresAt?: string | null; reason: string; source?: GrantSource }) {
    await this.requireOrg(organizationId);
    const checked = validateGrantInput({ kind: input.kind, key: input.key, value: input.value, expiresAt: input.expiresAt ?? null, reason: input.reason });
    if (!checked.ok) throw new BadRequestException(checked.error);
    const expiresAt = input.expiresAt ? new Date(input.expiresAt) : null;
    if (expiresAt && expiresAt.getTime() <= Date.now()) throw new BadRequestException('La date de fin doit être dans le futur.');
    const source: GrantSource = (['ADMIN', 'CONTRACT', 'BETA', 'PARTNER', 'TRIAL'] as const).includes(input.source as GrantSource) ? (input.source as GrantSource) : 'ADMIN';
    const [row] = await this.database.client.insert(entitlementGrants).values({
      organizationId, kind: input.kind, key: input.key, value: input.value as never, source, reason: input.reason.trim().slice(0, 300), grantedBy: actorEmail, expiresAt,
    }).returning();
    await this.entitlements.sync(organizationId);
    await this.audit.record({ organizationId: null, actorEmail, action: 'ENTITLEMENT_GRANTED', resourceType: 'organization', resourceId: organizationId, metadata: { grantId: row.id, kind: row.kind, key: row.key, value: row.value, source, reason: row.reason, expiresAt: expiresAt?.toISOString() ?? null } });
    return row;
  }

  async revoke(actorEmail: string, organizationId: string, grantId: string) {
    const [row] = await this.database.client.update(entitlementGrants).set({ revokedAt: new Date(), revokedBy: actorEmail })
      .where(and(eq(entitlementGrants.id, grantId), eq(entitlementGrants.organizationId, organizationId), isNull(entitlementGrants.revokedAt))).returning();
    if (!row) throw new NotFoundException('Exception introuvable ou déjà révoquée.');
    await this.entitlements.sync(organizationId);
    await this.audit.record({ organizationId: null, actorEmail, action: 'ENTITLEMENT_REVOKED', resourceType: 'organization', resourceId: organizationId, metadata: { grantId, kind: row.kind, key: row.key } });
    return row;
  }

  /** Exceptional extension of the free trial, counted from the later of now and the current end: never shortens, never reopens a paying organisation. */
  async extendTrial(actorEmail: string, organizationId: string, input: { days: number; reason: string }) {
    const org = await this.requireOrg(organizationId);
    if (!Number.isInteger(input.days) || input.days < 1 || input.days > 90) throw new BadRequestException('La prolongation doit être de 1 à 90 jours.');
    if (typeof input.reason !== 'string' || input.reason.trim().length < 3) throw new BadRequestException('Indiquez la raison de cette prolongation.');
    if (org.subscriptionStatus && ['active', 'trialing'].includes(org.subscriptionStatus)) throw new ConflictException('Cette organisation a un abonnement actif : il n’y a pas d’essai à prolonger.');
    const from = Math.max(Date.now(), org.trialEndsAt?.getTime() ?? 0);
    const next = new Date(from + input.days * DAY_MS);
    await this.database.client.update(organizations).set({ trialEndsAt: next }).where(eq(organizations.id, organizationId));
    await this.entitlements.sync(organizationId);
    await this.audit.record({ organizationId: null, actorEmail, action: 'TRIAL_EXTENDED', resourceType: 'organization', resourceId: organizationId, metadata: { days: input.days, reason: input.reason.trim().slice(0, 300), from: org.trialEndsAt?.toISOString() ?? null, to: next.toISOString() } });
    return { trialEndsAt: next.toISOString() };
  }

  /**
   * Puts an organisation under a negotiated Entreprise CONTRACT (or any plan, at a contracted headcount, until a date), or brings it back to ordinary direct
   * billing. Refused while a Stripe subscription is live: two billing systems for one organisation would bill it twice.
   */
  async setBilling(actorEmail: string, organizationId: string, input: { mode: 'DIRECT' | 'CONTRACT'; plan?: string; employees?: number | null; endsAt?: string | null; reason: string }) {
    const org = await this.requireOrg(organizationId);
    if (typeof input.reason !== 'string' || input.reason.trim().length < 3) throw new BadRequestException('Indiquez la raison de ce changement.');
    if (org.stripeSubscriptionId && ['active', 'trialing', 'past_due', 'incomplete'].includes(org.subscriptionStatus ?? '')) {
      throw new ConflictException('Cette organisation a un abonnement Stripe en cours : résiliez-le d’abord, pour ne pas la facturer deux fois.');
    }
    if (org.billingMode === 'PARTNER') throw new ConflictException('Cette organisation est facturée par un revendeur : sortez-la de la facturation revendeur d’abord.');
    let values: Partial<typeof organizations.$inferInsert>;
    if (input.mode === 'CONTRACT') {
      if (!(PLAN_IDS as readonly string[]).includes(input.plan ?? '')) throw new BadRequestException('Offre du contrat inconnue.');
      if (input.employees != null && (!Number.isInteger(input.employees) || input.employees < 1 || input.employees > 100_000)) throw new BadRequestException('Effectif du contrat invalide.');
      const endsAt = input.endsAt ? new Date(input.endsAt) : null;
      if (input.endsAt && Number.isNaN(endsAt!.getTime())) throw new BadRequestException('Date de fin de contrat invalide.');
      values = { billingMode: 'CONTRACT', subscriptionPlan: input.plan as PlanId, subscriptionEmployees: input.employees ?? null, subscriptionCurrentPeriodEnd: endsAt, subscriptionStatus: null, subscriptionBilling: null, subscriptionCatalogVersion: null };
    } else {
      values = { billingMode: 'DIRECT', subscriptionPlan: null, subscriptionEmployees: null, subscriptionCurrentPeriodEnd: null, subscriptionStatus: null, subscriptionBilling: null };
    }
    await this.database.client.update(organizations).set(values).where(eq(organizations.id, organizationId));
    await this.entitlements.sync(organizationId);
    await this.audit.record({ organizationId: null, actorEmail, action: 'BILLING_MODE_CHANGED', resourceType: 'organization', resourceId: organizationId, metadata: { from: { mode: org.billingMode, plan: org.subscriptionPlan }, to: { mode: input.mode, plan: input.plan ?? null, employees: input.employees ?? null, endsAt: input.endsAt ?? null }, reason: input.reason.trim().slice(0, 300) } });
    return this.detail(organizationId);
  }

  async resync(actorEmail: string, organizationId: string) {
    await this.requireOrg(organizationId);
    const limit = await this.entitlements.sync(organizationId);
    await this.audit.record({ organizationId: null, actorEmail, action: 'BILLING_RESYNCED', resourceType: 'organization', resourceId: organizationId, metadata: { seatLimit: limit } });
    return { seatLimit: limit };
  }

  /** Portfolio-level figures for the commercial dashboard. The recurring revenue is an ESTIMATE from the catalogue (direct subscriptions only), never an accounting figure. */
  async summary() {
    const rows = await this.database.client
      .select({ plan: organizations.subscriptionPlan, status: organizations.subscriptionStatus, billing: organizations.subscriptionBilling, employees: organizations.subscriptionEmployees, version: organizations.subscriptionCatalogVersion, mode: organizations.billingMode, trialEndsAt: organizations.trialEndsAt })
      .from(organizations)
      .where(gt(organizations.createdAt, new Date(0)));
    const byPlan: Record<string, { organizations: number; employees: number; mrrCents: number }> = {};
    const phases: Record<string, number> = {};
    let mrrCents = 0;
    const now = new Date();
    for (const r of rows) {
      const { phase } = resolvePhase({ plan: r.plan, subscriptionStatus: r.status, trialEndsAt: r.trialEndsAt, currentPeriodEnd: null, cancelAtPeriodEnd: false, pastDueSince: null, subscriptionEmployees: r.employees, billingMode: r.mode as BillingMode, partnerPlan: null, partnerSeatCap: null, orgStatus: 'ACTIVE' }, now);
      phases[phase] = (phases[phase] ?? 0) + 1;
      if (phase !== 'SUBSCRIBED' || !r.plan || !r.employees || !(SELF_SERVE_PLAN_IDS as readonly string[]).includes(r.plan)) continue;
      const q = quote({ plan: r.plan as SelfServePlanId, employees: r.employees, billing: (r.billing as BillingPeriod) ?? 'monthly', bookVersion: r.version ?? ACTIVE_PRICE_BOOK });
      const slot = (byPlan[r.plan] ??= { organizations: 0, employees: 0, mrrCents: 0 });
      slot.organizations += 1; slot.employees += r.employees; slot.mrrCents += q.baseMonthlyCents; mrrCents += q.baseMonthlyCents;
    }
    return { organizations: rows.length, phases, byPlan, estimatedMrrCents: mrrCents, estimate: true, partnerBilledOrganizations: rows.filter((r) => r.mode === 'PARTNER').length, contractOrganizations: rows.filter((r) => r.mode === 'CONTRACT').length };
  }

  /** The partner-billed clients of one reseller, for the staff's view of a wholesale account. */
  async partnerClients(partnerUserId: string) {
    return this.database.client.select({ organizationId: partnerClientBilling.organizationId, plan: partnerClientBilling.plan, seatCap: partnerClientBilling.seatCap, name: organizations.name })
      .from(partnerClientBilling).innerJoin(organizations, eq(organizations.id, partnerClientBilling.organizationId)).where(eq(partnerClientBilling.partnerUserId, partnerUserId));
  }
}
