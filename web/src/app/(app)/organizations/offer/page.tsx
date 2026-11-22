"use client";

import Link from 'next/link';
import { useState } from 'react';
import { Download, FileText, Loader2, Receipt } from 'lucide-react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { apiFetch } from '../../../../lib/api';
import { useAuth } from '../../../../lib/auth-context';
import { useToast } from '../../../../lib/toast-context';
import { formatMoney, statementCsv, tierSentence, type OfferInfo, type StatementResponse } from '../../../../lib/portfolio-advanced';
import { ConfirmActionDialog } from '../../../../components/campaigns/ConfirmActionDialog';
import { PortfolioNav } from '../../../../components/portfolio/PortfolioNav';

const card = 'rounded-2xl border border-slate-200 bg-white p-5 dark:border-slate-800 dark:bg-slate-900';

function TiersTable({ tiers }: { tiers: Array<{ minClients: number; discountPercent: number }> }) {
  if (tiers.length === 0) return <p className="mt-2 text-sm text-slate-700 dark:text-slate-300">Cette offre ne comporte pas de remise de volume.</p>;
  return (
    <table className="mt-2 w-full max-w-sm border-collapse text-left text-sm">
      <caption className="sr-only">Remise de volume selon le nombre de clients payants</caption>
      <thead><tr className="border-b border-slate-200 text-[11px] font-bold uppercase tracking-wider text-slate-600 dark:border-slate-800 dark:text-slate-400"><th scope="col" className="py-2">À partir de</th><th scope="col" className="py-2 text-right">Remise</th></tr></thead>
      <tbody className="divide-y divide-slate-100 dark:divide-slate-800">{tiers.map((t) => <tr key={t.minClients}><td className="py-2 text-slate-900 dark:text-slate-100">{t.minClients} clients</td><td className="py-2 text-right font-semibold tabular-nums text-slate-900 dark:text-slate-100">{t.discountPercent} %</td></tr>)}</tbody>
    </table>
  );
}

/**
 * "Offre partenaire" — the volume grid and the terms of the partner offer, the self-service way to become a reseller, and the consolidated statement of what the
 * cabinet would owe. The offer is set by the platform: until it publishes one there is no grid and no self-service, and this page says so. The statement is an
 * ESTIMATE from the clients you manage — never an invoice.
 */
export default function OfferPage() {
  const { user, switchOrganization } = useAuth();
  const toast = useToast();
  const queryClient = useQueryClient();
  const offer = useQuery<OfferInfo>({ queryKey: ['portfolio-offer'], queryFn: () => apiFetch('/portfolio/offer') });
  const reseller = Boolean(offer.data?.isReseller);
  const statement = useQuery<StatementResponse>({ queryKey: ['portfolio-statement'], queryFn: () => apiFetch('/portfolio/statement'), enabled: reseller });
  const [accepted, setAccepted] = useState(false);
  const [leaving, setLeaving] = useState(false);

  // The session carries `canCreateOrganizations`: re-issued so the rest of the app sees the change at once.
  const refreshSession = async () => { try { if (user?.tenantId) await switchOrganization(user.tenantId); } catch { /* the next sign-in picks it up */ } void queryClient.invalidateQueries(); };
  const activate = useMutation({
    mutationFn: () => apiFetch<OfferInfo>('/portfolio/offer/activate', { method: 'POST', body: JSON.stringify({ termsVersion: offer.data!.offer!.termsVersion }) }),
    onSuccess: async () => { await refreshSession(); toast.success('Statut de revendeur activé.'); },
    onError: (e) => toast.error(e instanceof Error ? e.message : 'Activation impossible'),
  });
  const deactivate = useMutation({
    mutationFn: () => apiFetch<OfferInfo>('/portfolio/offer/deactivate', { method: 'POST', body: '{}' }),
    onSuccess: async () => { setLeaving(false); await refreshSession(); toast.success('Statut de revendeur retiré.'); },
    onError: (e) => toast.error(e instanceof Error ? e.message : 'Action impossible'),
  });

  function download() {
    if (!statement.data) return;
    const blob = new Blob([statementCsv(statement.data.statement, statement.data.offer?.name ?? null)], { type: 'text/csv;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a'); a.href = url; a.download = `estimation-partenaire-${new Date().toISOString().slice(0, 10)}.csv`; document.body.appendChild(a); a.click(); a.remove(); URL.revokeObjectURL(url);
  }

  const o = offer.data?.offer ?? null;
  const st = statement.data?.statement;
  return (
    <div className="mx-auto max-w-[1450px] space-y-5">
      <div>
        <h2 className="text-2xl font-bold tracking-tight text-slate-950 dark:text-slate-100">Offre partenaire</h2>
        <p className="mt-1 text-sm text-slate-600 dark:text-slate-400">La grille de remise de volume, les conditions, et l’estimation consolidée de votre cabinet.</p>
      </div>
      <PortfolioNav />

      {offer.isLoading ? <p className="text-sm text-slate-600 dark:text-slate-400">Chargement…</p> : (
        <>
          <section aria-labelledby="offer-title" className={card}>
            <h3 id="offer-title" className="flex items-center gap-2 text-sm font-bold text-slate-900 dark:text-slate-100"><FileText size={15} aria-hidden />{o ? o.name : 'Offre partenaire'}</h3>
            {!o ? <p className="mt-2 text-sm text-slate-700 dark:text-slate-300">L’offre partenaire n’est pas encore définie : il n’y a pas de grille de remise, et l’activation en libre-service n’est pas ouverte. {reseller ? 'Votre statut de revendeur reste inchangé ; l’estimation ci-dessous utilise les prix publics.' : 'Pour devenir revendeur dès maintenant, contactez l’équipe Humely.'}</p> : (
              <>
                <TiersTable tiers={o.tiers} />
                {o.terms && <details className="mt-3 rounded-xl border border-slate-200 px-4 py-3 text-sm dark:border-slate-800"><summary className="cursor-pointer font-semibold text-slate-900 dark:text-slate-100">Conditions (version {o.termsVersion})</summary><p className="mt-2 whitespace-pre-line text-slate-700 dark:text-slate-300">{o.terms}</p></details>}
                {!reseller && offer.data?.selfServiceAvailable && (
                  <div className="mt-4 rounded-xl bg-violet-50/60 p-4 dark:bg-violet-500/10">
                    <p className="text-sm font-semibold text-slate-900 dark:text-slate-100">Devenir revendeur</p>
                    <p className="mt-1 text-xs text-slate-700 dark:text-slate-300">Vous pourrez créer et gérer plusieurs organisations clientes depuis ce compte. Il faut être propriétaire d’une organisation.</p>
                    <label className="mt-3 flex min-h-10 cursor-pointer items-start gap-2.5 text-sm text-slate-800 dark:text-slate-200"><input type="checkbox" checked={accepted} onChange={(e) => setAccepted(e.target.checked)} className="mt-1 h-4 w-4 rounded border-slate-300 text-violet-600" />J’ai lu et j’accepte les conditions de l’offre (version {o.termsVersion}).</label>
                    <button type="button" disabled={!accepted || activate.isPending} onClick={() => activate.mutate()} className="mt-2 inline-flex min-h-10 items-center gap-1.5 rounded-xl bg-slate-950 px-4 text-xs font-semibold text-white outline-none hover:bg-slate-800 focus-visible:ring-2 focus-visible:ring-violet-500 disabled:opacity-40 dark:bg-violet-600 dark:hover:bg-violet-500">{activate.isPending && <Loader2 size={13} className="animate-spin motion-reduce:animate-none" aria-hidden />}Activer le statut de revendeur</button>
                  </div>
                )}
                {!reseller && !offer.data?.selfServiceAvailable && <p className="mt-3 text-sm text-slate-700 dark:text-slate-300">L’activation en libre-service n’est pas ouverte : contactez l’équipe Humely pour devenir revendeur.</p>}
              </>
            )}
            {reseller && <p className="mt-3 text-xs text-slate-600 dark:text-slate-400">Vous êtes revendeur{offer.data?.acceptedTermsVersion ? ` (conditions version ${offer.data.acceptedTermsVersion} acceptées)` : ''}. <button type="button" onClick={() => setLeaving(true)} className="font-semibold text-slate-800 underline underline-offset-2 dark:text-slate-200">Renoncer à ce statut</button></p>}
          </section>

          {reseller && (
            <section aria-labelledby="statement-title" className={card}>
              <div className="flex flex-wrap items-start justify-between gap-2">
                <div>
                  <h3 id="statement-title" className="flex items-center gap-2 text-sm font-bold text-slate-900 dark:text-slate-100"><Receipt size={15} aria-hidden />Estimation consolidée (par mois)</h3>
                  <p className="mt-1 text-xs text-slate-600 dark:text-slate-400">Ce que le cabinet devrait selon l’offre, à partir des clients que vous gérez : prix publics de chacun, puis remise de volume. <strong>Une estimation, pas une facture.</strong></p>
                </div>
                <button type="button" onClick={download} disabled={!st} className="inline-flex min-h-10 items-center gap-1.5 rounded-xl border border-slate-300 px-4 text-xs font-semibold text-slate-800 outline-none hover:bg-slate-50 focus-visible:ring-2 focus-visible:ring-violet-500 disabled:opacity-40 dark:border-slate-600 dark:text-slate-100 dark:hover:bg-slate-800"><Download size={13} aria-hidden />Télécharger (CSV)</button>
              </div>
              {statement.isLoading || !st ? <p className="mt-3 text-sm text-slate-600 dark:text-slate-400">Calcul…</p> : (
                <>
                  <p className="mt-3 text-sm text-slate-800 dark:text-slate-200">{st.billableClients} client{st.billableClients > 1 ? 's' : ''} payant{st.billableClients > 1 ? 's' : ''}. {statement.data!.offer ? tierSentence(st.tier, st.next) : 'Aucune offre publiée : prix publics, sans remise.'}</p>
                  <dl className="mt-3 grid grid-cols-3 gap-3 text-sm">
                    {[['Prix publics', st.listCents], ['Remise', st.discountCents], ['Net estimé', st.netCents]].map(([label, cents]) => <div key={label as string} className="rounded-xl border border-slate-200 px-3 py-2 dark:border-slate-800"><dt className="text-[11px] font-bold uppercase tracking-wider text-slate-600 dark:text-slate-400">{label}</dt><dd className="mt-0.5 text-base font-bold tabular-nums text-slate-950 dark:text-slate-100">{formatMoney(cents as number, st.currency)}</dd></div>)}
                  </dl>
                  <div className="relative mt-3 overflow-x-auto rounded-xl border border-slate-200 dark:border-slate-800" tabIndex={0} role="region" aria-label="Détail de l’estimation par client">
                    <table className="w-full min-w-[560px] border-collapse text-left text-xs">
                      <caption className="sr-only">Prix public, remise et net de chaque client</caption>
                      <thead><tr className="border-b border-slate-200 text-[11px] font-bold uppercase tracking-wider text-slate-600 dark:border-slate-800 dark:text-slate-400"><th scope="col" className="px-3 py-2">Client</th><th scope="col" className="px-3 py-2">Offre</th><th scope="col" className="px-3 py-2 text-right">Collab.</th><th scope="col" className="px-3 py-2 text-right">Public</th><th scope="col" className="px-3 py-2 text-right">Net</th></tr></thead>
                      <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                        {st.lines.map((l) => <tr key={l.id}><th scope="row" className="px-3 py-2 text-left font-normal"><Link href={`/organizations/${l.id}`} className="font-semibold text-slate-900 underline-offset-2 hover:underline dark:text-slate-100">{l.name}</Link>{!l.billable && <span className="ml-2 text-slate-500 dark:text-slate-400">non facturable (essai, impayé ou suspendu)</span>}</th><td className="px-3 py-2 text-slate-700 dark:text-slate-300">{l.plan ?? '—'}</td><td className="px-3 py-2 text-right tabular-nums">{l.employees}</td><td className="px-3 py-2 text-right tabular-nums">{formatMoney(l.listCents, st.currency)}</td><td className="px-3 py-2 text-right font-semibold tabular-nums">{formatMoney(l.netCents, st.currency)}</td></tr>)}
                        {st.lines.length === 0 && <tr><td colSpan={5} className="px-3 py-4 text-center text-slate-600 dark:text-slate-400">Aucun client dont vous gérez l’abonnement.</td></tr>}
                      </tbody>
                    </table>
                  </div>
                </>
              )}
            </section>
          )}
        </>
      )}
      {leaving && <ConfirmActionDialog tone="danger" title="Renoncer au statut de revendeur ?" description="Vous ne pourrez plus créer de clients et vos clés d’API s’arrêteront. Vos organisations existantes restent à vous ; vous pourrez réactiver le statut si l’offre le permet." confirmLabel="Renoncer" pending={deactivate.isPending} onCancel={() => setLeaving(false)} onConfirm={() => deactivate.mutate()} />}
    </div>
  );
}
