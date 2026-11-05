import { cancelSubscriptionIfLive, type StripeSubscriptionsLike } from './erasure';

function fakeStripe(over: Partial<StripeSubscriptionsLike> = {}) {
  const calls: string[] = [];
  const subscriptions: StripeSubscriptionsLike = {
    retrieve: async (id) => { calls.push(`retrieve:${id}`); return { status: 'active' }; },
    cancel: async (id) => { calls.push(`cancel:${id}`); return {}; },
    ...over,
  };
  return { subscriptions, calls };
}

describe('cancelSubscriptionIfLive — erasing an organisation ends its Stripe subscription (the audit’s S4)', () => {
  it('cancels a live subscription, after asking Stripe for its real state', async () => {
    const { subscriptions, calls } = fakeStripe();
    expect(await cancelSubscriptionIfLive(subscriptions, 'sub_1', 'active')).toEqual({ cancelled: true, subscriptionId: 'sub_1' });
    expect(calls).toEqual(['retrieve:sub_1', 'cancel:sub_1']);
  });
  it('does not touch Stripe at all when there is no subscription, or it already ended in our cache', async () => {
    const { subscriptions, calls } = fakeStripe();
    expect(await cancelSubscriptionIfLive(subscriptions, null, null)).toEqual({ cancelled: false, subscriptionId: null });
    expect(await cancelSubscriptionIfLive(subscriptions, 'sub_1', 'canceled')).toEqual({ cancelled: false, subscriptionId: 'sub_1' });
    expect(calls).toEqual([]);
  });
  it('a stale cache cannot cause a second cancellation: Stripe says canceled → nothing to cancel', async () => {
    const { subscriptions, calls } = fakeStripe({ retrieve: async () => ({ status: 'canceled' }) });
    expect(await cancelSubscriptionIfLive(subscriptions, 'sub_1', 'active')).toEqual({ cancelled: false, subscriptionId: 'sub_1' });
    expect(calls).toEqual([]);
  });
  it('a subscription Stripe no longer knows counts as done', async () => {
    const { subscriptions } = fakeStripe({ retrieve: async () => { throw Object.assign(new Error('No such subscription'), { code: 'resource_missing' }); } });
    expect(await cancelSubscriptionIfLive(subscriptions, 'sub_gone', 'active')).toEqual({ cancelled: false, subscriptionId: 'sub_gone' });
  });
  it('any other failure is thrown — the caller stops the erasure instead of deleting an organisation that is still billed', async () => {
    const down = fakeStripe({ cancel: async () => { throw Object.assign(new Error('Stripe is down'), { code: 'api_connection_error' }); } });
    await expect(cancelSubscriptionIfLive(down.subscriptions, 'sub_1', 'past_due')).rejects.toThrow('Stripe is down');
    const unreachable = fakeStripe({ retrieve: async () => { throw new Error('network'); } });
    await expect(cancelSubscriptionIfLive(unreachable.subscriptions, 'sub_1', null)).rejects.toThrow('network');
  });
});
