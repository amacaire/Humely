"use client";

import { useState } from 'react';
import { Download, Loader2, Lock } from 'lucide-react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { apiFetch, bearerHeaders, getAccessToken, getApiOrigin } from '../../../../lib/api';
import { useToast } from '../../../../lib/toast-context';
import { PortfolioNav } from '../../../../components/portfolio/PortfolioNav';
import { PLAN_MARKETING, SELF_SERVE_PLAN_IDS, type SelfServePlanId } from '../../../../lib/commercial/catalog';
import { ConfirmActionDialog } from '../../../../components/campaigns/ConfirmActionDialog';

type Line = { organizationId: string; name: string; plan: SelfServePlanId; billableSeats: number; seatCap: number | null; billed: boolean; guarded?: boolean; listCents: number; discountCents: number; netCents: number; resaleCents: number | null; marginCents: number | null };
type Statement = { basis: 'CLIENTS' | 'COLLABORATORS'; metric: number; tier: { minClients: number; discountPercent: number } | null; next: { tier: { minClients: number; discountPercent: number }; missing: number } | null; lines: Line[]; billedClients: number; billedCollaborators: number; listCents: number; discountCents: number; netCents: number; resaleCents: number; marginCents: number; clientsWithoutResalePrice: number };
type Overview = {
  isReseller: boolean; termsAccepted: boolean; wholesaleOpen: boolean;
  offer: { name: string; tiers: Array<{ minClients: number; discountPercent: number }>; tierBasis: 'CLIENTS' | 'COLLABORATORS'; wholesaleEnabled: boolean } | null;
  statement: Statement; closings: Array<{ id: string; period: string; netCents: number; createdAt: string }>; candidates: Array<{ id: string; name: string; status: string }>; limits: string[];
};
const card = 'rounded-2xl border border-slate-200 bg-white p-5 dark:border-slate-800 dark:bg-slate-900';
const field = 'h-9 rounded-lg border border-slate-200 bg-white px-2 text-sm dark:border-slate-700 dark:bg-slate-950';
const eur = (cents: number | null) => (cents === null ? '—' : `${(cents / 100).toLocaleString('fr-FR', { minimumFractionDigits: 2, maximumFractionDigits: 2 })} €`);
const unit = (basis: 'CLIENTS' | 'COLLABORATORS', n: number) => (basis === 'CLIENTS' ? `${n} client${n > 1 ? 's' : ''}` : `${n} collaborateur${n > 1 ? 's' : ''}`);

function LineEditor({ line, onSave, onRelease, busy }: { line: Line; onSave: (v: { plan: string; seatCap: number | null; resaleMonthlyCents: number | null }) => void; onRelease: () => void; busy: boolean }) {
  const [plan, setPlan] = useState<string>(line.plan);
  const [cap, setCap] = useState(line.seatCap ? String(line.seatCap) : '');
  const [resale, setResale] = useState(line.resaleCents !== null ? String(line.resaleCents / 100) : '');
  return (
    <div className="flex flex-wrap items-end gap-2 border-t border-slate-100 bg-slate-50/60 px-4 py-3 dark:border-slate-800 dark:bg-slate-800/30">
      <label className="text-[11px] font-semibold text-slate-600 dark:text-slate-400">Offre<select value={plan} onChange={(e) => setPlan(e.target.value)} className={`${field} mt-1 block`}>{SELF_SERVE_PLAN_IDS.map((p) => <option key={p} value={p}>{PLAN_MARKETING[p].name}</option>)}</select></label>
      <label className="text-[11px] font-semibold text-slate-600 dark:text-slate-400">Plafond de collaborateurs<input type="number" min={1} value={cap} onChange={(e) => setCap(e.target.value)} placeholder="aucun" className={`${field} mt-1 block w-28`} /></label>
      <label className="text-[11px] font-semibold text-slate-600 dark:text-slate-400">Votre prix à ce client (€ HT / mois, privé)<input type="number" min={0} step="0.01" value={resale} onChange={(e) => setResale(e.target.value)} placeholder="facultatif" className={`${field} mt-1 block w-40`} /></label>
      <button type="button" disabled={busy} onClick={() => onSave({ plan, seatCap: cap ? Number(cap) : null, resaleMonthlyCents: resale ? Math.round(Number(resale) * 100) : null })} className="min-h-9 rounded-lg bg-slate-950 px-4 text-xs font-semibold text-white disabled:opacity-50">Enregistrer</button>
      <button type="button" disabled={busy} onClick={onRelease} className="min-h-9 rounded-lg border border-rose-200 px-3 text-xs font-semibold text-rose-700 disabled:opacity-50">Sortir de la facturation de gros</button>
    </div>
  );
}

/**
 * "Facturation de gros" — what Humely bills the cabinet for the clients it moved to partner billing, and the cabinet's own margin on them. Two figures, kept apart on
 * purpose: Humely's net wholesale price, and the cabinet's own price to its client, which Humely neither invoices nor sees on the client's side. A closing freezes a
 * month; the invoice, the VAT and the payment are settled under the cabinet's contract with Humely, not here.
 */
export default function PartnerBillingPage() {
  const toast = useToast();
  const queryClient = useQueryClient();
  const { data, isLoading } = useQuery<Overview>({ queryKey: ['partner-billing'], queryFn: () => apiFetch('/partner-billing') });
  const refresh = () => { void queryClient.invalidateQueries({ queryKey: ['partner-billing'] }); };
  const fail = (e: unknown) => toast.error(e instanceof Error ? e.message : 'Action impossible');
  const [editing, setEditing] = useState<string | null>(null);
  const [releasing, setReleasing] = useState<Line | null>(null);
  const [adding, setAdding] = useState({ id: '', plan: 'essentiel', cap: '', resale: '' });

  const assign = useMutation({
    mutationFn: (v: { id: string; plan: string; seatCap: number | null; resaleMonthlyCents: number | null }) => apiFetch(`/partner-billing/clients/${v.id}`, { method: 'PUT', body: JSON.stringify({ plan: v.plan, seatCap: v.seatCap, resaleMonthlyCents: v.resaleMonthlyCents }) }),
    onSuccess: () => { toast.success('Enregistré.'); setEditing(null); setAdding({ id: '', plan: 'essentiel', cap: '', resale: '' }); refresh(); }, onError: fail,
  });
  const release = useMutation({
    mutationFn: (id: string) => apiFetch(`/partner-billing/clients/${id}`, { method: 'DELETE', body: JSON.stringify({ confirm: true }) }),
    onSuccess: () => { setReleasing(null); toast.success('Client sorti de la facturation de gros.'); refresh(); }, onError: (e) => { setReleasing(null); fail(e); },
  });
  const close = useMutation({
    mutationFn: () => apiFetch('/partner-billing/close', { method: 'POST', body: JSON.stringify({}) }),
    onSuccess: () => { toast.success('Mois clôturé : le relevé est figé.'); refresh(); }, onError: fail,
  });
  async function download(period: string | null) {
    const response = await fetch(`${getApiOrigin()}/api/v1/partner-billing/export.csv${period ? `?period=${period}` : ''}`, { headers: bearerHeaders(getAccessToken()) });
    if (!response.ok) { toast.error('Export impossible.'); return; }
    const url = URL.createObjectURL(await response.blob());
    const a = document.createElement('a'); a.href = url; a.download = `facturation-gros-${period ?? 'estimation'}.csv`; document.body.appendChild(a); a.click(); a.remove(); URL.revokeObjectURL(url);
  }

  const s = data?.statement;
  return (
    <div className="space-y-6 pb-16">
      <PortfolioNav />
      <div>
        <h2 className="text-2xl font-bold tracking-tight text-slate-950 dark:text-slate-100">Facturation de gros</h2>
        <p className="mt-1 max-w-3xl text-sm text-slate-600 dark:text-slate-400">Pour les clients que Humely vous facture directement, à prix de gros. Votre propre prix à votre client reste le vôtre : Humely ne le facture pas.</p>
      </div>

      {isLoading && <p className="text-sm text-slate-500">Chargement…</p>}
      {data && !data.isReseller && <p role="note" className="rounded-xl bg-amber-50 px-4 py-3 text-sm text-amber-900 dark:bg-amber-500/10 dark:text-amber-200">Cette page est réservée aux comptes revendeur. Voyez l’onglet « Offre partenaire ».</p>}
      {data && data.isReseller && !data.offer && <p role="note" className="rounded-xl bg-slate-100 px-4 py-3 text-sm text-slate-700 dark:bg-slate-800 dark:text-slate-300">Aucune offre partenaire n’est publiée : il n’y a pas de grille de remise, et la facturation de gros n’est pas ouverte.</p>}
      {data && data.isReseller && data.offer && !data.wholesaleOpen && <p role="note" className="rounded-xl bg-slate-100 px-4 py-3 text-sm text-slate-700 dark:bg-slate-800 dark:text-slate-300">La facturation de gros n’est pas encore ouverte par Humely. Vous ne pouvez pas encore y placer de client.</p>}

      {data && s && data.isReseller && (
        <>
          <section className={card} aria-labelledby="statement-title">
            <div className="flex flex-wrap items-start justify-between gap-3">
              <div>
                <h3 id="statement-title" className="text-sm font-bold text-slate-900 dark:text-slate-100">Relevé en cours (estimation)</h3>
                <p className="mt-1 text-xs text-slate-600 dark:text-slate-400">
                  {s.tier ? <>Remise de <strong>{s.tier.discountPercent} %</strong> (palier à partir de {unit(s.basis, s.tier.minClients)}).</> : 'Aucune remise ne s’applique actuellement.'}
                  {s.next && <> Encore {unit(s.basis, s.next.missing)} pour atteindre {s.next.tier.discountPercent} %.</>}
                  {!data.offer?.tiers.length && ' L’offre ne comporte pas de grille de remise : les prix publics s’appliquent.'}
                </p>
              </div>
              <div className="flex gap-2">
                <button type="button" onClick={() => void download(null)} className="inline-flex min-h-9 items-center gap-1.5 rounded-lg border border-slate-300 px-3 text-xs font-semibold text-slate-700 dark:border-slate-700 dark:text-slate-300"><Download size={13} aria-hidden />CSV</button>
                <button type="button" disabled={close.isPending || s.lines.length === 0} onClick={() => close.mutate()} className="inline-flex min-h-9 items-center gap-1.5 rounded-lg bg-slate-950 px-3 text-xs font-semibold text-white disabled:opacity-50">{close.isPending && <Loader2 size={13} className="animate-spin" aria-hidden />}Clôturer le mois</button>
              </div>
            </div>
            <div className="mt-4 overflow-x-auto">
              <table className="w-full min-w-[820px] text-left text-sm">
                <caption className="sr-only">Clients facturés en gros</caption>
                <thead className="text-[11px] font-bold uppercase tracking-wider text-slate-500"><tr><th className="py-2 pr-3">Client</th><th className="py-2 pr-3">Offre</th><th className="py-2 pr-3 text-right">Collab.</th><th className="py-2 pr-3 text-right">Prix public</th><th className="py-2 pr-3 text-right">Remise</th><th className="py-2 pr-3 text-right">Net Humely</th><th className="py-2 pr-3 text-right text-violet-700">Votre prix (privé)</th><th className="py-2 text-right text-violet-700">Marge</th></tr></thead>
                <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                  {s.lines.length === 0 && <tr><td colSpan={8} className="py-4 text-slate-500">Aucun client n’est facturé en gros.</td></tr>}
                  {s.lines.map((l) => (
                    <tr key={l.organizationId} className="align-top">
                      <td className="py-2.5 pr-3 font-medium text-slate-900 dark:text-slate-100">{l.name}{!l.billed && <span className="ml-1 text-[11px] font-normal text-slate-500">(suspendu : non facturé)</span>}<button type="button" onClick={() => setEditing(editing === l.organizationId ? null : l.organizationId)} className="ml-2 text-[11px] font-semibold text-violet-700 hover:underline">{editing === l.organizationId ? 'Fermer' : 'Modifier'}</button></td>
                      <td className="py-2.5 pr-3">{PLAN_MARKETING[l.plan].name}</td>
                      <td className="py-2.5 pr-3 text-right">{l.billableSeats}{l.seatCap ? <span className="text-slate-500"> / {l.seatCap}</span> : ''}</td>
                      <td className="py-2.5 pr-3 text-right">{eur(l.listCents)}</td>
                      <td className="py-2.5 pr-3 text-right">−{eur(l.discountCents)}{l.guarded && <span title="La remise du palier est plafonnée pour ce client : la tarification de gros ne descend pas sous un prix net minimal par collaborateur." className="ml-1 rounded-full bg-amber-100 px-1.5 py-px text-[10px] font-bold text-amber-800 dark:bg-amber-500/15 dark:text-amber-300">plafonnée</span>}</td>
                      <td className="py-2.5 pr-3 text-right font-semibold">{eur(l.netCents)}</td>
                      <td className="py-2.5 pr-3 text-right text-violet-800 dark:text-violet-300">{eur(l.resaleCents)}</td>
                      <td className={`py-2.5 text-right font-medium ${l.marginCents !== null && l.marginCents < 0 ? 'text-rose-700' : 'text-violet-800 dark:text-violet-300'}`}>{eur(l.marginCents)}</td>
                    </tr>
                  ))}
                </tbody>
                {s.lines.length > 0 && <tfoot><tr className="border-t-2 border-slate-200 text-sm font-bold dark:border-slate-700"><td className="py-3 pr-3" colSpan={3}>Total · {s.billedClients} client{s.billedClients > 1 ? 's' : ''} · {s.billedCollaborators} collaborateurs</td><td className="py-3 pr-3 text-right">{eur(s.listCents)}</td><td className="py-3 pr-3 text-right">−{eur(s.discountCents)}</td><td className="py-3 pr-3 text-right">{eur(s.netCents)}</td><td className="py-3 pr-3 text-right text-violet-800 dark:text-violet-300">{eur(s.resaleCents)}</td><td className="py-3 text-right text-violet-800 dark:text-violet-300">{eur(s.marginCents)}</td></tr></tfoot>}
              </table>
            </div>
            {editing && s.lines.filter((l) => l.organizationId === editing).map((l) => <LineEditor key={l.organizationId} line={l} busy={assign.isPending || release.isPending} onSave={(v) => assign.mutate({ id: l.organizationId, ...v })} onRelease={() => setReleasing(l)} />)}
            <p className="mt-3 flex items-start gap-2 text-[11px] leading-5 text-slate-600 dark:text-slate-400"><Lock size={12} aria-hidden className="mt-0.5 shrink-0" />Les deux colonnes violettes ne concernent que vous : elles ne sont jamais visibles du client ni facturées par Humely. {s.clientsWithoutResalePrice > 0 && `${s.clientsWithoutResalePrice} client${s.clientsWithoutResalePrice > 1 ? 's' : ''} sans prix de revente renseigné : leur marge n’est pas calculée.`}</p>
          </section>

          {data.wholesaleOpen && data.termsAccepted && (
            <section className={card} aria-labelledby="add-title">
              <h3 id="add-title" className="text-sm font-bold text-slate-900 dark:text-slate-100">Facturer un client en gros</h3>
              {data.candidates.length === 0 ? <p className="mt-2 text-sm text-slate-600 dark:text-slate-400">Aucun client éligible : il faut en être propriétaire ou administrateur, qu’il n’ait pas d’abonnement en cours, et qu’il ne soit pas votre propre organisation.</p> : (
                <div className="mt-3 flex flex-wrap items-end gap-3">
                  <label className="text-[11px] font-semibold text-slate-600 dark:text-slate-400">Client<select value={adding.id} onChange={(e) => setAdding({ ...adding, id: e.target.value })} className={`${field} mt-1 block min-w-56`}><option value="">Choisir…</option>{data.candidates.map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}</select></label>
                  <label className="text-[11px] font-semibold text-slate-600 dark:text-slate-400">Offre<select value={adding.plan} onChange={(e) => setAdding({ ...adding, plan: e.target.value })} className={`${field} mt-1 block`}>{SELF_SERVE_PLAN_IDS.map((p) => <option key={p} value={p}>{PLAN_MARKETING[p].name}</option>)}</select></label>
                  <label className="text-[11px] font-semibold text-slate-600 dark:text-slate-400">Plafond<input type="number" min={1} value={adding.cap} onChange={(e) => setAdding({ ...adding, cap: e.target.value })} placeholder="aucun" className={`${field} mt-1 block w-24`} /></label>
                  <label className="text-[11px] font-semibold text-slate-600 dark:text-slate-400">Votre prix (€ HT / mois)<input type="number" min={0} step="0.01" value={adding.resale} onChange={(e) => setAdding({ ...adding, resale: e.target.value })} placeholder="facultatif" className={`${field} mt-1 block w-32`} /></label>
                  <button type="button" disabled={!adding.id || assign.isPending} onClick={() => assign.mutate({ id: adding.id, plan: adding.plan, seatCap: adding.cap ? Number(adding.cap) : null, resaleMonthlyCents: adding.resale ? Math.round(Number(adding.resale) * 100) : null })} className="min-h-9 rounded-lg bg-slate-950 px-4 text-xs font-semibold text-white disabled:opacity-50">Facturer en gros</button>
                </div>
              )}
            </section>
          )}

          <section className={card} aria-labelledby="closings-title">
            <h3 id="closings-title" className="text-sm font-bold text-slate-900 dark:text-slate-100">Mois clôturés</h3>
            <p className="mt-1 text-xs text-slate-600 dark:text-slate-400">Un relevé clôturé est figé : il ne change plus, quoi qu’il arrive ensuite. Il compte les collaborateurs facturables au moment de la clôture.</p>
            <ul className="mt-3 divide-y divide-slate-100 text-sm dark:divide-slate-800">
              {data.closings.length === 0 && <li className="py-2 text-slate-500">Aucun mois clôturé.</li>}
              {data.closings.map((c) => <li key={c.id} className="flex items-center justify-between gap-3 py-2"><span className="font-medium text-slate-900 dark:text-slate-100">{c.period}</span><span className="text-slate-600 dark:text-slate-400">{eur(c.netCents)} HT</span><button type="button" onClick={() => void download(c.period)} className="inline-flex items-center gap-1.5 text-xs font-semibold text-violet-700 hover:underline"><Download size={12} aria-hidden />CSV</button></li>)}
            </ul>
          </section>

          <ul className="space-y-1 text-[11px] leading-5 text-slate-600 dark:text-slate-400">{data.limits.map((l) => <li key={l}>• {l}</li>)}</ul>
        </>
      )}
      {releasing && <ConfirmActionDialog tone="danger" title={`Sortir ${releasing.name} de la facturation de gros ?`} description="Ce client reprend les règles ordinaires : s’il n’a ni essai en cours ni abonnement propre, il perdra l’accès aux produits jusqu’à ce qu’il s’abonne." confirmLabel="Sortir ce client" onConfirm={() => release.mutate(releasing.organizationId)} onCancel={() => setReleasing(null)} pending={release.isPending} />}
    </div>
  );
}
