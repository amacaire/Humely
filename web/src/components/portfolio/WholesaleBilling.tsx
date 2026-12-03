"use client";

import { useState } from 'react';
import { Download, Loader2, Lock, Plus, X } from 'lucide-react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { apiFetch, bearerHeaders, getAccessToken, getApiOrigin } from '../../lib/api';
import { useToast } from '../../lib/toast-context';
import { PLAN_MARKETING, WHOLESALE_PLAN_IDS, type SelfServePlanId } from '../../lib/commercial/catalog';
import { ConfirmActionDialog } from '../campaigns/ConfirmActionDialog';
import { MetricStrip, Note, StateLabel, TableShell, control, focus, panel, td, th } from './kit';

type Line = { organizationId: string; name: string; plan: SelfServePlanId; billableSeats: number; seatCap: number | null; billed: boolean; guarded?: boolean; listCents: number; discountCents: number; netCents: number; resaleCents: number | null; marginCents: number | null };
type Statement = { basis: 'CLIENTS' | 'COLLABORATORS'; metric: number; tier: { minClients: number; discountPercent: number } | null; next: { tier: { minClients: number; discountPercent: number }; missing: number } | null; lines: Line[]; billedClients: number; billedCollaborators: number; listCents: number; discountCents: number; netCents: number; resaleCents: number; marginCents: number; clientsWithoutResalePrice: number };
export type PartnerBillingOverview = {
  isReseller: boolean; termsAccepted: boolean; wholesaleOpen: boolean;
  offer: { name: string; tiers: Array<{ minClients: number; discountPercent: number }>; tierBasis: 'CLIENTS' | 'COLLABORATORS'; wholesaleEnabled: boolean } | null;
  statement: Statement; closings: Array<{ id: string; period: string; netCents: number; createdAt: string }>; candidates: Array<{ id: string; name: string; status: string }>; limits: string[];
};
const eur = (cents: number | null) => (cents === null ? '—' : `${(cents / 100).toLocaleString('fr-FR', { minimumFractionDigits: 2, maximumFractionDigits: 2 })} €`);
const unit = (basis: 'CLIENTS' | 'COLLABORATORS', n: number) => (basis === 'CLIENTS' ? `${n} client${n > 1 ? 's' : ''}` : `${n} collaborateur${n > 1 ? 's' : ''}`);
const quiet = `inline-flex min-h-10 items-center gap-1.5 rounded-xl border border-slate-300 px-4 text-sm font-semibold text-slate-800 hover:bg-slate-50 disabled:opacity-50 dark:border-slate-600 dark:text-slate-100 dark:hover:bg-slate-800 ${focus}`;
const primary = `inline-flex min-h-10 items-center gap-1.5 rounded-xl bg-slate-950 px-4 text-sm font-semibold text-white hover:bg-slate-800 disabled:opacity-50 dark:bg-violet-600 dark:hover:bg-violet-500 ${focus}`;
const smallControl = `${control} !h-9 !px-2`;
const label = 'text-xs font-semibold text-slate-700 dark:text-slate-300';

function LineEditor({ line, onSave, onRelease, busy }: { line: Line; onSave: (v: { plan: string; seatCap: number | null; resaleMonthlyCents: number | null }) => void; onRelease: () => void; busy: boolean }) {
  const [plan, setPlan] = useState<string>(line.plan);
  const [cap, setCap] = useState(line.seatCap ? String(line.seatCap) : '');
  const [resale, setResale] = useState(line.resaleCents !== null ? String(line.resaleCents / 100) : '');
  const id = `edit-${line.organizationId}`;
  return (
    <form className="flex flex-wrap items-end gap-3 border-t border-slate-100 bg-slate-50/60 px-5 py-3 dark:border-slate-800 dark:bg-slate-800/30" onSubmit={(e) => { e.preventDefault(); onSave({ plan, seatCap: cap ? Number(cap) : null, resaleMonthlyCents: resale ? Math.round(Number(resale) * 100) : null }); }}>
      <div><label htmlFor={`${id}-plan`} className={label}>Offre</label><select id={`${id}-plan`} value={plan} onChange={(e) => setPlan(e.target.value)} className={`${smallControl} mt-1 block`}>{WHOLESALE_PLAN_IDS.map((p) => <option key={p} value={p}>{PLAN_MARKETING[p].name}</option>)}</select></div>
      <div><label htmlFor={`${id}-cap`} className={label}>Plafond de collaborateurs</label><input id={`${id}-cap`} type="number" min={1} value={cap} onChange={(e) => setCap(e.target.value)} placeholder="aucun" className={`${smallControl} mt-1 block w-28`} /></div>
      <div><label htmlFor={`${id}-resale`} className={label}>Votre prix à ce client (€ HT / mois, privé)</label><input id={`${id}-resale`} type="number" min={0} step="0.01" value={resale} onChange={(e) => setResale(e.target.value)} placeholder="facultatif" className={`${smallControl} mt-1 block w-44`} /></div>
      <button type="submit" disabled={busy} className={`${primary} min-h-9`}>Enregistrer</button>
      <button type="button" disabled={busy} onClick={onRelease} className={`inline-flex min-h-9 items-center rounded-xl border border-rose-200 px-3 text-sm font-semibold text-rose-700 hover:bg-rose-50 disabled:opacity-50 dark:border-rose-500/40 dark:text-rose-300 dark:hover:bg-rose-500/10 ${focus}`}>Sortir de la facturation de gros</button>
    </form>
  );
}

/**
 * "Facturation de gros" — what Humely bills the cabinet for the clients it moved to partner billing, and the cabinet's own margin on them. Two figures, kept apart on
 * purpose: Humely's net wholesale price, and the cabinet's own price to its client, which Humely neither invoices nor sees on the client's side. A closing freezes a
 * month; the invoice, the VAT and the payment are settled under the cabinet's contract with Humely, not here.
 *
 * The figures come first (clients, collaborators, net, margin), then the statement line by line; moving a new client to wholesale is a button, not a form left open.
 */
export function WholesaleBilling() {
  const toast = useToast();
  const queryClient = useQueryClient();
  const { data, isLoading } = useQuery<PartnerBillingOverview>({ queryKey: ['partner-billing'], queryFn: () => apiFetch('/partner-billing') });
  const refresh = () => { void queryClient.invalidateQueries({ queryKey: ['partner-billing'] }); };
  const fail = (e: unknown) => toast.error(e instanceof Error ? e.message : 'Action impossible');
  const [editing, setEditing] = useState<string | null>(null);
  const [releasing, setReleasing] = useState<Line | null>(null);
  const [addOpen, setAddOpen] = useState(false);
  const [adding, setAdding] = useState({ id: '', plan: 'essentiel', cap: '', resale: '' });

  const assign = useMutation({
    mutationFn: (v: { id: string; plan: string; seatCap: number | null; resaleMonthlyCents: number | null }) => apiFetch(`/partner-billing/clients/${v.id}`, { method: 'PUT', body: JSON.stringify({ plan: v.plan, seatCap: v.seatCap, resaleMonthlyCents: v.resaleMonthlyCents }) }),
    onSuccess: () => { toast.success('Enregistré.'); setEditing(null); setAddOpen(false); setAdding({ id: '', plan: 'essentiel', cap: '', resale: '' }); refresh(); }, onError: fail,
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
  const noResale = s ? s.clientsWithoutResalePrice : 0;
  const canAdd = Boolean(data?.wholesaleOpen && data.termsAccepted);
  return (
    <div className="space-y-6">
      <p className="max-w-3xl text-sm leading-6 text-slate-600 dark:text-slate-400">Pour les clients que Humely vous facture directement, à prix de gros. Votre propre prix à votre client reste le vôtre : Humely ne le facture pas.</p>

      {isLoading && <p role="status" className="text-sm text-slate-600 dark:text-slate-400">Chargement…</p>}
      {data && !data.isReseller && <p role="note" className="rounded-xl bg-amber-50 px-4 py-3 text-sm text-amber-900 dark:bg-amber-500/10 dark:text-amber-200">Cette page est réservée aux comptes revendeur. Voyez la vue « Offre » de cette page.</p>}
      {data && data.isReseller && !data.offer && <p role="note" className="rounded-xl bg-slate-100 px-4 py-3 text-sm text-slate-700 dark:bg-slate-800 dark:text-slate-300">Aucune offre partenaire n’est publiée : il n’y a pas de grille de remise, et la facturation de gros n’est pas ouverte.</p>}
      {data && data.isReseller && data.offer && !data.wholesaleOpen && <p role="note" className="rounded-xl bg-slate-100 px-4 py-3 text-sm text-slate-700 dark:bg-slate-800 dark:text-slate-300">La facturation de gros n’est pas encore ouverte par Humely. Vous ne pouvez pas encore y placer de client.</p>}

      {data && s && data.isReseller && (
        <>
          <MetricStrip label="La facturation de gros en chiffres" items={[
            { key: 'clients', label: 'Clients facturés', value: s.billedClients, detail: s.tier ? `remise de ${s.tier.discountPercent} %` : 'aucune remise de palier' },
            { key: 'seats', label: 'Collaborateurs facturables', value: s.billedCollaborators.toLocaleString('fr-FR'), detail: 'au moment du relevé' },
            { key: 'net', label: 'Net Humely', value: eur(s.netCents), detail: s.lines.length > 0 ? `prix publics ${eur(s.listCents)} − remise ${eur(s.discountCents)}` : 'rien à facturer pour l’instant' },
            { key: 'margin', label: 'Votre marge (privée)', value: noResale === s.lines.length ? '—' : eur(s.marginCents), tone: s.marginCents < 0 && noResale < s.lines.length ? 'bad' : 'neutral', detail: noResale === 0 ? 'sur tous vos clients' : noResale === s.lines.length ? 'aucun prix de revente renseigné' : `non calculée pour ${noResale} client${noResale > 1 ? 's' : ''} sans prix de revente` },
          ]} />

          <section aria-labelledby="statement-title" className={`${panel} overflow-hidden`}>
            <div className="flex flex-wrap items-start justify-between gap-3 border-b border-slate-100 px-5 py-3 dark:border-slate-800">
              <div>
                <h2 id="statement-title" className="text-sm font-semibold text-slate-950 dark:text-slate-100">Relevé du mois en cours (avant clôture)</h2>
                <div className="mt-0.5"><Note>
                  {s.tier ? <>Remise de <strong>{s.tier.discountPercent} %</strong> (palier à partir de {unit(s.basis, s.tier.minClients)}).</> : 'Aucune remise ne s’applique actuellement.'}
                  {s.next && <> Encore {unit(s.basis, s.next.missing)} pour atteindre {s.next.tier.discountPercent} %.</>}
                  {!data.offer?.tiers.length && ' L’offre ne comporte pas de grille de remise : les prix publics s’appliquent.'}
                </Note></div>
              </div>
              <div className="flex flex-wrap gap-2">
                {canAdd && <button type="button" onClick={() => setAddOpen((v) => !v)} aria-expanded={addOpen} aria-controls="add-wholesale" className={quiet}>{addOpen ? <><X size={14} aria-hidden />Fermer</> : <><Plus size={14} aria-hidden />Facturer un client en gros</>}</button>}
                <button type="button" onClick={() => void download(null)} className={quiet}><Download size={14} aria-hidden />CSV</button>
                <button type="button" disabled={close.isPending || s.lines.length === 0} onClick={() => close.mutate()} className={primary}>{close.isPending && <Loader2 size={14} className="animate-spin motion-reduce:animate-none" aria-hidden />}Clôturer le mois</button>
              </div>
            </div>

            {addOpen && canAdd && (
              <div id="add-wholesale" className="border-b border-slate-100 bg-slate-50/60 px-5 py-4 dark:border-slate-800 dark:bg-slate-800/30">
                {data.candidates.length === 0 ? <p className="text-sm text-slate-700 dark:text-slate-300">Aucun client éligible : il faut en être propriétaire ou administrateur, qu’il n’ait pas d’abonnement en cours, et qu’il ne soit pas votre propre organisation.</p> : (
                  <form className="flex flex-wrap items-end gap-3" onSubmit={(e) => { e.preventDefault(); if (adding.id) assign.mutate({ id: adding.id, plan: adding.plan, seatCap: adding.cap ? Number(adding.cap) : null, resaleMonthlyCents: adding.resale ? Math.round(Number(adding.resale) * 100) : null }); }}>
                    <div><label htmlFor="add-client" className={label}>Client</label><select id="add-client" value={adding.id} onChange={(e) => setAdding({ ...adding, id: e.target.value })} className={`${smallControl} mt-1 block min-w-56`}><option value="">Choisir…</option>{data.candidates.map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}</select></div>
                    <div><label htmlFor="add-plan" className={label}>Offre</label><select id="add-plan" value={adding.plan} onChange={(e) => setAdding({ ...adding, plan: e.target.value })} className={`${smallControl} mt-1 block`}>{WHOLESALE_PLAN_IDS.map((p) => <option key={p} value={p}>{PLAN_MARKETING[p].name}</option>)}</select></div>
                    <div><label htmlFor="add-cap" className={label}>Plafond</label><input id="add-cap" type="number" min={1} value={adding.cap} onChange={(e) => setAdding({ ...adding, cap: e.target.value })} placeholder="aucun" className={`${smallControl} mt-1 block w-24`} /></div>
                    <div><label htmlFor="add-resale" className={label}>Votre prix (€ HT / mois)</label><input id="add-resale" type="number" min={0} step="0.01" value={adding.resale} onChange={(e) => setAdding({ ...adding, resale: e.target.value })} placeholder="facultatif" className={`${smallControl} mt-1 block w-36`} /></div>
                    <button type="submit" disabled={!adding.id || assign.isPending} className={`${primary} min-h-9`}>Facturer en gros</button>
                  </form>
                )}
              </div>
            )}

            {s.lines.length === 0 ? <p className="px-5 py-6 text-sm text-slate-700 dark:text-slate-300">Aucun client n’est facturé en gros.{canAdd ? ' Utilisez « Facturer un client en gros » pour en ajouter un.' : ''}</p> : (
              <TableShell label="Clients facturés en gros">
                <table className="w-full min-w-[820px] border-collapse text-sm">
                  <caption className="sr-only">Clients facturés en gros</caption>
                  <thead><tr className="border-b border-slate-100 dark:border-slate-800"><th scope="col" className={th}>Client</th><th scope="col" className={th}>Offre</th><th scope="col" className={`${th} text-right`}>Collab.</th><th scope="col" className={`${th} text-right`}>Prix public</th><th scope="col" className={`${th} text-right`}>Remise</th><th scope="col" className={`${th} text-right`}>Net Humely</th><th scope="col" className={`${th} text-right text-violet-700 dark:text-violet-300`}>Votre prix (privé)</th><th scope="col" className={`${th} text-right text-violet-700 dark:text-violet-300`}>Marge</th></tr></thead>
                  <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                    {s.lines.map((l) => (
                      <tr key={l.organizationId}>
                        <th scope="row" className={`${td} text-left font-normal`}>
                          <span className="font-semibold text-slate-950 dark:text-slate-100">{l.name}</span>{!l.billed && <StateLabel tone="muted" className="ml-2 !text-xs">Suspendu : non facturé</StateLabel>}
                          <button type="button" onClick={() => setEditing(editing === l.organizationId ? null : l.organizationId)} aria-expanded={editing === l.organizationId} aria-label={`${editing === l.organizationId ? 'Fermer' : 'Modifier'} la facturation de ${l.name}`} className={`ml-2 rounded text-xs font-semibold text-violet-700 hover:underline dark:text-violet-300 ${focus}`}>{editing === l.organizationId ? 'Fermer' : 'Modifier'}</button>
                        </th>
                        <td className={td}>{PLAN_MARKETING[l.plan].name}</td>
                        <td className={`${td} text-right tabular-nums`}>{l.billableSeats}{l.seatCap ? <span className="text-slate-600 dark:text-slate-400"> / {l.seatCap}</span> : ''}</td>
                        <td className={`${td} text-right tabular-nums`}>{eur(l.listCents)}</td>
                        <td className={`${td} text-right tabular-nums`}>−{eur(l.discountCents)}{l.guarded && <span title="La remise du palier est plafonnée pour ce client : la tarification de gros ne descend pas sous un prix net minimal par collaborateur." className="ml-1 rounded-full bg-amber-100 px-1.5 py-px text-[10px] font-bold text-amber-800 dark:bg-amber-500/15 dark:text-amber-300">plafonnée</span>}</td>
                        <td className={`${td} text-right font-semibold tabular-nums`}>{eur(l.netCents)}</td>
                        <td className={`${td} text-right tabular-nums text-violet-800 dark:text-violet-300`}>{eur(l.resaleCents)}</td>
                        <td className={`${td} text-right font-medium tabular-nums ${l.marginCents !== null && l.marginCents < 0 ? 'text-rose-700 dark:text-rose-300' : 'text-violet-800 dark:text-violet-300'}`}>{eur(l.marginCents)}</td>
                      </tr>
                    ))}
                  </tbody>
                  <tfoot><tr className="border-t-2 border-slate-200 text-sm font-bold dark:border-slate-700"><td className={td} colSpan={3}>Total · {s.billedClients} client{s.billedClients > 1 ? 's' : ''} · {s.billedCollaborators} collaborateurs</td><td className={`${td} text-right tabular-nums`}>{eur(s.listCents)}</td><td className={`${td} text-right tabular-nums`}>−{eur(s.discountCents)}</td><td className={`${td} text-right tabular-nums`}>{eur(s.netCents)}</td><td className={`${td} text-right tabular-nums text-violet-800 dark:text-violet-300`}>{eur(s.resaleCents)}</td><td className={`${td} text-right tabular-nums text-violet-800 dark:text-violet-300`}>{eur(s.marginCents)}</td></tr></tfoot>
                </table>
              </TableShell>
            )}
            {editing && s.lines.filter((l) => l.organizationId === editing).map((l) => <LineEditor key={l.organizationId} line={l} busy={assign.isPending || release.isPending} onSave={(v) => assign.mutate({ id: l.organizationId, ...v })} onRelease={() => setReleasing(l)} />)}
            <p className="flex items-start gap-2 border-t border-slate-100 px-5 py-3 text-xs leading-5 text-slate-600 dark:border-slate-800 dark:text-slate-400"><Lock size={12} aria-hidden className="mt-1 shrink-0" />Les deux colonnes violettes ne concernent que vous : elles ne sont jamais visibles du client ni facturées par Humely.{noResale > 0 && ` ${noResale} client${noResale > 1 ? 's' : ''} sans prix de revente renseigné : ${noResale > 1 ? 'leur marge n’est' : 'sa marge n’est'} pas calculée.`}</p>
          </section>

          <section aria-labelledby="closings-title" className={`${panel} overflow-hidden`}>
            <div className="border-b border-slate-100 px-5 py-3 dark:border-slate-800">
              <h2 id="closings-title" className="text-sm font-semibold text-slate-950 dark:text-slate-100">Mois clôturés</h2>
              <div className="mt-0.5"><Note>Un relevé clôturé est figé : il ne change plus, quoi qu’il arrive ensuite. Il compte les collaborateurs facturables au moment de la clôture.</Note></div>
            </div>
            {data.closings.length === 0 ? <p className="px-5 py-5 text-sm text-slate-700 dark:text-slate-300">Aucun mois clôturé.</p> : (
              <ul className="divide-y divide-slate-100 text-sm dark:divide-slate-800">
                {data.closings.map((c) => <li key={c.id} className="flex items-center justify-between gap-3 px-5 py-2.5"><span className="font-semibold text-slate-950 dark:text-slate-100">{c.period}</span><span className="tabular-nums text-slate-700 dark:text-slate-300">{eur(c.netCents)} HT</span><button type="button" onClick={() => void download(c.period)} aria-label={`Télécharger le CSV de ${c.period}`} className={`inline-flex min-h-9 items-center gap-1.5 rounded-lg px-2.5 text-sm font-semibold text-violet-700 hover:bg-violet-50 dark:text-violet-300 dark:hover:bg-violet-500/10 ${focus}`}><Download size={13} aria-hidden />CSV</button></li>)}
              </ul>
            )}
          </section>

          <ul className="space-y-1 text-xs leading-5 text-slate-600 dark:text-slate-400">{data.limits.map((l) => <li key={l}>• {l}</li>)}</ul>
        </>
      )}
      {releasing && <ConfirmActionDialog tone="danger" title={`Sortir ${releasing.name} de la facturation de gros ?`} description="Ce client reprend les règles ordinaires : s’il n’a ni essai en cours ni abonnement propre, il perdra l’accès aux produits jusqu’à ce qu’il s’abonne." confirmLabel="Sortir ce client" onConfirm={() => release.mutate(releasing.organizationId)} onCancel={() => setReleasing(null)} pending={release.isPending} />}
    </div>
  );
}
