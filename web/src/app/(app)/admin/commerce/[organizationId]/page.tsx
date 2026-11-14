"use client";

import Link from 'next/link';
import { use, useState } from 'react';
import { ArrowLeft } from 'lucide-react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { apiFetch } from '../../../../../lib/api';
import { useAuth } from '../../../../../lib/auth-context';
import { useToast } from '../../../../../lib/toast-context';
import { FEATURES, MODULE_LABELS, PLAN_IDS, PLAN_MARKETING, PRODUCT_MODULES, type PlanId } from '../../../../../lib/commercial/catalog';

type Grant = { id: string; kind: string; key: string; value: unknown; source: string; reason: string; grantedBy: string; startsAt: string; expiresAt: string | null; revokedAt: string | null; active: boolean };
type Detail = {
  organization: { id: string; name: string; status: string; createdAt: string; billingMode: string; plan: string | null; subscriptionStatus: string | null; billing: string | null; paidEmployees: number | null; catalogVersion: string | null; cancelAtPeriodEnd: boolean; currentPeriodEnd: string | null; trialEndsAt: string | null; pastDueSince: string | null; seatLimit: number | null; stripeCustomerId: string | null; stripeSubscriptionId: string | null };
  resolved: { phase: string; hasAccess: boolean; effectivePlan: string | null; modules: string[]; features: string[]; sources: Record<string, string>; seatLimit: number | null; trialDaysLeft: number | null };
  seats: { billable: number; limit: number | null; available: number | null };
  aiUsage: { windows: Array<{ period: string; limit: number | null; used: number }> };
  grants: Grant[];
  history: Array<{ id: string; action: string; actorEmail: string; metadata: Record<string, unknown>; createdAt: string }>;
};
const card = 'rounded-2xl border border-slate-200 bg-white p-5 dark:border-slate-800 dark:bg-slate-900';
const input = 'h-10 rounded-lg border border-slate-200 bg-white px-3 text-sm outline-none focus:border-amber-400 focus:ring-4 focus:ring-amber-500/10 dark:border-slate-800 dark:bg-slate-900';
const btn = 'inline-flex min-h-10 items-center rounded-xl border border-slate-300 px-4 text-xs font-semibold text-slate-800 hover:border-amber-400 disabled:opacity-50 dark:border-slate-700 dark:text-slate-200';
const when = (iso: string) => new Date(iso).toLocaleString('fr-FR', { day: '2-digit', month: 'short', year: 'numeric', hour: '2-digit', minute: '2-digit' });
const ACTION_LABEL: Record<string, string> = { ENTITLEMENT_GRANTED: 'Exception accordée', ENTITLEMENT_REVOKED: 'Exception révoquée', TRIAL_EXTENDED: 'Essai prolongé', BILLING_MODE_CHANGED: 'Mode de facturation modifié', BILLING_RESYNCED: 'Limite recalculée', BILLING_STATUS_CHANGED: 'État d’abonnement modifié', BILLING_SUBSCRIPTION_CHANGED: 'Abonnement modifié par son propriétaire', BILLING_SYNC_WARNING: 'Alerte de cohérence Stripe', BILLING_REFUND_RECORDED: 'Remboursement enregistré' };

/** Platform console — one organisation's commercial situation: what it may use and why, its exceptions, its trial and contract, and the trace of every commercial change. */
export default function AdminCommerceDetailPage({ params }: { params: Promise<{ organizationId: string }> }) {
  const { organizationId } = use(params);
  const { user } = useAuth();
  const toast = useToast();
  const queryClient = useQueryClient();
  const enabled = Boolean(user?.isPlatformAdmin);
  const { data } = useQuery<Detail>({ queryKey: ['admin-commerce', 'detail', organizationId], queryFn: () => apiFetch(`/admin/commerce/organizations/${organizationId}`), enabled });
  const refresh = () => { void queryClient.invalidateQueries({ queryKey: ['admin-commerce'] }); };
  const fail = (e: unknown) => toast.error(e instanceof Error ? e.message : 'Action impossible');
  const post = (path: string, body: unknown, done: string) => apiFetch(`/admin/commerce/organizations/${organizationId}${path}`, { method: 'POST', body: JSON.stringify(body) }).then(() => { refresh(); toast.success(done); });

  const [grant, setGrant] = useState({ kind: 'MODULE', key: 'RISK', value: '', expiresAt: '', reason: '', source: 'ADMIN' });
  const [trial, setTrial] = useState({ days: '7', reason: '' });
  const [contract, setContract] = useState({ plan: 'entreprise', employees: '', endsAt: '', reason: '' });

  const addGrant = useMutation({
    mutationFn: () => {
      const value = grant.kind === 'MODULE' || grant.kind === 'FEATURE' ? true : grant.value.trim() === '' ? null : Number(grant.value);
      return post('/grants', { kind: grant.kind, key: grant.kind === 'QUOTA' && !grant.key.includes('.') ? `ai.requests.${grant.key}` : grant.key, value, expiresAt: grant.expiresAt ? new Date(grant.expiresAt).toISOString() : null, reason: grant.reason, source: grant.source }, 'Exception accordée.');
    },
    onError: fail,
  });
  const revoke = useMutation({ mutationFn: (grantId: string) => apiFetch(`/admin/commerce/organizations/${organizationId}/grants/${grantId}`, { method: 'DELETE' }).then(() => { refresh(); toast.success('Exception révoquée.'); }), onError: fail });
  const extend = useMutation({ mutationFn: () => post('/trial', { days: Number(trial.days), reason: trial.reason }, 'Essai prolongé.'), onError: fail });
  const setBilling = useMutation({ mutationFn: (mode: 'DIRECT' | 'CONTRACT') => post('/billing', { mode, plan: contract.plan, employees: contract.employees ? Number(contract.employees) : null, endsAt: contract.endsAt ? new Date(contract.endsAt).toISOString() : null, reason: contract.reason }, 'Mode de facturation mis à jour.'), onError: fail });
  const resync = useMutation({ mutationFn: () => post('/resync', {}, 'Limite recalculée.'), onError: fail });

  if (!enabled) return <div className="rounded-2xl border border-rose-200 bg-rose-50 p-8 text-sm text-rose-700">Réservé à l’équipe Humely.</div>;
  if (!data) return <p className="text-sm text-slate-500">Chargement…</p>;
  const o = data.organization;
  const keyOptions = grant.kind === 'MODULE' ? PRODUCT_MODULES.map((m) => [m, MODULE_LABELS[m]]) : grant.kind === 'FEATURE' ? Object.entries(FEATURES).map(([k, v]) => [k, v.label]) : grant.kind === 'LIMIT' ? [['seats', 'Collaborateurs']] : [['DAY', 'Requêtes IA par jour'], ['MONTH', 'Requêtes IA par mois']];
  const reasonOk = (r: string) => r.trim().length >= 3;

  return (
    <div className="space-y-6 pb-16">
      <Link href="/admin/commerce" className="inline-flex items-center gap-2 text-xs font-semibold text-slate-600 hover:text-slate-800 dark:text-slate-400"><ArrowLeft size={14} aria-hidden />Abonnements et droits</Link>
      <div>
        <h2 className="text-2xl font-semibold text-slate-900 dark:text-slate-100">{o.name}</h2>
        <p className="mt-1 text-sm text-slate-600 dark:text-slate-400">Phase : <strong>{data.resolved.phase}</strong> · accès {data.resolved.hasAccess ? 'ouvert' : 'fermé'} · offre effective : {data.resolved.effectivePlan ? PLAN_MARKETING[data.resolved.effectivePlan as PlanId]?.name : 'aucune (essai ou historique : tout est ouvert)'}</p>
      </div>

      <section className={`${card} grid gap-4 sm:grid-cols-3`} aria-label="Situation">
        <div><p className="text-xs text-slate-500">Collaborateurs</p><p className="text-xl font-bold">{data.seats.billable}<span className="text-sm font-medium text-slate-500"> / {data.seats.limit ?? 'illimité'}</span></p><p className="text-[11px] text-slate-500">Limite en base : {o.seatLimit ?? 'aucune'} · payé : {o.paidEmployees ?? '—'}</p></div>
        <div><p className="text-xs text-slate-500">Essai</p><p className="text-xl font-bold">{data.resolved.trialDaysLeft !== null ? `${data.resolved.trialDaysLeft} j` : '—'}</p><p className="text-[11px] text-slate-500">{o.trialEndsAt ? `fin le ${when(o.trialEndsAt)}` : 'pas de date (historique)'}</p></div>
        <div><p className="text-xs text-slate-500">Abonnement</p><p className="text-xl font-bold">{o.subscriptionStatus ?? '—'}</p><p className="text-[11px] text-slate-500">{o.billingMode} · {o.billing ?? '—'} · grille {o.catalogVersion ?? '—'}{o.cancelAtPeriodEnd ? ' · résiliation programmée' : ''}</p></div>
        <div className="sm:col-span-3 text-[11px] text-slate-500">Stripe : client {o.stripeCustomerId ?? '—'} · abonnement {o.stripeSubscriptionId ?? '—'} · IA aujourd’hui {data.aiUsage.windows.find((w) => w.period === 'DAY')?.used ?? 0}{' '}
          <button type="button" onClick={() => resync.mutate()} disabled={resync.isPending} className="ml-2 font-semibold text-amber-700 underline">Recalculer la limite</button></div>
      </section>

      <section className={card} aria-labelledby="grants-title">
        <h3 id="grants-title" className="text-sm font-bold text-slate-900 dark:text-slate-100">Exceptions (bêta, contrat, geste commercial)</h3>
        <p className="mt-1 text-[11px] text-slate-600 dark:text-slate-400">Une exception ouvre un module ou une fonction, relève une limite de collaborateurs ou un quota ; elle n’en ferme jamais. Chacune a une raison, un auteur et, de préférence, une date de fin.</p>
        <ul className="mt-3 divide-y divide-slate-100 text-sm dark:divide-slate-800">
          {data.grants.length === 0 && <li className="py-2 text-slate-500">Aucune exception.</li>}
          {data.grants.map((g) => (
            <li key={g.id} className="flex flex-wrap items-start justify-between gap-3 py-2.5">
              <div className="min-w-0"><p className="font-medium text-slate-900 dark:text-slate-100">{g.kind} · {g.key} {g.value === true ? '' : `= ${g.value === null ? 'illimité' : String(g.value)}`} <span className={`ml-1 rounded-full px-2 py-0.5 text-[10px] font-semibold ${g.active ? 'bg-emerald-50 text-emerald-700' : 'bg-slate-100 text-slate-500'}`}>{g.revokedAt ? 'révoquée' : g.active ? 'active' : 'terminée'}</span></p><p className="text-xs text-slate-600 dark:text-slate-400">{g.reason} — {g.grantedBy}, {when(g.startsAt)}{g.expiresAt ? ` → ${when(g.expiresAt)}` : ' (sans fin)'}</p></div>
              {g.active && <button type="button" onClick={() => revoke.mutate(g.id)} className="text-xs font-semibold text-rose-700 hover:underline">Révoquer</button>}
            </li>
          ))}
        </ul>
        <div className="mt-4 grid gap-3 sm:grid-cols-6">
          <select aria-label="Type" value={grant.kind} onChange={(e) => setGrant({ ...grant, kind: e.target.value, key: e.target.value === 'MODULE' ? 'RISK' : e.target.value === 'FEATURE' ? 'league' : e.target.value === 'LIMIT' ? 'seats' : 'DAY' })} className={input}><option value="MODULE">Module</option><option value="FEATURE">Fonction</option><option value="LIMIT">Limite</option><option value="QUOTA">Quota IA</option></select>
          <select aria-label="Cible" value={grant.key} onChange={(e) => setGrant({ ...grant, key: e.target.value })} className={`${input} sm:col-span-2`}>{keyOptions.map(([k, l]) => <option key={k} value={k}>{l}</option>)}</select>
          {(grant.kind === 'LIMIT' || grant.kind === 'QUOTA') && <input aria-label="Valeur (vide = illimité)" placeholder="Valeur (vide = illimité)" value={grant.value} onChange={(e) => setGrant({ ...grant, value: e.target.value })} className={input} />}
          <input aria-label="Date de fin" type="date" value={grant.expiresAt} onChange={(e) => setGrant({ ...grant, expiresAt: e.target.value })} className={input} />
          <select aria-label="Origine" value={grant.source} onChange={(e) => setGrant({ ...grant, source: e.target.value })} className={input}><option value="ADMIN">Geste commercial</option><option value="BETA">Bêta</option><option value="CONTRACT">Contrat</option><option value="PARTNER">Partenaire</option></select>
          <input aria-label="Raison" placeholder="Raison (obligatoire)" value={grant.reason} onChange={(e) => setGrant({ ...grant, reason: e.target.value })} className={`${input} sm:col-span-5`} />
          <button type="button" disabled={!reasonOk(grant.reason) || addGrant.isPending} onClick={() => addGrant.mutate()} className={btn}>Accorder</button>
        </div>
      </section>

      <section className={card} aria-labelledby="trial-title">
        <h3 id="trial-title" className="text-sm font-bold text-slate-900 dark:text-slate-100">Prolonger l’essai</h3>
        <div className="mt-3 flex flex-wrap items-end gap-3">
          <label className="text-xs font-semibold text-slate-700 dark:text-slate-300">Jours (1 à 90)<input type="number" min={1} max={90} value={trial.days} onChange={(e) => setTrial({ ...trial, days: e.target.value })} className={`${input} mt-1 block w-24`} /></label>
          <label className="min-w-64 flex-1 text-xs font-semibold text-slate-700 dark:text-slate-300">Raison<input value={trial.reason} onChange={(e) => setTrial({ ...trial, reason: e.target.value })} className={`${input} mt-1 block w-full`} placeholder="Ex. délai de configuration SMTP" /></label>
          <button type="button" disabled={!reasonOk(trial.reason) || extend.isPending} onClick={() => extend.mutate()} className={btn}>Prolonger</button>
        </div>
      </section>

      <section className={card} aria-labelledby="contract-title">
        <h3 id="contract-title" className="text-sm font-bold text-slate-900 dark:text-slate-100">Contrat Entreprise ou retour à la facturation directe</h3>
        <p className="mt-1 text-[11px] text-slate-600 dark:text-slate-400">Refusé tant qu’un abonnement Stripe est en cours (pas de double facturation) ou que l’organisation est facturée par un revendeur.</p>
        <div className="mt-3 grid gap-3 sm:grid-cols-4">
          <select aria-label="Offre du contrat" value={contract.plan} onChange={(e) => setContract({ ...contract, plan: e.target.value })} className={input}>{PLAN_IDS.map((p) => <option key={p} value={p}>{PLAN_MARKETING[p].name}</option>)}</select>
          <input aria-label="Collaborateurs du contrat" type="number" min={1} placeholder="Collaborateurs (vide = illimité)" value={contract.employees} onChange={(e) => setContract({ ...contract, employees: e.target.value })} className={input} />
          <input aria-label="Fin du contrat" type="date" value={contract.endsAt} onChange={(e) => setContract({ ...contract, endsAt: e.target.value })} className={input} />
          <input aria-label="Raison du changement" placeholder="Raison (obligatoire)" value={contract.reason} onChange={(e) => setContract({ ...contract, reason: e.target.value })} className={input} />
        </div>
        <div className="mt-3 flex flex-wrap gap-2">
          <button type="button" disabled={!reasonOk(contract.reason) || setBilling.isPending} onClick={() => setBilling.mutate('CONTRACT')} className={btn}>Placer sous contrat</button>
          <button type="button" disabled={!reasonOk(contract.reason) || setBilling.isPending || o.billingMode === 'DIRECT'} onClick={() => setBilling.mutate('DIRECT')} className={btn}>Revenir à la facturation directe</button>
        </div>
      </section>

      <section className={card} aria-labelledby="history-title">
        <h3 id="history-title" className="text-sm font-bold text-slate-900 dark:text-slate-100">Historique commercial</h3>
        <ul className="mt-3 divide-y divide-slate-100 text-sm dark:divide-slate-800">
          {data.history.length === 0 && <li className="py-2 text-slate-500">Rien pour l’instant.</li>}
          {data.history.map((h) => <li key={h.id} className="py-2"><span className="font-medium text-slate-900 dark:text-slate-100">{ACTION_LABEL[h.action] ?? h.action}</span> <span className="text-xs text-slate-500">· {h.actorEmail} · {when(h.createdAt)}</span></li>)}
        </ul>
      </section>
    </div>
  );
}
