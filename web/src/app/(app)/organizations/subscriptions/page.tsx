"use client";

import Link from 'next/link';
import { Suspense, useMemo, useState } from 'react';
import { CreditCard, Loader2, Search } from 'lucide-react';
import { useQuery } from '@tanstack/react-query';
import { apiFetch } from '../../../../lib/api';
import { useEnterOrganization } from '../../../../lib/use-enter-organization';
import { SUBSCRIPTION_STATE_LABEL } from '../../../../lib/portfolio-view';
import { billingLabel, dueText, filterSubscriptions, planLabel, type SubscriptionFilter, type SubscriptionsResponse } from '../../../../lib/portfolio-tools';
import { EmptyState } from '../../../../components/analytics/EmptyState';
import { PageLoading, PortfolioShell } from '../../../../components/portfolio/PortfolioShell';
import { apiScopeParams, isAll } from '../../../../lib/portfolio-scope';
import { useScope } from '../../../../lib/use-scope';

const STATE_TONE: Record<string, string> = {
  SUBSCRIBED: 'text-emerald-800 dark:text-emerald-300', PAYMENT_LATE: 'text-rose-700 dark:text-rose-300', TRIAL_ENDED: 'text-rose-700 dark:text-rose-300',
  TRIAL_ENDING: 'text-amber-800 dark:text-amber-300', TRIAL: 'text-slate-700 dark:text-slate-300', NONE: 'text-slate-500',
};
const dateText = (iso: string | null) => (iso ? new Date(iso).toLocaleDateString('fr-FR', { day: 'numeric', month: 'long', year: 'numeric' }) : '—');

/**
 * "Abonnements" — where each client stands and when it renews, in one list. Read-only: the payment itself stays in Stripe, opened from the client
 * by its OWNER. Only the clients the person owns or administers appear (the commercial state is not told to anyone else).
 * The data holds no seat or licence limit (billing is per employee, per client), so no "seats used" figure is shown: the employee and member counts
 * are the real ones, nothing is compared to a quota that does not exist.
 */
function SubscriptionsPage() {
  const { scope } = useScope();
  const [filter, setFilter] = useState<SubscriptionFilter>('ALL');
  const [search, setSearch] = useState('');
  const qs = new URLSearchParams(apiScopeParams(scope)).toString();
  const { data, isLoading, isError, refetch } = useQuery<SubscriptionsResponse>({ queryKey: ['portfolio-subscriptions', qs], queryFn: () => apiFetch(`/portfolio/subscriptions${qs ? `?${qs}` : ''}`) });
  const { enter, busyId, failure } = useEnterOrganization(() => void refetch());
  const rows = useMemo(() => {
    const needle = search.trim().toLocaleLowerCase('fr');
    return filterSubscriptions(data?.items ?? [], filter).filter((r) => !needle || r.name.toLocaleLowerCase('fr').includes(needle));
  }, [data, filter, search]);
  const c = data?.counters;

  const chip = (value: SubscriptionFilter, label: string, count: number) => (
    <button key={value} type="button" onClick={() => setFilter(value)} aria-pressed={filter === value} className={`inline-flex min-h-9 items-center gap-1.5 rounded-full border px-3 text-xs font-semibold outline-none focus-visible:ring-2 focus-visible:ring-violet-500 ${filter === value ? 'border-slate-900 bg-slate-900 text-white dark:border-violet-500 dark:bg-violet-600' : 'border-slate-200 bg-white text-slate-700 hover:bg-slate-50 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-300 dark:hover:bg-slate-800'}`}>{label}<span className={`tabular-nums ${filter === value ? 'text-white' : 'text-slate-600 dark:text-slate-400'}`}>{count}</span></button>
  );

  return (
    <PortfolioShell
      title="Abonnements et renouvellements" shown={data ? data.counters.total : null}
      description="Lecture seule : l’encaissement reste dans Stripe, ouvert par le propriétaire de chaque client. Seuls les clients dont vous êtes propriétaire ou administrateur apparaissent."
    >

      {isLoading ? <p className="text-sm text-slate-600 dark:text-slate-400">Chargement des abonnements…</p>
        : isError ? <div role="alert" className="rounded-2xl border border-rose-200 bg-rose-50 px-5 py-4 text-sm text-rose-800 dark:border-rose-500/30 dark:bg-rose-500/10 dark:text-rose-200">Les abonnements n’ont pas pu être chargés. <button type="button" onClick={() => void refetch()} className="font-semibold underline underline-offset-2">Réessayer</button></div>
        : !data || data.items.length === 0 ? <EmptyState icon={CreditCard} title="Aucun abonnement à afficher" description={isAll(scope) ? 'Seuls les clients dont vous êtes propriétaire ou administrateur apparaissent ici.' : 'Aucun client de ce périmètre dont vous soyez propriétaire ou administrateur.'} />
        : (
          <>
            <div role="group" aria-label="Filtrer par situation" className="flex flex-wrap gap-2">
              {chip('ALL', 'Tous', c!.total)}
              {chip('RENEWING', 'Renouvellement sous 30 jours', c!.renewing30)}
              {chip('TRIAL', 'En essai', c!.trial)}
              {chip('LATE', 'Paiement en retard', c!.paymentLate)}
              {chip('ENDED', 'Essai terminé', c!.trialEnded)}
            </div>
            <div className="relative max-w-xs">
              <Search size={14} className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-slate-400" aria-hidden />
              <input type="search" value={search} onChange={(e) => setSearch(e.target.value)} placeholder="Rechercher un client" aria-label="Rechercher un client par nom" className="min-h-10 w-full rounded-xl border border-slate-200 bg-white pl-8 pr-3 text-sm text-slate-900 outline-none focus-visible:ring-2 focus-visible:ring-violet-500 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-100" />
            </div>
            {failure && <p role="alert" className="rounded-lg bg-rose-50 px-3 py-2 text-xs font-medium text-rose-800 dark:bg-rose-500/10 dark:text-rose-200">{failure.message}</p>}
            <div className="overflow-hidden rounded-2xl border border-slate-200 bg-white dark:border-slate-800 dark:bg-slate-900">
              <div className="relative overflow-x-auto" tabIndex={0} role="region" aria-label="Abonnements des clients">
                <table className="w-full min-w-[760px] border-collapse text-left text-sm">
                  <caption className="sr-only">Abonnement, offre et prochaine échéance de chaque client, triés par échéance.</caption>
                  <thead>
                    <tr className="border-b border-slate-200 text-[11px] font-bold uppercase tracking-wider text-slate-600 dark:border-slate-800 dark:text-slate-400">
                      <th scope="col" className="px-4 py-3">Client</th><th scope="col" className="px-3 py-3">État</th><th scope="col" className="px-3 py-3">Offre</th><th scope="col" className="px-3 py-3 text-right">Salariés</th><th scope="col" className="px-3 py-3 text-right">Comptes</th><th scope="col" className="px-3 py-3">Prochaine échéance</th><th scope="col" className="px-3 py-3 text-right"><span className="sr-only">Actions</span></th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                    {rows.map((r) => (
                      <tr key={r.id}>
                        <th scope="row" className="px-4 py-3 text-left font-normal">
                          <Link href={`/organizations/${r.id}`} className="font-semibold text-slate-900 underline-offset-2 hover:underline dark:text-slate-100">{r.name}</Link>
                          {r.status !== 'ACTIVE' && <span className="ml-2 text-xs text-slate-600 dark:text-slate-400">{r.status === 'SUSPENDED' ? 'Suspendue' : 'Archivée'}</span>}
                        </th>
                        <td className={`px-3 py-3 text-xs font-semibold ${STATE_TONE[r.state] ?? ''}`}>{SUBSCRIPTION_STATE_LABEL[r.state]}</td>
                        <td className="px-3 py-3 text-xs text-slate-700 dark:text-slate-300">{r.plan ? <>{planLabel(r.plan)}<span className="text-slate-600 dark:text-slate-400"> · {billingLabel(r.billing)}</span></> : '—'}</td>
                        <td className="px-3 py-3 text-right text-xs tabular-nums text-slate-700 dark:text-slate-300">{r.employees ?? '—'}</td>
                        <td className="px-3 py-3 text-right text-xs tabular-nums text-slate-700 dark:text-slate-300">{r.members}</td>
                        <td className="px-3 py-3 text-xs text-slate-700 dark:text-slate-300">{r.nextDate ? <>{dateText(r.nextDate)}<span className="block text-slate-600 dark:text-slate-400">{r.state === 'SUBSCRIBED' || r.state === 'PAYMENT_LATE' ? 'Renouvellement' : 'Fin d’essai'} · {dueText(r.daysLeft)}</span></> : '—'}</td>
                        <td className="px-3 py-3 text-right">
                          {r.canManageBilling
                            ? <button type="button" onClick={() => void enter(r, 'billing')} disabled={busyId !== null} aria-label={`Ouvrir l’abonnement de ${r.name}`} className="inline-flex min-h-9 items-center gap-1.5 rounded-lg px-3 text-xs font-semibold text-violet-700 outline-none hover:bg-violet-50 focus-visible:ring-2 focus-visible:ring-violet-500 disabled:opacity-50 dark:text-violet-300 dark:hover:bg-violet-500/10">{busyId === r.id && <Loader2 size={12} className="animate-spin motion-reduce:animate-none" aria-hidden />}Ouvrir l’abonnement</button>
                            : <span className="text-xs text-slate-600 dark:text-slate-400">Réservé au propriétaire</span>}
                        </td>
                      </tr>
                    ))}
                    {rows.length === 0 && <tr><td colSpan={7} className="px-4 py-6 text-center text-sm text-slate-600 dark:text-slate-400">Aucun client dans cette situation.</td></tr>}
                  </tbody>
                </table>
              </div>
            </div>
          </>
        )}
    </PortfolioShell>
  );
}

export default function Page() {
  return <Suspense fallback={<PageLoading />}><SubscriptionsPage /></Suspense>;
}
