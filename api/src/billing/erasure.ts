// Pure (Jest-testable): when erasing an organisation, does a Stripe subscription still have to be ended? `status` is the cached mirror of
// Stripe's own (organizations.subscription_status) — an hint only: the service asks Stripe itself before acting.

const ENDED_STATUSES = new Set(['canceled', 'incomplete_expired']);

export function needsStripeCancellation(subscriptionId: string | null | undefined, cachedStatus: string | null | undefined): boolean {
  if (!subscriptionId) return false;
  return !ENDED_STATUSES.has(cachedStatus ?? '');
}

/** The two Stripe calls erasure needs (the SDK's `stripe.subscriptions` satisfies it) — so the logic below is tested with a fake, no network. */
export type StripeSubscriptionsLike = {
  retrieve(id: string): Promise<{ status: string }>;
  cancel(id: string): Promise<unknown>;
};
export type ErasureOutcome = { cancelled: boolean; subscriptionId: string | null };

/**
 * Ends the subscription if it is still live. Asks Stripe itself (the cached status can be stale): already `canceled` → nothing to do;
 * Stripe no longer knowing it (`resource_missing`) → nothing to do; any other failure is thrown, so the caller can STOP the erasure.
 */
export async function cancelSubscriptionIfLive(subscriptions: StripeSubscriptionsLike, subscriptionId: string | null | undefined, cachedStatus: string | null | undefined): Promise<ErasureOutcome> {
  if (!needsStripeCancellation(subscriptionId, cachedStatus)) return { cancelled: false, subscriptionId: subscriptionId ?? null };
  try {
    const current = await subscriptions.retrieve(subscriptionId!);
    if (current.status === 'canceled') return { cancelled: false, subscriptionId: subscriptionId! };
    await subscriptions.cancel(subscriptionId!);
    return { cancelled: true, subscriptionId: subscriptionId! };
  } catch (error) {
    if ((error as { code?: string }).code === 'resource_missing') return { cancelled: false, subscriptionId: subscriptionId! };
    throw error;
  }
}
