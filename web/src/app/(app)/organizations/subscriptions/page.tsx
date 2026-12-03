import { redirect } from 'next/navigation';

/** Subscriptions are a filter of the clients list now (state, trial, late payment): the old address, and its `?view=`, lead there. */
const FILTER_OF_VIEW: Record<string, string> = { late: 'payment_late', trial: 'trial', renewing: 'subscribed', none: 'none', action: 'attention' };

export default async function Page({ searchParams }: { searchParams: Promise<Record<string, string | string[] | undefined>> }) {
  const params = await searchParams;
  const view = typeof params.view === 'string' ? params.view.toLowerCase() : '';
  const target = FILTER_OF_VIEW[view];
  const next = new URLSearchParams();
  if (target === 'attention') next.set('a', '1');
  else if (target) next.set('abonnement', target);
  for (const key of ['ids', 'tag']) if (typeof params[key] === 'string') next.set(key, params[key] as string);
  redirect(next.toString() ? `/organizations?${next.toString()}` : '/organizations');
}
