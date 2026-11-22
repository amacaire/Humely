"use client";

import { useState } from 'react';
import { Check, Network, X } from 'lucide-react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { apiFetch } from '../../../../lib/api';
import { useAuth } from '../../../../lib/auth-context';
import { useToast } from '../../../../lib/toast-context';
import type { DistributorView, ResellerView } from '../../../../lib/portfolio-advanced';
import { EmptyState } from '../../../../components/analytics/EmptyState';
import { PortfolioNav } from '../../../../components/portfolio/PortfolioNav';

const card = 'rounded-2xl border border-slate-200 bg-white p-5 dark:border-slate-800 dark:bg-slate-900';

/**
 * "Distribution" — distributor → reseller → client. A distributor (granted by the platform) can ask a reseller to be linked; only once the reseller accepts does the
 * distributor see anything, and then only AGGREGATE counters of that reseller's portfolio — never a client's name or data, and no access to any client. Either side
 * can end the link at any time.
 */
export default function DistributionPage() {
  const { user } = useAuth();
  const toast = useToast();
  const queryClient = useQueryClient();
  const reseller = useQuery<ResellerView>({ queryKey: ['distribution-reseller'], queryFn: () => apiFetch('/distribution/reseller') });
  const distributor = useQuery<DistributorView>({ queryKey: ['distribution-distributor'], queryFn: () => apiFetch('/distribution/distributor'), retry: false });
  const isDistributor = distributor.isSuccess;
  const [email, setEmail] = useState('');
  const refresh = () => { for (const k of ['distribution-reseller', 'distribution-distributor']) void queryClient.invalidateQueries({ queryKey: [k] }); };
  const fail = (e: unknown) => toast.error(e instanceof Error ? e.message : 'Action impossible');
  const invite = useMutation({ mutationFn: () => apiFetch('/distribution/distributor/invitations', { method: 'POST', body: JSON.stringify({ email }) }), onSuccess: () => { setEmail(''); refresh(); toast.success('Demande envoyée : le revendeur la verra dans cette page s’il a un compte revendeur.'); }, onError: fail });
  const accept = useMutation({ mutationFn: (id: string) => apiFetch(`/distribution/links/${id}/accept`, { method: 'POST', body: '{}' }), onSuccess: () => { refresh(); toast.success('Lien accepté.'); }, onError: fail });
  const end = useMutation({ mutationFn: (id: string) => apiFetch(`/distribution/links/${id}`, { method: 'DELETE' }), onSuccess: () => { refresh(); toast.success('Lien terminé.'); }, onError: fail });

  const incoming = reseller.data?.links ?? [];
  return (
    <div className="mx-auto max-w-[1450px] space-y-5">
      <div>
        <h2 className="text-2xl font-bold tracking-tight text-slate-950 dark:text-slate-100">Distribution</h2>
        <p className="mt-1 text-sm text-slate-600 dark:text-slate-400">Le lien entre un distributeur et ses revendeurs : des compteurs agrégés, rien de plus.</p>
      </div>
      <PortfolioNav />

      {user?.canCreateOrganizations && (
        <section aria-labelledby="as-reseller" className={card}>
          <h3 id="as-reseller" className="text-sm font-bold text-slate-900 dark:text-slate-100">Vous, comme revendeur</h3>
          {reseller.data && (
            <div className="mt-2 grid gap-3 text-xs sm:grid-cols-2">
              <div><p className="font-semibold text-slate-800 dark:text-slate-200">Ce qu’un distributeur lié voit</p><ul className="mt-1 list-disc pl-5 text-slate-700 dark:text-slate-300">{reseller.data.shared.map((s) => <li key={s}>{s}</li>)}</ul></div>
              <div><p className="font-semibold text-slate-800 dark:text-slate-200">Ce qu’il ne voit jamais</p><ul className="mt-1 list-disc pl-5 text-slate-700 dark:text-slate-300">{reseller.data.neverShared.map((s) => <li key={s}>{s}</li>)}</ul></div>
            </div>
          )}
          {incoming.length === 0 ? <p className="mt-3 text-sm text-slate-700 dark:text-slate-300">Aucun distributeur ne demande à vous voir, et aucun n’est lié.</p> : (
            <ul className="mt-3 divide-y divide-slate-100 rounded-xl border border-slate-200 dark:divide-slate-800 dark:border-slate-800">
              {incoming.map((l) => (
                <li key={l.id} className="flex flex-wrap items-center justify-between gap-2 px-3 py-2.5 text-sm">
                  <span><span className="font-semibold text-slate-900 dark:text-slate-100">{l.distributorName}</span> <span className="text-xs text-slate-600 dark:text-slate-400">{l.distributorEmail} · {l.status === 'PENDING' ? 'demande en attente' : 'lien actif'}</span></span>
                  <span className="flex gap-1">
                    {l.status === 'PENDING' && <button type="button" onClick={() => accept.mutate(l.id)} disabled={accept.isPending} className="inline-flex min-h-9 items-center gap-1 rounded-lg bg-slate-950 px-3 text-xs font-semibold text-white outline-none hover:bg-slate-800 focus-visible:ring-2 focus-visible:ring-violet-500 dark:bg-violet-600"><Check size={12} aria-hidden />Accepter</button>}
                    <button type="button" onClick={() => end.mutate(l.id)} disabled={end.isPending} className="inline-flex min-h-9 items-center gap-1 rounded-lg px-3 text-xs font-semibold text-rose-700 outline-none hover:bg-rose-50 focus-visible:ring-2 focus-visible:ring-rose-500 dark:text-rose-300 dark:hover:bg-rose-500/10"><X size={12} aria-hidden />{l.status === 'PENDING' ? 'Refuser' : 'Mettre fin au lien'}</button>
                  </span>
                </li>
              ))}
            </ul>
          )}
        </section>
      )}

      {isDistributor ? (
        <section aria-labelledby="as-distributor" className={card}>
          <h3 id="as-distributor" className="flex items-center gap-2 text-sm font-bold text-slate-900 dark:text-slate-100"><Network size={15} aria-hidden />Mes revendeurs · {distributor.data!.totals.resellers} lié{distributor.data!.totals.resellers > 1 ? 's' : ''}, {distributor.data!.totals.clients} client{distributor.data!.totals.clients > 1 ? 's' : ''} au total</h3>
          <form className="mt-3 flex flex-wrap items-end gap-2" onSubmit={(e) => { e.preventDefault(); if (email.trim()) invite.mutate(); }}>
            <div className="min-w-[240px] flex-1"><label htmlFor="dist-email" className="text-xs font-semibold text-slate-700 dark:text-slate-300">Adresse du compte revendeur</label><input id="dist-email" type="email" value={email} onChange={(e) => setEmail(e.target.value)} maxLength={255} placeholder="revendeur@cabinet.fr" className="mt-1 h-10 w-full rounded-lg border border-slate-200 bg-white px-3 text-sm outline-none focus:border-violet-400 focus:ring-4 focus:ring-violet-500/10 dark:border-slate-800 dark:bg-slate-900" /></div>
            <button type="submit" disabled={!email.trim() || invite.isPending} className="inline-flex min-h-10 items-center rounded-xl bg-slate-950 px-4 text-xs font-semibold text-white outline-none hover:bg-slate-800 focus-visible:ring-2 focus-visible:ring-violet-500 disabled:opacity-40 dark:bg-violet-600">Demander le lien</button>
          </form>
          <p className="mt-1 text-[11px] text-slate-600 dark:text-slate-400">La réponse est la même que l’adresse corresponde ou non à un compte : la demande ne révèle rien de qui est sur Humely.</p>
          {distributor.data!.links.length > 0 && (
            <div className="relative mt-3 overflow-x-auto rounded-xl border border-slate-200 dark:border-slate-800" tabIndex={0} role="region" aria-label="Revendeurs liés">
              <table className="w-full min-w-[620px] border-collapse text-left text-xs">
                <caption className="sr-only">Compteurs agrégés de chaque revendeur lié</caption>
                <thead><tr className="border-b border-slate-200 text-[11px] font-bold uppercase tracking-wider text-slate-600 dark:border-slate-800 dark:text-slate-400"><th scope="col" className="px-3 py-2">Revendeur</th><th scope="col" className="px-3 py-2 text-right">Clients</th><th scope="col" className="px-3 py-2 text-right">Actifs</th><th scope="col" className="px-3 py-2 text-right">Impayés</th><th scope="col" className="px-3 py-2 text-right">Essais</th><th scope="col" className="px-3 py-2 text-right">À traiter</th><th scope="col" className="px-3 py-2"><span className="sr-only">Actions</span></th></tr></thead>
                <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                  {distributor.data!.links.map((l) => <tr key={l.id}><th scope="row" className="px-3 py-2 text-left font-normal"><span className="font-semibold text-slate-900 dark:text-slate-100">{l.name ?? l.email}</span><span className="block text-slate-600 dark:text-slate-400">{l.status === 'PENDING' ? 'Demande en attente' : l.email}</span></th>{l.counters ? <><td className="px-3 py-2 text-right tabular-nums">{l.counters.total}</td><td className="px-3 py-2 text-right tabular-nums">{l.counters.active}</td><td className="px-3 py-2 text-right tabular-nums">{l.counters.paymentLate}</td><td className="px-3 py-2 text-right tabular-nums">{l.counters.trial}</td><td className="px-3 py-2 text-right tabular-nums">{l.counters.attention}</td></> : <td colSpan={5} className="px-3 py-2 text-slate-600 dark:text-slate-400">Aucun chiffre tant que le revendeur n’a pas accepté.</td>}<td className="px-3 py-2 text-right"><button type="button" onClick={() => end.mutate(l.id)} aria-label={`${l.status === 'PENDING' ? 'Retirer' : 'Terminer'} le lien avec ${l.name ?? l.email}`} className="min-h-9 rounded-lg px-2.5 font-semibold text-rose-700 outline-none hover:bg-rose-50 focus-visible:ring-2 focus-visible:ring-rose-500 dark:text-rose-300 dark:hover:bg-rose-500/10">{l.status === 'PENDING' ? 'Retirer' : 'Terminer'}</button></td></tr>)}
                </tbody>
              </table>
            </div>
          )}
        </section>
      ) : !user?.canCreateOrganizations && <EmptyState icon={Network} title="Réservé aux distributeurs et aux revendeurs" description="Le statut de distributeur est accordé par l’équipe Humely." />}
    </div>
  );
}
