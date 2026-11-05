import { Injectable, Logger, NotFoundException } from '@nestjs/common';
import { eq, or, desc } from 'drizzle-orm';
import type Stripe from 'stripe';
import { DatabaseService } from '../db/database.service';
import { organizations, stripeWebhookEvents } from '../db/schema';
import { AppException } from '../common/app-exception';
import { StripeClientService } from './stripe-client.service';
import { chargeAmountCents, planById, type BillingPeriod, type PlanId } from './pricing';
import { hasProductAccess } from '../modules/subscription-access';
import { cancelSubscriptionIfLive, needsStripeCancellation } from './erasure';

const appBaseUrl = () => (process.env.APP_URL ?? 'http://localhost:3000').replace(/\/+$/, '');

/** The type of the `tx` argument passed into `database.client.transaction(async (tx) => ...)` — distinct
 * from the plain client type (it lacks `$client`), so handleWebhookEvent's helpers that take `tx` as a
 * parameter need this rather than `DatabaseService['client']` itself. */
type DbTransaction = Parameters<Parameters<DatabaseService['client']['transaction']>[0]>[0];

export type BillingStatus = {
  configured: boolean;
  hasCustomer: boolean;
  status: string | null;
  plan: PlanId | null;
  billing: BillingPeriod | null;
  currentPeriodEnd: string | null;
  /** Null for a grandfathered organization (existed before trialEndsAt was introduced) or once a real
   * subscription is active — see modules/subscription-access.ts, the actual enforcement point. Only
   * meaningful to show a countdown when `hasProductAccess` below is still true. */
  trialEndsAt: string | null;
  /** Whether the 3 product modules are usable right now, per the same rule modules.service.ts#assertEnabled
   * enforces server-side on every request — surfaced here purely so the UI can warn before the fact,
   * never as a substitute for that enforcement. */
  hasProductAccess: boolean;
};

@Injectable()
export class BillingService {
  private readonly logger = new Logger(BillingService.name);

  constructor(
    private readonly database: DatabaseService,
    private readonly stripe: StripeClientService,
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
      throw new AppException('STRIPE_NOT_CONFIGURED', 'Cette organisation a un abonnement Stripe actif, mais la facturation n’est pas configurée sur ce serveur : résiliez l’abonnement depuis Stripe, puis relancez la suppression.', 409);
    }
    try {
      return await cancelSubscriptionIfLive(this.stripe.require().subscriptions, subscriptionId, organization.subscriptionStatus);
    } catch (error) {
      this.logger.error(`Stripe subscription ${subscriptionId} could not be cancelled for organization ${organizationId}: ${(error as Error).message}`);
      throw new AppException('STRIPE_CANCEL_FAILED', 'L’abonnement Stripe n’a pas pu être résilié : la suppression est suspendue pour ne pas facturer une organisation effacée. Réessayez dans quelques instants.', 502);
    }
  }

  async getStatus(organizationId: string): Promise<BillingStatus> {
    const organization = await this.requireOrganization(organizationId);
    return {
      configured: this.stripe.configured(),
      hasCustomer: Boolean(organization.stripeCustomerId),
      status: organization.subscriptionStatus,
      plan: (organization.subscriptionPlan as PlanId) ?? null,
      billing: (organization.subscriptionBilling as BillingPeriod) ?? null,
      currentPeriodEnd: organization.subscriptionCurrentPeriodEnd ? organization.subscriptionCurrentPeriodEnd.toISOString() : null,
      trialEndsAt: organization.trialEndsAt ? organization.trialEndsAt.toISOString() : null,
      hasProductAccess: hasProductAccess(organization),
    };
  }

  /** Reuses the organization's existing Stripe Customer if one exists; creates one the first time. A Customer is
   * created lazily, on the first checkout attempt, not at signup — most organizations never reach this page. */
  private async ensureCustomer(organizationId: string, actorEmail: string): Promise<string> {
    const organization = await this.requireOrganization(organizationId);
    if (organization.stripeCustomerId) return organization.stripeCustomerId;

    const stripe = this.stripe.require();
    const customer = await stripe.customers.create({
      email: actorEmail,
      name: organization.name,
      metadata: { organizationId },
    });
    await this.database.client.update(organizations).set({ stripeCustomerId: customer.id }).where(eq(organizations.id, organizationId));
    return customer.id;
  }

  /** The price is computed HERE, from (plan, employees, billing) via the server's own authoritative pricing.ts —
   * never accepted as an amount from the client. `price_data` (an inline, dynamic price) is used instead of
   * pre-created Stripe Price objects: Humely's per-employee-with-minimum model is a continuous function of
   * headcount, not a fixed catalogue a Dashboard-managed price list fits well. */
  async createCheckoutSession(organizationId: string, actorEmail: string, input: { plan: PlanId; employees: number; billing: BillingPeriod }): Promise<{ url: string }> {
    const stripe = this.stripe.require();
    const customerId = await this.ensureCustomer(organizationId, actorEmail);
    const plan = planById(input.plan);
    const amount = chargeAmountCents(input.plan, input.employees, input.billing);

    const session = await stripe.checkout.sessions.create({
      mode: 'subscription',
      customer: customerId,
      client_reference_id: organizationId,
      line_items: [
        {
          quantity: 1,
          price_data: {
            currency: 'eur',
            unit_amount: amount,
            recurring: { interval: input.billing === 'monthly' ? 'month' : 'year' },
            product_data: { name: `Humely ${plan.name} — ${input.employees} collaborateur${input.employees > 1 ? 's' : ''} (${input.billing === 'monthly' ? 'mensuel' : 'annuel'})` },
          },
        },
      ],
      subscription_data: {
        metadata: { organizationId, plan: input.plan, billing: input.billing, employees: String(input.employees) },
      },
      success_url: `${appBaseUrl()}/settings/organization/subscription?checkout=success`,
      cancel_url: `${appBaseUrl()}/settings/organization/subscription?checkout=cancelled`,
    });

    if (!session.url) throw new AppException('CHECKOUT_SESSION_FAILED', 'La session de paiement n’a pas pu être créée.', 502);
    return { url: session.url };
  }

  async createPortalSession(organizationId: string): Promise<{ url: string }> {
    const stripe = this.stripe.require();
    const organization = await this.requireOrganization(organizationId);
    if (!organization.stripeCustomerId) throw new AppException('NO_STRIPE_CUSTOMER', 'Aucun abonnement à gérer pour le moment.', 409);

    const session = await stripe.billingPortal.sessions.create({
      customer: organization.stripeCustomerId,
      return_url: `${appBaseUrl()}/settings/organization/subscription`,
    });
    return { url: session.url };
  }

  // --- Webhook: the only writer of subscription.* columns — see stripe-webhook.controller.ts, which verifies the
  // Stripe signature before ever calling this. Never trust a Checkout success redirect alone for subscription state. ---

  /**
   * Two guarantees Stripe's own docs explicitly say NOT to assume: that an event is delivered exactly
   * once, and that events are delivered in order. Both are handled here, in one transaction per event:
   *  - Idempotency: `event.id` is the primary key of stripeWebhookEvents. A retried delivery of the exact
   *    same event hits that conflict and is skipped entirely — logged, never reprocessed.
   *  - Ordering: before writing a subscription snapshot, syncSubscription compares this event's own
   *    `created` timestamp against the latest one already recorded for the same subscription. An older
   *    event arriving late (after a newer one already applied) is skipped rather than overwriting
   *    current state with stale data — the risk this fixes.
   * Wrapping the whole thing in a transaction means a failure partway through never leaves the event
   * marked processed without its effects actually applied (which would silently swallow a legitimate
   * update on Stripe's inevitable retry) — the insert into stripeWebhookEvents only commits alongside
   * whatever organizations update it's paired with, or not at all.
   */
  async handleWebhookEvent(event: Stripe.Event): Promise<void> {
    await this.database.client.transaction(async (tx) => {
      const [already] = await tx.select({ id: stripeWebhookEvents.id }).from(stripeWebhookEvents).where(eq(stripeWebhookEvents.id, event.id));
      if (already) {
        this.logger.log(`Stripe event ${event.id} (${event.type}) already processed — skipping duplicate delivery.`);
        return;
      }

      const subscriptionId = await this.applyEvent(tx, event);

      await tx.insert(stripeWebhookEvents).values({ id: event.id, type: event.type, subscriptionId, stripeCreatedAt: new Date(event.created * 1000) });
    });
  }

  /** Returns the subscription id this event concerns (for the stripeWebhookEvents row), or null for an
   * event type with no subscription in play. */
  private async applyEvent(tx: DbTransaction, event: Stripe.Event): Promise<string | null> {
    switch (event.type) {
      case 'checkout.session.completed': {
        const session = event.data.object as Stripe.Checkout.Session;
        const organizationId = session.client_reference_id;
        const subscriptionId = typeof session.subscription === 'string' ? session.subscription : session.subscription?.id;
        if (!organizationId || !subscriptionId) {
          this.logger.warn(`checkout.session.completed without organizationId/subscriptionId (session ${session.id})`);
          return null;
        }
        await tx.update(organizations).set({ stripeSubscriptionId: subscriptionId }).where(eq(organizations.id, organizationId));
        // The subscription's own status/plan/period-end arrive right after via customer.subscription.updated —
        // Stripe always sends both for a new Checkout subscription, so nothing else needs doing here.
        return subscriptionId;
      }
      case 'customer.subscription.created':
      case 'customer.subscription.updated':
      case 'customer.subscription.deleted': {
        const subscription = event.data.object as Stripe.Subscription;
        await this.syncSubscription(tx, subscription, new Date(event.created * 1000));
        return subscription.id;
      }
      default:
        return null; // Every other event type is intentionally ignored — not silently dropped, never subscribed to.
    }
  }

  private async syncSubscription(tx: DbTransaction, subscription: Stripe.Subscription, eventCreatedAt: Date): Promise<void> {
    const [latest] = await tx
      .select({ stripeCreatedAt: stripeWebhookEvents.stripeCreatedAt })
      .from(stripeWebhookEvents)
      .where(eq(stripeWebhookEvents.subscriptionId, subscription.id))
      .orderBy(desc(stripeWebhookEvents.stripeCreatedAt))
      .limit(1);
    if (latest && latest.stripeCreatedAt >= eventCreatedAt) {
      this.logger.warn(
        `Skipping out-of-order Stripe event for subscription ${subscription.id}: event created ${eventCreatedAt.toISOString()} is not newer than the already-applied ${latest.stripeCreatedAt.toISOString()}.`,
      );
      return;
    }

    const organizationId = subscription.metadata?.organizationId;
    const matchBy = organizationId ? eq(organizations.id, organizationId) : or(eq(organizations.stripeCustomerId, String(subscription.customer)), eq(organizations.stripeSubscriptionId, subscription.id));

    const periodEndSeconds = subscription.items.data[0]?.current_period_end;
    await tx
      .update(organizations)
      .set({
        stripeCustomerId: String(subscription.customer),
        stripeSubscriptionId: subscription.id,
        subscriptionStatus: subscription.status,
        subscriptionPlan: subscription.metadata?.plan ?? null,
        subscriptionBilling: subscription.metadata?.billing ?? null,
        subscriptionCurrentPeriodEnd: periodEndSeconds ? new Date(periodEndSeconds * 1000) : null,
      })
      .where(matchBy);
  }
}
