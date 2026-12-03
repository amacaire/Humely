"use client";

import Link from 'next/link';
import { Suspense, useState } from 'react';
import { useRouter, useSearchParams } from 'next/navigation';
import { Download, FileText, Loader2, Receipt } from 'lucide-react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { apiFetch } from '../../../../lib/api';
import { useAuth } from '../../../../lib/auth-context';
import { useToast } from '../../../../lib/toast-context';
import { formatMoney, statementCsv, tierSentence, type OfferInfo, type StatementResponse } from '../../../../lib/portfolio-advanced';
import { ConfirmActionDialog } from '../../../../components/campaigns/ConfirmActionDialog';
import { PageLoading, PortfolioShell } from '../../../../components/portfolio/PortfolioShell';
import { WholesaleBilling, type PartnerBillingOverview } from '../../../../components/portfolio/WholesaleBilling';
import { ViewSwitch } from '../../../../components/portfolio/kit';

const card = 'rounded-2xl border border-slate-200 bg-white p-5 dark:border-slate-800 dark:bg-slate-900';
const link = 'font-semibold text-violet-700 underline-offset-2 hover:underline dark:text-violet-300';

type View = 'offre' | 'facturation' | 'estimation';
const VIEWS: View[] = ['offre', 'facturation', 'estimation'];

/** The session carries `canCreateOrganizations`: re-issued after a change of status, so the rest of the app sees it at once. */
function useRefreshSession() {
  const { user, switchOrganization } = useAuth();
  const queryClient = useQueryClient();
  return async () => { try { if (user?.tenantId) await switchOrganization(user.tenantId); } catch { /* the next sign-in picks it up */ } void queryClient.invalidateQueries(); };
}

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

/** The offer: its grid and terms, and the way in (or out) of the reseller status. The offer is set by the platform: until it publishes one there is no grid and no self-service. */
function OfferView({ offer, reseller, onLeave }: { offer: OfferInfo; reseller: boolean; onLeave: () => void }) {
  const toast = useToast();
  const refreshSession = useRefreshSession();
  const [accepted, setAccepted] = useState(false);
  const o = offer.offer;
  const activate = useMutation({
    mutationFn: () => apiFetch<OfferInfo>('/portfolio/offer/activate', { method: 'POST', body: JSON.stringify({ termsVersion: o!.termsVersion }) }),
    onSuccess: async () => { await refreshSession(); toast.success('Statut de revendeur activé.'); },
    onError: (e) => toast.error(e instanceof Error ? e.message : 'Activation impossible'),
  });
  return (
    <section aria-labelledby="offer-title" className={card}>
      <h2 id="offer-title" className="flex items-center gap-2 text-sm font-bold text-slate-900 dark:text-slate-100"><FileText size={15} aria-hidden />{o ? o.name : 'Offre partenaire'}</h2>
      {!o ? <p className="mt-2 text-sm text-slate-700 dark:text-slate-300">L’offre partenaire n’est pas encore définie : il n’y a pas de grille de remise, et l’activation en libre-service n’est pas ouverte. {reseller ? 'Votre statut de revendeur reste inchangé ; l’estimation utilise les prix publics.' : 'Pour devenir revendeur dès maintenant, contactez l’équipe Humely.'}</p> : (
        <>
          <TiersTable tiers={o.tiers} />
          {o.terms && <details className="mt-3 rounded-xl border border-slate-200 px-4 py-3 text-sm dark:border-slate-800"><summary className="cursor-pointer font-semibold text-slate-900 dark:text-slate-100">Conditions (version {o.termsVersion})</summary><p className="mt-2 whitespace-pre-line text-slate-700 dark:text-slate-300">{o.terms}</p></details>}
          {!reseller && offer.selfServiceAvailable && (
            <div className="mt-4 rounded-xl bg-violet-50/60 p-4 dark:bg-violet-500/10">
              <p className="text-sm font-semibold text-slate-900 dark:text-slate-100">Devenir revendeur</p>
              <p className="mt-1 text-xs text-slate-700 dark:text-slate-300">Vous pourrez créer et gérer plusieurs organisations clientes depuis ce compte. Il faut être propriétaire d’une organisation.</p>
              <label className="mt-3 flex min-h-10 cursor-pointer items-start gap-2.5 text-sm text-slate-800 dark:text-slate-200"><input type="checkbox" checked={accepted} onChange={(e) => setAccepted(e.target.checked)} className="mt-1 h-4 w-4 rounded border-slate-300 text-violet-600" />J’ai lu et j’accepte les conditions de l’offre (version {o.termsVersion}).</label>
              <button type="button" disabled={!accepted || activate.isPending} onClick={() => activate.mutate()} className="mt-2 inline-flex min-h-10 items-center gap-1.5 rounded-xl bg-slate-950 px-4 text-xs font-semibold text-white outline-none hover:bg-slate-800 focus-visible:ring-2 focus-visible:ring-violet-500 disabled:opacity-40 dark:bg-violet-600 dark:hover:bg-violet-500">{activate.isPending && <Loader2 size={13} className="animate-spin motion-reduce:animate-none" aria-hidden />}Activer le statut de revendeur</button>
            </div>
          )}
          {!reseller && !offer.selfServiceAvailable && <p className="mt-3 text-sm text-slate-700 dark:text-slate-300">L’activation en libre-service n’est pas ouverte : contactez l’équipe Humely pour devenir revendeur.</p>}
        </>
      )}
      {reseller && <p className="mt-3 text-xs text-slate-600 dark:text-slate-400">Vous êtes revendeur{offer.acceptedTermsVersion ? ` (conditions version ${offer.acceptedTermsVersion} acceptées)` : ''}. <button type="button" onClick={onLeave} className="font-semibold text-slate-800 underline underline-offset-2 dark:text-slate-200">Renoncer à ce statut</button></p>}
    </section>
  );
}

/**
 * The estimate under the published offer, from the clients whose subscription the cabinet manages: their public prices, then the volume discount. It is NOT what Humely
 * bills (that is the wholesale billing, its own view) and never an invoice. Only the clients that count are listed; the others are counted, not lined up at 0 €.
 */
function EstimateView({ onWholesale }: { onWholesale: () => void }) {
  const statement = useQuery<StatementResponse>({ queryKey: ['portfolio-statement'], queryFn: () => apiFetch('/portfolio/statement') });
  const st = statement.data?.statement;
  function download() {
    if (!statement.data) return;
    const blob = new Blob([statementCsv(statement.data.statement, statement.data.offer?.name ?? null)], { type: 'text/csv;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a'); a.href = url; a.download = `estimation-partenaire-${new Date().toISOString().slice(0, 10)}.csv`; document.body.appendChild(a); a.click(); a.remove(); URL.revokeObjectURL(url);
  }
  const counted = st?.lines.filter((l) => l.billable) ?? [];
  const others = (st?.lines.length ?? 0) - counted.length;
  return (
    <section aria-labelledby="estimate-title" className={card}>
      <div className="flex flex-wrap items-start justify-between gap-2">
        <div>
          <h2 id="estimate-title" className="flex items-center gap-2 text-sm font-bold text-slate-900 dark:text-slate-100"><Receipt size={15} aria-hidden />Estimation selon l’offre (par mois)</h2>
          <p className="mt-1 max-w-2xl text-xs leading-5 text-slate-600 dark:text-slate-400">Prix publics de chaque client dont vous gérez l’abonnement, puis remise de volume. <strong>Une estimation, pas une facture</strong> : ce que Humely vous facture vraiment se lit dans <button type="button" onClick={onWholesale} className={link}>Facturation de gros</button>.</p>
        </div>
        <button type="button" onClick={download} disabled={!st} className="inline-flex min-h-10 items-center gap-1.5 rounded-xl border border-slate-300 px-4 text-xs font-semibold text-slate-800 outline-none hover:bg-slate-50 focus-visible:ring-2 focus-visible:ring-violet-500 disabled:opacity-40 dark:border-slate-600 dark:text-slate-100 dark:hover:bg-slate-800"><Download size={13} aria-hidden />Télécharger (CSV)</button>
      </div>
      {statement.isLoading ? <p className="mt-3 text-sm text-slate-600 dark:text-slate-400">Calcul…</p>
        : statement.isError || !st ? <p role="alert" className="mt-3 text-sm text-rose-700 dark:text-rose-300">L’estimation n’a pas pu être calculée. <button type="button" onClick={() => void statement.refetch()} className="font-semibold underline">Réessayer</button></p>
        : (
          <>
            <p className="mt-3 text-sm text-slate-800 dark:text-slate-200">{st.billableClients} client{st.billableClients > 1 ? 's' : ''} payant{st.billableClients > 1 ? 's' : ''}. {statement.data!.offer ? tierSentence(st.tier, st.next) : 'Aucune offre publiée : prix publics, sans remise.'}</p>
            <dl className="mt-3 grid grid-cols-3 gap-3 text-sm">
              {[['Prix publics', st.listCents], ['Remise', st.discountCents], ['Net estimé', st.netCents]].map(([label, cents]) => <div key={label as string} className="rounded-xl border border-slate-200 px-3 py-2 dark:border-slate-800"><dt className="text-[11px] font-bold uppercase tracking-wider text-slate-600 dark:text-slate-400">{label}</dt><dd className="mt-0.5 text-base font-bold tabular-nums text-slate-950 dark:text-slate-100">{formatMoney(cents as number, st.currency)}</dd></div>)}
            </dl>
            {counted.length === 0 ? <p className="mt-3 text-sm text-slate-600 dark:text-slate-400">Aucun client dont vous gérez l’abonnement n’est facturable pour l’instant.</p> : (
              <div className="relative mt-3 overflow-x-auto rounded-xl border border-slate-200 dark:border-slate-800" tabIndex={0} role="region" aria-label="Détail de l’estimation par client">
                <table className="w-full min-w-[560px] border-collapse text-left text-xs">
                  <caption className="sr-only">Prix public, remise et net de chaque client facturable</caption>
                  <thead><tr className="border-b border-slate-200 text-[11px] font-bold uppercase tracking-wider text-slate-600 dark:border-slate-800 dark:text-slate-400"><th scope="col" className="px-3 py-2">Client</th><th scope="col" className="px-3 py-2">Offre</th><th scope="col" className="px-3 py-2 text-right">Collab.</th><th scope="col" className="px-3 py-2 text-right">Public</th><th scope="col" className="px-3 py-2 text-right">Net</th></tr></thead>
                  <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                    {counted.map((l) => <tr key={l.id}><th scope="row" className="px-3 py-2 text-left font-normal"><Link href={`/organizations/${l.id}`} className="font-semibold text-slate-900 underline-offset-2 hover:underline dark:text-slate-100">{l.name}</Link></th><td className="px-3 py-2 text-slate-700 dark:text-slate-300">{l.plan ?? '—'}</td><td className="px-3 py-2 text-right tabular-nums">{l.employees}</td><td className="px-3 py-2 text-right tabular-nums">{formatMoney(l.listCents, st.currency)}</td><td className="px-3 py-2 text-right font-semibold tabular-nums">{formatMoney(l.netCents, st.currency)}</td></tr>)}
                  </tbody>
                </table>
              </div>
            )}
            {others > 0 && <p className="mt-2 text-xs text-slate-600 dark:text-slate-400">{others} autre{others > 1 ? 's' : ''} client{others > 1 ? 's' : ''} non compté{others > 1 ? 's' : ''} : essai, impayé, suspendu ou sans abonnement géré par vous.</p>}
          </>
        )}
    </section>
  );
}

/**
 * "Offre et facturation" — the partner offer and everything that follows from it, in one place and three views: the OFFER (grid, terms, reseller status), the WHOLESALE
 * BILLING (what Humely bills the cabinet for the clients moved to partner billing, and its margin) and the ESTIMATE under the offer for the clients it manages. The view
 * is carried in the address (`?vue=`); a reseller whose wholesale billing is open lands on it, everyone else on the offer. The old /billing address leads here.
 */
function OfferAndBilling() {
  const toast = useToast();
  const refreshSession = useRefreshSession();
  const router = useRouter();
  const params = useSearchParams();
  const offer = useQuery<OfferInfo>({ queryKey: ['portfolio-offer'], queryFn: () => apiFetch('/portfolio/offer') });
  const reseller = Boolean(offer.data?.isReseller);
  const billing = useQuery<PartnerBillingOverview>({ queryKey: ['partner-billing'], queryFn: () => apiFetch('/partner-billing'), enabled: reseller });
  const [leaving, setLeaving] = useState(false);
  const deactivate = useMutation({
    mutationFn: () => apiFetch<OfferInfo>('/portfolio/offer/deactivate', { method: 'POST', body: '{}' }),
    onSuccess: async () => { setLeaving(false); await refreshSession(); toast.success('Statut de revendeur retiré.'); },
    onError: (e) => toast.error(e instanceof Error ? e.message : 'Action impossible'),
  });

  const ready = !offer.isLoading && (!reseller || !billing.isLoading);
  const asked = params.get('vue');
  const wanted = (VIEWS as string[]).includes(asked ?? '') ? (asked as View) : null;
  // A non-reseller has only the offer; a reseller lands on the billing when it is open, on the offer otherwise.
  const view: View = !reseller ? 'offre' : wanted ?? (billing.data?.wholesaleOpen ? 'facturation' : 'offre');
  const setView = (next: View) => router.replace(`/organizations/offer?vue=${next}`, { scroll: false });

  return (
    <PortfolioShell title="Offre et facturation" description="Les conditions de l’offre partenaire, ce que Humely vous facture en gros, et l’estimation sur vos clients abonnés." scoped={false}>
      {!ready ? <PageLoading /> : (
        <>
          {reseller && (
            <ViewSwitch<View> label="Vue de la page" value={view} onChange={setView} options={[
              { value: 'offre', label: 'Offre', hint: 'La grille de remise, les conditions, votre statut' },
              { value: 'facturation', label: 'Facturation de gros', hint: 'Ce que Humely vous facture, et votre marge' },
              { value: 'estimation', label: 'Estimation', hint: 'Selon l’offre, sur les clients dont vous gérez l’abonnement' },
            ]} />
          )}
          {view === 'offre' && offer.data && <OfferView offer={offer.data} reseller={reseller} onLeave={() => setLeaving(true)} />}
          {view === 'facturation' && <WholesaleBilling />}
          {view === 'estimation' && <EstimateView onWholesale={() => setView('facturation')} />}
        </>
      )}
      {leaving && <ConfirmActionDialog tone="danger" title="Renoncer au statut de revendeur ?" description="Vous ne pourrez plus créer de clients et vos clés d’API s’arrêteront. Vos organisations existantes restent à vous ; vous pourrez réactiver le statut si l’offre le permet." confirmLabel="Renoncer" pending={deactivate.isPending} onCancel={() => setLeaving(false)} onConfirm={() => deactivate.mutate()} />}
    </PortfolioShell>
  );
}

export default function Page() {
  return <Suspense fallback={<PageLoading />}><OfferAndBilling /></Suspense>;
}
