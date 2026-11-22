"use client";

import Link from 'next/link';
import { ArrowLeft, Lock, Unlock } from 'lucide-react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { apiFetch } from '../../../../lib/api';
import { useAuth } from '../../../../lib/auth-context';
import { useToast } from '../../../../lib/toast-context';

type Module = 'SIMULATOR' | 'TRAINING' | 'RISK' | 'SENTINEL';
type RequestedPlan = { plan: 'essentiel' | 'pro' | 'entreprise' | 'academie'; employees: number | null; billing: 'monthly' | 'annual' | null; requestedAt: string } | null;
type OrganizationRow = { id: string; name: string; locked: Module[]; requestedPlan: RequestedPlan };

const PLAN_LABEL: Record<'essentiel' | 'pro' | 'entreprise' | 'academie', string> = { essentiel: 'Essentiel', pro: 'Pro', entreprise: 'Entreprise', academie: 'Académie seule' };
const BILLING_LABEL: Record<'monthly' | 'annual', string> = { monthly: 'mensuel', annual: 'annuel' };

/** What this organization's owner configured on /tarification before signing up — kept even though a
 * real Stripe checkout flow exists (api/src/billing/*) separately, because this intent is captured at
 * signup time, before any card is ever entered. Humely staff read this to set up the real commercial
 * terms, or just to see what was asked for before a subscription exists. Note that 'academie' is also
 * the one plan that technically self-enforces which modules it grants (api/src/modules/plan-modules.ts)
 * once a real subscription exists — the manual locks below are a separate, additional override. */
function RequestedPlanCell({ requestedPlan }: { requestedPlan: RequestedPlan }) {
  if (!requestedPlan) return <span className="text-slate-300 dark:text-slate-700">—</span>;
  const parts = [PLAN_LABEL[requestedPlan.plan], requestedPlan.employees ? `${requestedPlan.employees} collab.` : null, requestedPlan.billing ? BILLING_LABEL[requestedPlan.billing] : null].filter(Boolean);
  return <span className="text-xs font-medium text-slate-700 dark:text-slate-300">{parts.join(' · ')}</span>;
}

const MODULES: Array<{ value: Module; label: string; hint: string }> = [
  { value: 'SIMULATOR', label: 'Simulateur', hint: 'Campagnes de phishing, scénarios, programmes de simulation' },
  { value: 'TRAINING', label: 'Académie', hint: 'Bibliothèque de formations, assignations, programmes de formation' },
  { value: 'RISK', label: 'Risque humain', hint: 'Tableau de bord du risque, exposition, recommandations' },
  { value: 'SENTINEL', label: 'Sentinel', hint: 'Posture de sécurité des identités : Microsoft 365, Active Directory' },
];

export default function AdminOrganisationsPage() {
  const { user } = useAuth();
  const toast = useToast();
  const queryClient = useQueryClient();

  const { data: organizations = [], isLoading } = useQuery<OrganizationRow[]>({
    queryKey: ['admin-organizations'],
    queryFn: () => apiFetch('/admin/organizations'),
    enabled: Boolean(user?.isPlatformAdmin),
  });

  const setLock = useMutation({
    mutationFn: ({ organizationId, module, locked }: { organizationId: string; module: Module; locked: boolean }) =>
      apiFetch(`/admin/organizations/${organizationId}/modules`, { method: 'PUT', body: JSON.stringify({ module, locked }) }),
    onSuccess: (_, variables) => {
      queryClient.invalidateQueries({ queryKey: ['admin-organizations'] });
      toast.success(variables.locked ? 'Module verrouillé pour cette organisation.' : 'Module activé pour cette organisation.');
    },
    onError: (cause) => toast.error(cause instanceof Error ? cause.message : 'Modification impossible'),
  });

  if (!user?.isPlatformAdmin) {
    return <div className="rounded-2xl border border-rose-200 bg-rose-50 p-8 text-sm text-rose-700">Réservé à l’équipe Humely.</div>;
  }

  return (
    <div className="space-y-6 pb-16">
      <Link href="/admin" className="inline-flex items-center gap-2 text-xs font-semibold text-slate-500 dark:text-slate-400 hover:text-slate-800 dark:hover:text-slate-200"><ArrowLeft size={14} />Administration</Link>
      <div>
        <h2 className="text-2xl font-bold tracking-tight text-slate-950 dark:text-slate-100">Modules par organisation</h2>
        <p className="mt-2 max-w-2xl text-sm text-slate-500 dark:text-slate-400">Chaque client achète un ou plusieurs modules. Un module verrouillé reste visible dans le menu du client, avec un cadenas, mais ses pages et son API sont fermées.</p>
      </div>

      {isLoading && <p className="text-sm text-slate-400 dark:text-slate-500">Chargement…</p>}

      <div className="overflow-x-auto rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900">
        <table className="w-full text-left text-sm">
          <thead className="border-b border-slate-100 dark:border-slate-800 text-[11px] font-bold uppercase tracking-wider text-slate-400 dark:text-slate-500">
            <tr>
              <th className="px-5 py-3">Organisation</th>
              <th className="px-4 py-3">Formule demandée à l’inscription</th>
              {MODULES.map((m) => <th key={m.value} className="px-4 py-3 text-center" title={m.hint}>{m.label}</th>)}
            </tr>
          </thead>
          <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
            {organizations.map((org) => (
              <tr key={org.id}>
                <td className="px-5 py-3 font-medium text-slate-900 dark:text-slate-100">{org.name}</td>
                <td className="px-4 py-3"><RequestedPlanCell requestedPlan={org.requestedPlan} /></td>
                {MODULES.map((m) => {
                  const locked = org.locked.includes(m.value);
                  return (
                    <td key={m.value} className="px-4 py-3 text-center">
                      <button
                        type="button"
                        onClick={() => setLock.mutate({ organizationId: org.id, module: m.value, locked: !locked })}
                        disabled={setLock.isPending}
                        aria-pressed={!locked}
                        className={`inline-flex items-center gap-1.5 rounded-full px-3 py-1 text-xs font-semibold ${locked ? 'bg-rose-50 text-rose-700 hover:bg-rose-100' : 'bg-emerald-50 text-emerald-700 hover:bg-emerald-100'} disabled:opacity-50`}
                      >
                        {locked ? <Lock size={12} /> : <Unlock size={12} />}
                        {locked ? 'Verrouillé' : 'Actif'}
                      </button>
                    </td>
                  );
                })}
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  );
}
