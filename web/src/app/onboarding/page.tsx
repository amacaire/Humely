"use client";

import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { CheckCircle2, Circle, ShieldCheck } from 'lucide-react';
import { useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { apiFetch } from '../../lib/api';
import { useRequireAuth } from '../../lib/auth-context';

type OnboardingStatus = {
  steps: { organization: boolean; employees: boolean; emailDomain: boolean; firstCampaign: boolean };
  completed: boolean;
};

type Organization = { name: string; industry: string | null; companySize: string | null };

const SIZES = ['1-10', '11-50', '51-200', '201-500', '500+'];

export default function OnboardingPage() {
  const ready = useRequireAuth();
  const router = useRouter();
  const queryClient = useQueryClient();
  // Overrides take precedence once the user edits a field; before that, the query result drives
  // the displayed value directly — no effect needed to "catch up" once the org data loads.
  const [industryOverride, setIndustryOverride] = useState<string | null>(null);
  const [companySizeOverride, setCompanySizeOverride] = useState<string | null>(null);

  const { data: status } = useQuery<OnboardingStatus>({ queryKey: ['onboarding'], queryFn: () => apiFetch('/onboarding'), enabled: ready });
  const { data: organization } = useQuery<Organization>({ queryKey: ['organization', 'me'], queryFn: () => apiFetch('/organizations/me'), enabled: ready });

  const industry = industryOverride ?? organization?.industry ?? '';
  const companySize = companySizeOverride ?? organization?.companySize ?? '';

  const saveOrg = useMutation({
    mutationFn: () => apiFetch('/onboarding/organization', { method: 'PATCH', body: JSON.stringify({ industry, companySize }) }),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['onboarding'] });
      queryClient.invalidateQueries({ queryKey: ['organization', 'me'] });
    },
  });

  const complete = useMutation({
    mutationFn: () => apiFetch('/onboarding/complete', { method: 'POST' }),
    onSuccess: () => router.push('/dashboard'),
  });

  if (!ready) return null;

  const steps = status?.steps;

  return (
    <main className="min-h-screen bg-[#f7f8fc] px-4 py-12">
      <div className="mx-auto max-w-2xl space-y-6">
        <div className="flex items-center gap-2 text-violet-600"><ShieldCheck size={20} /><span className="text-xs font-bold uppercase tracking-wide">Configuration de votre espace</span></div>
        <h1 className="text-3xl font-bold tracking-tight text-slate-950">Bienvenue sur Humely</h1>
        <p className="text-sm text-slate-500">Quelques étapes pour lancer votre première campagne de sensibilisation.</p>

        <div className="space-y-3 rounded-2xl border border-slate-200 bg-white p-6">
          <StepRow done={Boolean(steps?.organization)} label="Renseigner votre organisation" />
          <StepRow done={Boolean(steps?.employees)} label="Ajouter des employés" />
          <StepRow done={Boolean(steps?.emailDomain)} label="Vérifier un domaine d'envoi (optionnel)" />
          <StepRow done={Boolean(steps?.firstCampaign)} label="Lancer votre première campagne" />
        </div>

        <div className="rounded-2xl border border-slate-200 bg-white p-6">
          <h2 className="text-sm font-bold text-slate-900">Votre organisation</h2>
          <div className="mt-4 grid gap-3 sm:grid-cols-2">
            <input value={industry} onChange={(e) => setIndustryOverride(e.target.value)} placeholder="Secteur d'activité" className="h-11 rounded-lg border border-slate-200 px-3 text-sm" />
            <select value={companySize} onChange={(e) => setCompanySizeOverride(e.target.value)} className="h-11 rounded-lg border border-slate-200 px-3 text-sm">
              <option value="">Taille de l&apos;entreprise</option>
              {SIZES.map((size) => <option key={size} value={size}>{size} employés</option>)}
            </select>
          </div>
          <button onClick={() => saveOrg.mutate()} disabled={saveOrg.isPending} className="mt-4 rounded-xl bg-slate-950 px-4 py-2.5 text-sm font-semibold text-white">Enregistrer</button>
        </div>

        <div className="flex flex-wrap gap-3">
          <Link href="/employees/import" className="flex-1 rounded-xl border border-slate-200 bg-white px-4 py-3 text-center text-sm font-semibold text-slate-700 hover:bg-slate-50">Ajouter des employés</Link>
          <Link href="/campaigns/new" className="flex-1 rounded-xl border border-slate-200 bg-white px-4 py-3 text-center text-sm font-semibold text-slate-700 hover:bg-slate-50">Créer une campagne</Link>
        </div>

        <div className="flex justify-end">
          <button onClick={() => complete.mutate()} disabled={complete.isPending} className="rounded-xl bg-violet-600 px-5 py-2.5 text-sm font-semibold text-white">Passer au tableau de bord</button>
        </div>
      </div>
    </main>
  );
}

function StepRow({ done, label }: { done: boolean; label: string }) {
  return (
    <div className="flex items-center gap-3">
      {done ? <CheckCircle2 size={18} className="text-emerald-600" /> : <Circle size={18} className="text-slate-300" />}
      <span className={`text-sm ${done ? 'text-slate-500 line-through' : 'text-slate-800'}`}>{label}</span>
    </div>
  );
}
