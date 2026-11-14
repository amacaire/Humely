"use client";

import Link from 'next/link';
import { useState } from 'react';
import { ArrowLeft, ChevronRight, Search } from 'lucide-react';
import { useQuery } from '@tanstack/react-query';
import { apiFetch } from '../../../../lib/api';
import { useAuth } from '../../../../lib/auth-context';
import { PLAN_MARKETING, type PlanId } from '../../../../lib/commercial/catalog';

type Row = { id: string; name: string; createdAt: string; status: string; billingMode: string; plan: PlanId | null; subscriptionStatus: string | null; billing: string | null; paidEmployees: number | null; billable: number; seatLimit: number | null; trialEndsAt: string | null; partnerPlan: string | null; grants: number; phase: string; hasAccess: boolean };
type List = { page: number; hasMore: boolean; items: Row[] };
type Summary = { organizations: number; phases: Record<string, number>; byPlan: Record<string, { organizations: number; employees: number; mrrCents: number }>; estimatedMrrCents: number; partnerBilledOrganizations: number; contractOrganizations: number };

const PHASE_LABEL: Record<string, string> = { LEGACY: 'Historique (sans essai)', TRIAL: 'Essai', SUBSCRIBED: 'Abonné', GRACE: 'Grâce paiement', READ_ONLY: 'Consultation seule', PARTNER_MANAGED: 'Facturé par un revendeur', CONTRACT: 'Contrat', EXPIRED: 'Accès terminé' };
const PHASE_TONE: Record<string, string> = { TRIAL: 'bg-indigo-50 text-indigo-700', SUBSCRIBED: 'bg-emerald-50 text-emerald-700', GRACE: 'bg-amber-50 text-amber-800', PARTNER_MANAGED: 'bg-violet-50 text-violet-700', CONTRACT: 'bg-violet-50 text-violet-700', EXPIRED: 'bg-rose-50 text-rose-700', LEGACY: 'bg-slate-100 text-slate-600' };
const eur = (cents: number) => `${(cents / 100).toLocaleString('fr-FR', { maximumFractionDigits: 0 })} €`;
const card = 'rounded-2xl border border-slate-200 bg-white p-5 dark:border-slate-800 dark:bg-slate-900';
const input = 'h-10 rounded-lg border border-slate-200 bg-white px-3 text-sm outline-none focus:border-amber-400 focus:ring-4 focus:ring-amber-500/10 dark:border-slate-800 dark:bg-slate-900';

/** Platform console — the commercial overview: every organisation with its phase, plan, headcount against its cap and exceptions. Humely staff only. */
export default function AdminCommercePage() {
  const { user } = useAuth();
  const enabled = Boolean(user?.isPlatformAdmin);
  const [search, setSearch] = useState('');
  const [mode, setMode] = useState('');
  const [page, setPage] = useState(1);
  const { data: summary } = useQuery<Summary>({ queryKey: ['admin-commerce', 'summary'], queryFn: () => apiFetch('/admin/commerce/summary'), enabled });
  const { data, isLoading } = useQuery<List>({ queryKey: ['admin-commerce', 'list', search, mode, page], queryFn: () => apiFetch(`/admin/commerce/organizations?search=${encodeURIComponent(search)}&billingMode=${mode}&page=${page}`), enabled });

  if (!enabled) return <div className="rounded-2xl border border-rose-200 bg-rose-50 p-8 text-sm text-rose-700">Réservé à l’équipe Humely.</div>;
  return (
    <div className="space-y-6 pb-16">
      <Link href="/admin" className="inline-flex items-center gap-2 text-xs font-semibold text-slate-600 hover:text-slate-800 dark:text-slate-400"><ArrowLeft size={14} aria-hidden />Administration</Link>
      <div>
        <h2 className="text-2xl font-semibold text-slate-900 dark:text-slate-100">Abonnements et droits</h2>
        <p className="mt-1 text-sm text-slate-600 dark:text-slate-400">Où en est chaque organisation : essai, abonnement, contrat ou facturation par un revendeur ; son effectif face à sa limite ; ses exceptions. Chaque modification est tracée.</p>
      </div>

      {summary && (
        <section aria-label="Synthèse" className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
          <div className={card}><p className="text-xs text-slate-500">Organisations</p><p className="mt-1 text-2xl font-bold text-slate-900 dark:text-slate-100">{summary.organizations}</p></div>
          <div className={card}><p className="text-xs text-slate-500">Abonnés directs</p><p className="mt-1 text-2xl font-bold text-slate-900 dark:text-slate-100">{summary.phases.SUBSCRIBED ?? 0}</p></div>
          <div className={card}><p className="text-xs text-slate-500">En essai</p><p className="mt-1 text-2xl font-bold text-slate-900 dark:text-slate-100">{summary.phases.TRIAL ?? 0}</p></div>
          <div className={card}><p className="text-xs text-slate-500">Revenu récurrent mensuel estimé</p><p className="mt-1 text-2xl font-bold text-slate-900 dark:text-slate-100">{eur(summary.estimatedMrrCents)}</p><p className="mt-0.5 text-[11px] text-slate-500">Estimation d’après le catalogue, abonnements directs seulement. Pas un chiffre comptable.</p></div>
        </section>
      )}

      <div className="flex flex-wrap items-center gap-3">
        <div className="relative"><Search size={14} aria-hidden className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-slate-400" /><input aria-label="Rechercher une organisation" value={search} onChange={(e) => { setSearch(e.target.value); setPage(1); }} placeholder="Rechercher par nom" className={`${input} w-64 pl-9`} /></div>
        <select aria-label="Mode de facturation" value={mode} onChange={(e) => { setMode(e.target.value); setPage(1); }} className={input}>
          <option value="">Tous les modes</option><option value="DIRECT">Direct</option><option value="PARTNER">Revendeur</option><option value="CONTRACT">Contrat</option>
        </select>
      </div>

      <div className="overflow-x-auto rounded-2xl border border-slate-200 bg-white dark:border-slate-800 dark:bg-slate-900">
        <table className="w-full min-w-[760px] text-left text-sm">
          <thead className="bg-slate-50 text-[11px] font-bold uppercase tracking-wider text-slate-500 dark:bg-slate-800"><tr><th className="px-4 py-3">Organisation</th><th className="px-4 py-3">Phase</th><th className="px-4 py-3">Offre</th><th className="px-4 py-3">Collaborateurs</th><th className="px-4 py-3">Exceptions</th><th className="px-4 py-3"><span className="sr-only">Ouvrir</span></th></tr></thead>
          <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
            {isLoading && <tr><td colSpan={6} className="px-4 py-6 text-slate-500">Chargement…</td></tr>}
            {data?.items.map((o) => (
              <tr key={o.id} className="hover:bg-slate-50/60 dark:hover:bg-slate-800/40">
                <td className="px-4 py-3 font-medium text-slate-900 dark:text-slate-100">{o.name}{o.status !== 'ACTIVE' && <span className="ml-2 text-[11px] font-normal text-slate-500">({o.status.toLowerCase()})</span>}</td>
                <td className="px-4 py-3"><span className={`rounded-full px-2.5 py-1 text-[11px] font-semibold ${PHASE_TONE[o.phase] ?? 'bg-slate-100 text-slate-600'}`}>{PHASE_LABEL[o.phase] ?? o.phase}</span></td>
                <td className="px-4 py-3 text-slate-700 dark:text-slate-300">{(o.plan ?? o.partnerPlan) ? PLAN_MARKETING[(o.plan ?? o.partnerPlan) as PlanId]?.name ?? (o.plan ?? o.partnerPlan) : '—'}{o.billing ? <span className="text-xs text-slate-500"> · {o.billing === 'annual' ? 'annuel' : 'mensuel'}</span> : null}</td>
                <td className="px-4 py-3 text-slate-700 dark:text-slate-300">{o.billable}{o.seatLimit !== null ? <span className={o.billable > o.seatLimit ? 'font-semibold text-rose-700' : 'text-slate-500'}> / {o.seatLimit}</span> : <span className="text-slate-400"> / illimité</span>}</td>
                <td className="px-4 py-3 text-slate-700 dark:text-slate-300">{o.grants > 0 ? o.grants : '—'}</td>
                <td className="px-4 py-3 text-right"><Link href={`/admin/commerce/${o.id}`} aria-label={`Ouvrir ${o.name}`} className="inline-flex items-center text-amber-700 hover:underline"><ChevronRight size={16} aria-hidden /></Link></td>
              </tr>
            ))}
            {data && data.items.length === 0 && <tr><td colSpan={6} className="px-4 py-6 text-slate-500">Aucune organisation.</td></tr>}
          </tbody>
        </table>
      </div>
      <div className="flex items-center justify-between text-xs text-slate-600 dark:text-slate-400">
        <span>Page {page}</span>
        <div className="flex gap-2"><button type="button" disabled={page <= 1} onClick={() => setPage((p) => p - 1)} className="min-h-9 rounded-lg border border-slate-200 px-3 font-semibold disabled:opacity-40 dark:border-slate-700">Précédent</button><button type="button" disabled={!data?.hasMore} onClick={() => setPage((p) => p + 1)} className="min-h-9 rounded-lg border border-slate-200 px-3 font-semibold disabled:opacity-40 dark:border-slate-700">Suivant</button></div>
      </div>
    </div>
  );
}
