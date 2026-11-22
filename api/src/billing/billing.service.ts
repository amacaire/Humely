import { HttpStatus, Injectable, Logger, NotFoundException } from '@nestjs/common';
import { and, eq, sql } from 'drizzle-orm';
import type Stripe from 'stripe';
import { AuditService } from '../audit/audit.service';
import { ACTIVE_PRICE_BOOK, COMMERCIAL_RULES, PLAN_MARKETING, SELF_SERVE_PLAN_IDS, priceBook, selfServeCeiling, type BillingPeriod, type SelfServePlanId } from '../commercial/catalog';
import { EntitlementsService } from '../commercial/entitlements.service';
import { quote, seatChangeImpact, type Quote } from '../commercial/pricing-engine';
import { QuotaService } from '../commercial/quota.service';
import { SeatsService } from '../commercial/seats.service';
import { AppException } from '../common/app-exception';
import { DatabaseService } from '../db/database.service';
import { organizations, stripeWebhookEvents } from '../db/schema';
import { groupKeys } from '../notifications/notification-rules';
import { NotificationsService } from '../notifications/notifications.service';
import { BillingMailService } from './billing-mail.service';
import { paymentFailedEmail } from './billing-email';
import { planChangeTiming } from './change-policy';
import { cancelSubscriptionIfLive, needsStripeCancellation } from './erasure';
import { StripeClientService } from './stripe-client.service';
import { buildCheckoutParams, buildSchedulePhases, buildSubscriptionUpdateParams, portalSessionParams, productName } from './stripe-params';
import { subscriptionToColumns } from './subscription-sync';

const appBaseUrl = () => (process.env.APP_URL ?? 'http://localhost:3000').replace(/\/+$/, '');
const MANAGE = 'organization.settings.manage';
/** Subscription states in which a second Checkout would create a second, double-billed subscription. */
const LIVE_STATUSES = new Set(['active', 'trialing', 'past_due', 'incomplete']);

type DbTransaction = Parameters<Parameters<DatabaseService['client']['transaction']>[0]>[0];

export type BillingStatus = {
  configured: boolean;
  hasCustomer: boolean;
  status: string | null;
  plan: SelfServePlanId | null;
  billing: BillingPeriod | null;
  currentPeriodEnd: string | null;
  trialEndsAt: string | null;
  /** Whether the product is usable right now: the SAME resolver every server-side gate reads (surfaced so the UI can warn before the fact, never as enforcement). */
  hasProductAccess: boolean;
  phase: string;
  billingMode: string;
  cancelAtPeriodEnd: boolean;
  paidEmployees: number | null;
  catalogVersion: string | null;
  graceEndsAt: string | null;
  /** A price-lowering change waiting for the renewal (null when none). */
  pendingChange: { plan: SelfServePlanId; employees: number | null; billing: BillingPeriod | null; effectiveAt: string | null } | null;
};

@Injectable()
export class BillingService {
  private readonly logger = new Logger(BillingService.name);

  constructor(
    private readonly database: DatabaseService,
    private readonly stripe: StripeClientService,
    private readonly entitlements: EntitlementsService,
    private readonly seats: SeatsService,
    private readonly quotas: QuotaService,
    private readonly audit: AuditService,
    private readonly notifications: NotificationsService,
    private readonly billingMail: BillingMailService,
  ) {}

  private async requireOrganization(organizationId: string) {
    const [organization] = await this.database.client.select().from(organizations).where(eq(organizations.id, organizationId));
    if (!organization) throw new NotFoundException('Organisation introuvable.');
    return organization;
  }

  /**
   * Ends the organisation's Stripe subscription before its data is erased (OrganizationDeletionService.executeDeletion), so a customer is
   * never billed for an organisation that no longer exists. Throws — and the erasure stops, nothing lost — when a subscription exists but
   * Stripe is not configured or cannot be reached. A subscription Stripe already ended (or no longer knows) counts as done.
   */
  async cancelSubscriptionForErasure(organizationId: string): Promise<{ cancelled: boolean; subscriptionId: string | null }> {
    const organization = await this.requireOrganization(organizationId);
    const subscriptionId = organization.stripeSubscriptionId;
    if (!needsStripeCancellation(subscriptionId, organization.subscriptionStatus)) return { cancelled: false, subscriptionId: subscriptionId ?? null };
    if (!this.stripe.configured()) {
      throw new AppException('STRIPE_NOT_CONFIGURED', 'Cette organisation a un abonnement Stripe actif, mais la facturation n’est pas configurée sur ce serveur : résiliez l’abonnement depuis Stripe, puis relancez la suppression.', 503);
    }
    try {
      return await cancelSubscriptionIfLive(this.stripe.require().subscriptions, subscriptionId, organization.subscriptionStatus);
    } catch (error) {
      this.logger.error(`Stripe subscription ${subscriptionId} could not be cancelled for organization ${organizationId}: ${(error as Error).message}`);
      throw new AppException('STRIPE_CANCEL_FAILED', 'L’abonnement Stripe n’a pas pu être résilié : la suppression est suspendue pour ne pas facturer une organisation effacée. Réessayez dans quelques instants.', 502);
    }
  }

  // ── Reading ───────────────────────────────────────────────────────────────────────────────────────────────────────────────────────

  async getStatus(organizationId: string): Promise<BillingStatus> {
    const organization = await this.requireOrganization(organizationId);
    const resolved = await this.entitlements.resolve(organizationId);
    return {
      configured: this.stripe.configured(),
      hasCustomer: Boolean(organization.stripeCustomerId),
      status: organization.subscriptionStatus,
      plan: (organization.subscriptionPlan as SelfServePlanId) ?? null,
      billing: (organization.subscriptionBilling as BillingPeriod) ?? null,
      currentPeriodEnd: organization.subscriptionCurrentPeriodEnd ? organization.subscriptionCurrentPeriodEnd.toISOString() : null,
      trialEndsAt: organization.trialEndsAt ? organization.trialEndsAt.toISOString() : null,
      hasProductAccess: resolved.hasAccess,
      phase: resolved.phase,
      billingMode: organization.billingMode,
      cancelAtPeriodEnd: organization.subscriptionCancelAtPeriodEnd,
      paidEmployees: organization.subscriptionEmployees,
      catalogVersion: organization.subscriptionCatalogVersion,
      graceEndsAt: resolved.graceEndsAt ? resolved.graceEndsAt.toISOString() : null,
      pendingChange: organization.stripeSubscriptionScheduleId && organization.subscriptionPendingPlan
        ? { plan: organization.subscriptionPendingPlan as SelfServePlanId, employees: organization.subscriptionPendingEmployees, billing: (organization.subscriptionPendingBilling as BillingPeriod | null) ?? null, effectiveAt: organization.subscriptionPendingEffectiveAt ? organization.subscriptionPendingEffectiveAt.toISOString() : null }
        : null,
    };
  }

  /** Everything the interface needs to reflect the real entitlements: what is open, why, the seat headroom, the quotas and the trial. */
  async entitlementsView(organizationId: string) {
    const resolved = await this.entitlements.resolve(organizationId);
    const [seats, aiUsage] = await Promise.all([this.seats.status(organizationId), this.quotas.usage(organizationId, 'ai.requests')]);
    return {
      phase: resolved.phase,
      hasAccess: resolved.hasAccess,
      effectivePlan: resolved.effectivePlan,
      modules: resolved.modules,
      features: resolved.features,
      betaModules: resolved.betaModules,
      // Only where each thing comes from (plan, trial, or an exception granted by Humely); the reason and author of an exception stay with the platform.
      sources: Object.fromEntries(Object.entries(resolved.sources).map(([k, v]) => [k, v.startsWith('grant:') ? 'grant' : v])),
      trialEndsAt: resolved.trialEndsAt?.toISOString() ?? null,
      trialDaysLeft: resolved.trialDaysLeft,
      graceEndsAt: resolved.graceEndsAt?.toISOString() ?? null,
      readOnlyEndsAt: resolved.readOnlyEndsAt?.toISOString() ?? null,
      cancelAtPeriodEnd: resolved.cancelAtPeriodEnd,
      currentPeriodEnd: resolved.currentPeriodEnd?.toISOString() ?? null,
      seats,
      quotas: { 'ai.requests': aiUsage },
      catalogVersion: ACTIVE_PRICE_BOOK,
    };
  }

  /**
   * The exact amount for a choice, from the SAME engine Checkout uses. `billableNow` lets the screen say when the headcount chosen is below the people
   * already counted (a subscription cannot cover fewer people than exist).
   */
  async quoteFor(organizationId: string, input: { plan: SelfServePlanId; employees: number; billing: BillingPeriod }): Promise<{ quote: Quote; billableNow: number; belowCurrentHeadcount: boolean }> {
    const q = quote({ ...input, bookVersion: ACTIVE_PRICE_BOOK });
    const billableNow = await this.seats.billableCount(organizationId);
    return { quote: q, billableNow, belowCurrentHeadcount: q.employees < billableNow };
  }

  /** How adding people changes the bill at the current plan and period, so the owner knows the consequence BEFORE raising the headcount. */
  async seatImpact(organizationId: string, addPeople: number) {
    const org = await this.requireOrganization(organizationId);
    const [status, plan] = [await this.seats.status(organizationId), org.subscriptionPlan as SelfServePlanId | null];
    const billing = (org.subscriptionBilling as BillingPeriod | null) ?? 'monthly';
    if (!plan || org.subscriptionEmployees === null || org.billingMode !== 'DIRECT') return { status, impact: null };
    const target = Math.max(org.subscriptionEmployees, status.billable + Math.max(0, addPeople));
    const impact = seatChangeImpact({ plan, billing, fromEmployees: org.subscriptionEmployees, toEmployees: target, bookVersion: org.subscriptionCatalogVersion });
    return { status, impact: { targetEmployees: target, monthlyDeltaCents: impact.monthlyDeltaCents, chargeDeltaCents: impact.chargeDeltaCents, fromChargeCents: impact.from.chargeCents, toChargeCents: impact.to.chargeCents, billing } };
  }

  // ── Customer ───────────────────────────────────────────────────────────────────────────────────────────────────────────────────

  /** Reuses the organization's existing Stripe Customer if one exists; creates one the first time. A Customer is
   * created lazily, on the first checkout attempt, not at signup — most organizations never reach this page. */
  private async ensureCustomer(organizationId: string, actorEmail: string): Promise<string> {
    const organization = await this.requireOrganization(organizationId);
    if (organization.stripeCustomerId) return organization.stripeCustomerId;

    const stripe = this.stripe.require();
    const customer = await stripe.customers.create({ email: actorEmail, name: organization.name, metadata: { organizationId } });
    // Two simultaneous first checkouts must not each keep a different customer: the first writer wins, the other reads it back.
    const [claimed] = await this.database.client.update(organizations).set({ stripeCustomerId: customer.id }).where(and(eq(organizations.id, organizationId), sql`${organizations.stripeCustomerId} is null`)).returning({ id: organizations.stripeCustomerId });
    if (claimed) return customer.id;
    return (await this.requireOrganization(organizationId)).stripeCustomerId!;
  }

  // ── Subscribing and changing ──────────────────────────────────────────────────────────────────────────────────────────────────

  private assertSelfServe(organization: typeof organizations.$inferSelect, input: { plan: SelfServePlanId; employees: number }) {
    if (organization.billingMode === 'PARTNER') throw new AppException('BILLED_BY_PARTNER', 'Cette organisation est facturée par son revendeur : l’abonnement se gère avec lui.', HttpStatus.CONFLICT);
    if (organization.billingMode === 'CONTRACT') throw new AppException('BILLED_BY_CONTRACT', 'Cette organisation est sous contrat Entreprise : contactez l’équipe Humely pour toute modification.', HttpStatus.CONFLICT);
    const ceiling = selfServeCeiling(priceBook(ACTIVE_PRICE_BOOK), input.plan);
    if (input.employees > ceiling) {
      throw new AppException('QUOTE_REQUIRED', `Au-delà de ${ceiling.toLocaleString('fr-FR')} collaborateurs, l’offre ${PLAN_MARKETING[input.plan].name} se règle sur devis : contactez l’équipe Humely.`, HttpStatus.CONFLICT, { ceiling });
    }
  }

  private async assertHeadcountCovers(organizationId: string, employees: number) {
    const billable = await this.seats.billableCount(organizationId);
    if (employees < billable) {
      throw new AppException('HEADCOUNT_BELOW_CURRENT', `Vous comptez déjà ${billable} collaborateur${billable > 1 ? 's' : ''} : l’abonnement doit en couvrir au moins autant. Choisissez ${billable} ou plus, ou archivez des collaborateurs inactifs.`, HttpStatus.CONFLICT, { billable });
    }
  }

  /** The price is computed HERE, from (plan, employees, billing) via the one pricing engine — never accepted as an amount from the client. */
  async createCheckoutSession(organizationId: string, actorEmail: string, input: { plan: SelfServePlanId; employees: number; billing: BillingPeriod }): Promise<{ url: string }> {
    const organization = await this.requireOrganization(organizationId);
    this.assertSelfServe(organization, input);
    if (organization.stripeSubscriptionId && LIVE_STATUSES.has(organization.subscriptionStatus ?? '')) {
      // A second Checkout on a live subscription would bill the customer twice: changes go through changeSubscription.
      throw new AppException('ALREADY_SUBSCRIBED', 'Cette organisation a déjà un abonnement : modifiez-le (offre, effectif, périodicité) plutôt que d’en souscrire un second.', HttpStatus.CONFLICT);
    }
    await this.assertHeadcountCovers(organizationId, input.employees);

    const stripe = this.stripe.require();
    const customerId = await this.ensureCustomer(organizationId, actorEmail);
    const { q, params } = buildCheckoutParams({ ...input, bookVersion: ACTIVE_PRICE_BOOK, organizationId, customerId, appBaseUrl: appBaseUrl(), automaticTax: process.env.STRIPE_AUTOMATIC_TAX === 'true', allowPromotionCodes: process.env.STRIPE_ALLOW_PROMOTION_CODES === 'true' });
    if (q.quoteOnly) throw new AppException('QUOTE_REQUIRED', `Au-delà de ${q.selfServeCeiling.toLocaleString('fr-FR')} collaborateurs, l’offre ${PLAN_MARKETING[input.plan].name} se règle sur devis : contactez l’équipe Humely.`, HttpStatus.CONFLICT, { ceiling: q.selfServeCeiling });
    const session = await stripe.checkout.sessions.create(params);
    if (!session.url) throw new AppException('CHECKOUT_SESSION_FAILED', 'La session de paiement n’a pas pu être créée.', 502);
    return { url: session.url };
  }

  /**
   * Plan, headcount or period change on the running subscription. `preview` asks Stripe what the change would charge (proration included) and changes
   * nothing. The apply step re-reads the subscription from Stripe after the update (never trusting our own request as proof) and refreshes the organisation.
   */
  async changeSubscription(organizationId: string, actorEmail: string, input: { plan: SelfServePlanId; employees: number; billing: BillingPeriod; preview?: boolean }) {
    const organization = await this.requireOrganization(organizationId);
    this.assertSelfServe(organization, input);
    if (!organization.stripeSubscriptionId || !['active', 'trialing'].includes(organization.subscriptionStatus ?? '')) {
      throw new AppException('NO_ACTIVE_SUBSCRIPTION', 'Aucun abonnement actif à modifier : souscrivez d’abord une offre.', HttpStatus.CONFLICT);
    }
    await this.assertHeadcountCovers(organizationId, input.employees);

    const stripe = this.stripe.require();
    const current = await stripe.subscriptions.retrieve(organization.stripeSubscriptionId);
    const item = current.items.data[0];
    if (!item) throw new AppException('SUBSCRIPTION_INVALID', 'L’abonnement ne contient aucune ligne : contactez l’équipe Humely.', 502);
    const bookVersion = organization.subscriptionCatalogVersion ?? ACTIVE_PRICE_BOOK;

    // WHEN: what raises the price is applied now and charged pro rata; what lowers it (fewer collaborators, a lower plan, annual → monthly) waits for the renewal.
    const currentBilling = (organization.subscriptionBilling as BillingPeriod | null) ?? 'monthly';
    const currentPoint = organization.subscriptionPlan && (SELF_SERVE_PLAN_IDS as readonly string[]).includes(organization.subscriptionPlan) && organization.subscriptionEmployees
      ? { baseMonthlyCents: quote({ plan: organization.subscriptionPlan as SelfServePlanId, employees: organization.subscriptionEmployees, billing: currentBilling, bookVersion }).baseMonthlyCents, billing: currentBilling, plan: organization.subscriptionPlan as SelfServePlanId }
      : null;
    const wanted = quote({ plan: input.plan, employees: input.employees, billing: input.billing, bookVersion });
    const timing = planChangeTiming(currentPoint, { baseMonthlyCents: wanted.baseMonthlyCents, billing: input.billing, plan: input.plan });
    if (timing === 'MIXED') {
      const up = currentPoint && SELF_SERVE_PLAN_IDS.indexOf(input.plan) > SELF_SERVE_PLAN_IDS.indexOf(currentPoint.plan!);
      throw new AppException('MIXED_CHANGE', up
        ? 'Pour passer à une offre supérieure, gardez d’abord votre effectif et votre périodicité actuels : l’offre s’ouvre tout de suite. Vous pourrez ensuite réduire l’effectif ou passer au mensuel, pour le prochain renouvellement.'
        : 'Pour passer à une offre inférieure, gardez d’abord votre effectif actuel (ou réduisez-le) : le changement d’offre prendra effet au renouvellement. Vous pourrez ensuite augmenter l’effectif.', HttpStatus.CONFLICT);
    }
    const effectiveAt = item.current_period_end ? new Date(item.current_period_end * 1000) : organization.subscriptionCurrentPeriodEnd;

    if (timing === 'AT_RENEWAL') {
      if (input.preview) {
        return { preview: true as const, scheduled: true as const, effectiveAt: effectiveAt?.toISOString() ?? null, quote: wanted, amountDueNowCents: 0, currency: 'eur', prorationBehavior: 'none' as const, nextRenewalChargeCents: wanted.chargeCents };
      }
      return this.scheduleChangeAtRenewal(organization, actorEmail, current, input, bookVersion, effectiveAt);
    }

    const product = await stripe.products.create({ name: productName(input.plan, input.employees, input.billing), metadata: { organizationId, plan: input.plan } });
    const { q, params } = buildSubscriptionUpdateParams({ ...input, bookVersion, organizationId, subscriptionItemId: item.id, productId: product.id });

    if (input.preview) {
      const preview = await stripe.invoices.createPreview({
        customer: String(current.customer),
        subscription: current.id,
        subscription_details: { items: params.items, proration_behavior: params.proration_behavior },
      });
      return { preview: true as const, scheduled: false as const, effectiveAt: null, quote: q, amountDueNowCents: preview.amount_due, currency: preview.currency, prorationBehavior: params.proration_behavior, nextRenewalChargeCents: q.chargeCents };
    }

    // A pending change is overridden by a change that takes effect now: the schedule is released first (Stripe refuses to edit the items of a scheduled subscription).
    await this.releasePendingSchedule(organization, current);
    await stripe.subscriptions.update(current.id, params);
    await this.refreshOrganizationFromStripe(organizationId, current.id);
    await this.audit.record({ organizationId, actorEmail, action: 'BILLING_SUBSCRIPTION_CHANGED', resourceType: 'organization', resourceId: organizationId, metadata: { from: { plan: organization.subscriptionPlan, employees: organization.subscriptionEmployees, billing: organization.subscriptionBilling }, to: { plan: input.plan, employees: q.employees, billing: input.billing }, chargeCents: q.chargeCents } });
    return { preview: false as const, scheduled: false as const, quote: q, status: await this.getStatus(organizationId) };
  }

  /**
   * A price-lowering change, at the renewal: a Stripe subscription schedule keeps the current phase unchanged to its end and starts the new price after it, so the
   * customer keeps what was paid for (rights, seat cap) until then and nothing is credited. Our own pending columns only describe it to the interface; Stripe's
   * schedule is the source of truth, and the webhook sync clears the columns the moment Stripe reports no schedule any more.
   */
  private async scheduleChangeAtRenewal(organization: typeof organizations.$inferSelect, actorEmail: string, current: Stripe.Subscription, input: { plan: SelfServePlanId; employees: number; billing: BillingPeriod }, bookVersion: string, effectiveAt: Date | null) {
    const stripe = this.stripe.require();
    const organizationId = organization.id;
    const scheduleId = typeof current.schedule === 'string' ? current.schedule : current.schedule?.id ?? null;
    const schedule = scheduleId ? await stripe.subscriptionSchedules.retrieve(scheduleId) : await stripe.subscriptionSchedules.create({ from_subscription: current.id });
    const phase = schedule.phases[0];
    const price = phase?.items[0]?.price;
    const priceId = typeof price === 'string' ? price : price?.id;
    if (!phase || !priceId) throw new AppException('SUBSCRIPTION_INVALID', 'Le changement n’a pas pu être programmé : contactez l’équipe Humely.', 502);
    const product = await stripe.products.create({ name: productName(input.plan, input.employees, input.billing), metadata: { organizationId, plan: input.plan } });
    const { q, params } = buildSchedulePhases({ current: { startDate: phase.start_date, endDate: phase.end_date, priceId, metadata: (current.metadata ?? {}) as Record<string, string> }, ...input, bookVersion, organizationId, productId: product.id });
    await stripe.subscriptionSchedules.update(schedule.id, params);
    const at = new Date(phase.end_date * 1000);
    await this.database.client.update(organizations).set({
      stripeSubscriptionScheduleId: schedule.id, subscriptionPendingPlan: input.plan, subscriptionPendingEmployees: q.employees, subscriptionPendingBilling: input.billing, subscriptionPendingEffectiveAt: at,
    }).where(eq(organizations.id, organizationId));
    await this.audit.record({ organizationId, actorEmail, action: 'BILLING_CHANGE_SCHEDULED', resourceType: 'organization', resourceId: organizationId, metadata: { from: { plan: organization.subscriptionPlan, employees: organization.subscriptionEmployees, billing: organization.subscriptionBilling }, to: { plan: input.plan, employees: q.employees, billing: input.billing }, effectiveAt: at.toISOString(), chargeCents: q.chargeCents } });
    return { preview: false as const, scheduled: true as const, effectiveAt: (effectiveAt ?? at).toISOString(), quote: q, status: await this.getStatus(organizationId) };
  }

  /** Releases the schedule attached to the subscription (a pending change is dropped) and forgets it on our side. No-op when there is none. */
  private async releasePendingSchedule(organization: typeof organizations.$inferSelect, current: Stripe.Subscription) {
    const scheduleId = (typeof current.schedule === 'string' ? current.schedule : current.schedule?.id) ?? organization.stripeSubscriptionScheduleId;
    if (!scheduleId) return;
    try {
      await this.stripe.require().subscriptionSchedules.release(scheduleId);
    } catch (error) {
      // Already released or completed on Stripe's side: the goal (no schedule) is met.
      this.logger.warn(`Schedule ${scheduleId} could not be released (${(error as Error).message}); continuing.`);
    }
    await this.database.client.update(organizations).set({ stripeSubscriptionScheduleId: null, subscriptionPendingPlan: null, subscriptionPendingEmployees: null, subscriptionPendingBilling: null, subscriptionPendingEffectiveAt: null }).where(eq(organizations.id, organization.id));
  }

  /** The owner changes their mind: the pending change is dropped and the current offer simply continues. */
  async cancelPendingChange(organizationId: string, actorEmail: string) {
    const organization = await this.requireOrganization(organizationId);
    if (!organization.stripeSubscriptionId || !organization.stripeSubscriptionScheduleId) throw new AppException('NO_PENDING_CHANGE', 'Aucun changement n’est programmé.', HttpStatus.CONFLICT);
    const current = await this.stripe.require().subscriptions.retrieve(organization.stripeSubscriptionId);
    await this.releasePendingSchedule(organization, current);
    await this.audit.record({ organizationId, actorEmail, action: 'BILLING_CHANGE_SCHEDULE_CANCELLED', resourceType: 'organization', resourceId: organizationId, metadata: { plan: organization.subscriptionPendingPlan, employees: organization.subscriptionPendingEmployees } });
    return this.getStatus(organizationId);
  }

  /** Stop (or resume) the subscription at the end of the paid period: the customer keeps what they paid for until then. */
  async setCancelAtPeriodEnd(organizationId: string, actorEmail: string, atPeriodEnd: boolean) {
    const organization = await this.requireOrganization(organizationId);
    if (!organization.stripeSubscriptionId || !['active', 'trialing', 'past_due'].includes(organization.subscriptionStatus ?? '')) {
      throw new AppException('NO_ACTIVE_SUBSCRIPTION', 'Aucun abonnement en cours.', HttpStatus.CONFLICT);
    }
    // Cancelling makes a pending change moot, and Stripe edits a scheduled subscription through its schedule only: the schedule is released first.
    if (atPeriodEnd && organization.stripeSubscriptionScheduleId) await this.releasePendingSchedule(organization, await this.stripe.require().subscriptions.retrieve(organization.stripeSubscriptionId));
    await this.stripe.require().subscriptions.update(organization.stripeSubscriptionId, { cancel_at_period_end: atPeriodEnd });
    await this.refreshOrganizationFromStripe(organizationId, organization.stripeSubscriptionId);
    await this.audit.record({ organizationId, actorEmail, action: atPeriodEnd ? 'BILLING_CANCEL_SCHEDULED' : 'BILLING_CANCEL_UNDONE', resourceType: 'organization', resourceId: organizationId, metadata: { currentPeriodEnd: organization.subscriptionCurrentPeriodEnd?.toISOString() ?? null } });
    return this.getStatus(organizationId);
  }

  async createPortalSession(organizationId: string): Promise<{ url: string }> {
    const organization = await this.requireOrganization(organizationId);
    if (!organization.stripeCustomerId) throw new AppException('NO_STRIPE_CUSTOMER', 'Aucun abonnement à gérer pour le moment.', 409);
    const session = await this.stripe.require().billingPortal.sessions.create(portalSessionParams({ customerId: organization.stripeCustomerId, returnUrl: `${appBaseUrl()}/settings/organization/subscription`, configurationId: process.env.STRIPE_PORTAL_CONFIGURATION_ID }));
    return { url: session.url };
  }

  // ── Webhook: the only writer of subscription.* columns (besides a refresh the server itself asks Stripe for) ──────────────────────

  /**
   * Stripe guarantees neither exactly-once nor ordered delivery. Both are handled, in ONE transaction per event:
   *  - Idempotency: the event id is claimed first (primary key of stripeWebhookEvents). A redelivery finds it claimed and does nothing.
   *  - Ordering: the organisation row is locked, THEN the subscription is read from Stripe, so what is written is always Stripe's current state at
   *    the moment of writing — a late or reordered event can never put an older state back, and two events for one organisation never interleave.
   *  - Atomicity: if anything fails, the claim rolls back with everything else and Stripe's retry processes the event again.
   * The browser's return from Checkout is never read here: a visitor can reach a "success" URL without having paid.
   */
  async handleWebhookEvent(event: Stripe.Event): Promise<void> {
    const outcome = await this.database.client.transaction(async (tx) => {
      const claimed = await tx
        .insert(stripeWebhookEvents)
        .values({ id: event.id, type: event.type, subscriptionId: null, stripeCreatedAt: new Date(event.created * 1000) })
        .onConflictDoNothing()
        .returning({ id: stripeWebhookEvents.id });
      if (claimed.length === 0) {
        this.logger.log(`Stripe event ${event.id} (${event.type}) already processed — skipping duplicate delivery.`);
        return null;
      }
      const applied = await this.applyEvent(tx, event);
      if (applied.subscriptionId) await tx.update(stripeWebhookEvents).set({ subscriptionId: applied.subscriptionId }).where(eq(stripeWebhookEvents.id, event.id));
      return applied;
    });
    // Outside the transaction, once committed: the seat cap follows the new subscription state, and what must be told to people is told only for a change that really happened.
    await this.afterCommit(outcome?.organizationId ?? null);
    if (outcome?.organizationId && outcome.paymentFailed) await this.noticePaymentFailed(outcome.organizationId);
  }

  private subscriptionIdOf(value: string | { id: string } | null | undefined): string | null {
    return typeof value === 'string' ? value : value?.id ?? null;
  }

  private async applyEvent(tx: DbTransaction, event: Stripe.Event): Promise<{ subscriptionId: string | null; organizationId: string | null; paymentFailed: boolean }> {
    const none = { subscriptionId: null, organizationId: null, paymentFailed: false };
    switch (event.type) {
      case 'checkout.session.completed': {
        const session = event.data.object as Stripe.Checkout.Session;
        const organizationId = session.client_reference_id;
        const subscriptionId = this.subscriptionIdOf(session.subscription);
        if (!organizationId || !subscriptionId) {
          this.logger.warn(`checkout.session.completed without organizationId/subscriptionId (session ${session.id})`);
          return none;
        }
        return { subscriptionId, organizationId: await this.syncFromStripe(tx, subscriptionId, organizationId), paymentFailed: false };
      }
      case 'customer.subscription.created':
      case 'customer.subscription.updated':
      case 'customer.subscription.deleted': {
        const subscription = event.data.object as Stripe.Subscription;
        return { subscriptionId: subscription.id, organizationId: await this.syncFromStripe(tx, subscription.id, subscription.metadata?.organizationId ?? null, event.type === 'customer.subscription.deleted' ? subscription : null), paymentFailed: false };
      }
      case 'invoice.payment_failed':
      case 'invoice.paid': {
        const invoice = event.data.object as Stripe.Invoice & { subscription?: string | Stripe.Subscription | null; parent?: { subscription_details?: { subscription?: string | { id: string } } } | null };
        const subscriptionId = this.subscriptionIdOf(invoice.subscription) ?? this.subscriptionIdOf(invoice.parent?.subscription_details?.subscription);
        if (!subscriptionId) return none;
        const organizationId = await this.syncFromStripe(tx, subscriptionId, null);
        return { subscriptionId, organizationId, paymentFailed: event.type === 'invoice.payment_failed' };
      }
      case 'charge.refunded': {
        const charge = event.data.object as Stripe.Charge;
        const customerId = this.subscriptionIdOf(charge.customer as string | { id: string } | null);
        const [org] = customerId ? await tx.select({ id: organizations.id }).from(organizations).where(eq(organizations.stripeCustomerId, customerId)) : [];
        await this.audit.record({ organizationId: null, actorEmail: 'stripe', action: 'BILLING_REFUND_RECORDED', resourceType: 'organization', resourceId: org?.id, metadata: { chargeId: charge.id, amountRefundedCents: charge.amount_refunded, currency: charge.currency } });
        return none;
      }
      default:
        return none; // Every other event type is intentionally ignored — not silently dropped, never subscribed to.
    }
  }

  /** Locks the organisation, reads Stripe's CURRENT subscription (or uses the deleted one carried by its own event when Stripe no longer serves it), writes the mapped columns. Returns the organisation id. */
  private async syncFromStripe(tx: DbTransaction, subscriptionId: string, hintedOrganizationId: string | null, deleted: Stripe.Subscription | null = null): Promise<string | null> {
    const match = hintedOrganizationId ? eq(organizations.id, hintedOrganizationId) : eq(organizations.stripeSubscriptionId, subscriptionId);
    const [locked] = await tx.select({ id: organizations.id, pastDueSince: organizations.pastDueSince, status: organizations.subscriptionStatus }).from(organizations).where(match).for('no key update');
    if (!locked) {
      this.logger.warn(`Stripe subscription ${subscriptionId} matches no organisation (hint: ${hintedOrganizationId ?? 'none'}).`);
      return null;
    }
    let subscription: Stripe.Subscription;
    try {
      subscription = await this.stripe.require().subscriptions.retrieve(subscriptionId);
    } catch (error) {
      if (deleted) subscription = deleted; // a cancelled subscription Stripe will not serve any more: its own deletion event says what it ended as
      else throw error;
    }
    const { columns, warnings } = subscriptionToColumns(subscription, { pastDueSince: locked.pastDueSince });
    // The organisation id in the metadata is ours: a subscription whose metadata names another organisation is never written onto this one.
    if (subscription.metadata?.organizationId && subscription.metadata.organizationId !== locked.id) {
      this.logger.error(`Stripe subscription ${subscriptionId} belongs to organisation ${subscription.metadata.organizationId}, not ${locked.id}: ignored.`);
      return null;
    }
    // No schedule on Stripe's side any more (applied at the renewal, released, or cancelled): the pending change, if we still describe one, is over.
    const noPending = columns.stripeSubscriptionScheduleId ? {} : { subscriptionPendingPlan: null, subscriptionPendingEmployees: null, subscriptionPendingBilling: null, subscriptionPendingEffectiveAt: null };
    await tx.update(organizations).set({ ...columns, ...noPending }).where(eq(organizations.id, locked.id));
    for (const warning of warnings) {
      this.logger.warn(warning.message);
      await this.audit.record({ organizationId: null, actorEmail: 'stripe', action: 'BILLING_SYNC_WARNING', resourceType: 'organization', resourceId: locked.id, metadata: { code: warning.code, message: warning.message } });
    }
    if (locked.status !== columns.subscriptionStatus) {
      await this.audit.record({ organizationId: locked.id, actorEmail: 'stripe', action: 'BILLING_STATUS_CHANGED', resourceType: 'organization', resourceId: locked.id, metadata: { from: locked.status, to: columns.subscriptionStatus, plan: columns.subscriptionPlan, employees: columns.subscriptionEmployees } });
    }
    return locked.id;
  }

  /** After the transaction commits: re-materialise the seat cap (a plan or headcount change, a payment state change). Never inside the webhook transaction. */
  async afterCommit(organizationId: string | null) {
    if (organizationId) await this.entitlements.sync(organizationId);
  }

  /** A refresh the SERVER asks for (after it changed the subscription itself): same locked, Stripe-current write as a webhook, then the seat cap. */
  async refreshOrganizationFromStripe(organizationId: string, subscriptionId: string) {
    await this.database.client.transaction(async (tx) => { await this.syncFromStripe(tx, subscriptionId, organizationId); });
    await this.entitlements.sync(organizationId);
  }

  /**
   * A failed payment is told twice: in the application (always) and by e-mail from the platform to the people who manage the subscription, ONCE per failure
   * episode (Stripe sends one event per attempt). The e-mail says until when access is kept — the date comes from the resolver, so it can never disagree
   * with what the product then does. A failure here never fails the webhook: the subscription state is already written.
   */
  private async noticePaymentFailed(organizationId: string) {
    try {
      await this.notifications.notifyUsersWithPermission(organizationId, MANAGE, {
        type: 'BILLING_ATTENTION',
        title: 'Le paiement de votre abonnement a échoué',
        body: 'Mettez à jour votre moyen de paiement pour éviter une interruption du service.',
        link: '/settings/organization/subscription',
        groupKey: groupKeys.billingAttention(organizationId),
      });
    } catch (error) {
      this.logger.error(`Payment-failed notice for ${organizationId} could not be delivered: ${(error as Error).message}`);
    }
    try {
      const organization = await this.requireOrganization(organizationId);
      const resolved = await this.entitlements.resolve(organizationId);
      const since = organization.pastDueSince ?? new Date(Date.now() - 24 * 3_600_000);
      await this.billingMail.sendToManagers(
        organizationId,
        paymentFailedEmail({ orgName: organization.name, subscriptionUrl: `${appBaseUrl()}/settings/organization/subscription`, graceEndsAt: resolved.graceEndsAt }),
        { auditAction: 'BILLING_PAYMENT_FAILED_EMAILED', since },
      );
    } catch (error) {
      this.logger.error(`Payment-failed e-mail for ${organizationId} could not be sent: ${(error as Error).message}`);
    }
  }
}
