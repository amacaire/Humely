"use client";

import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { ArrowLeft, ShieldAlert } from 'lucide-react';
import { useState } from 'react';
import { useMutation, useQuery } from '@tanstack/react-query';
import { apiFetch } from '../../../../lib/api';

type Scenario = { id: string; name: string; category: string; difficulty: string };
type Employee = { id: string; email: string; firstName: string; lastName: string };
type Group = { id: string; name: string; memberCount: number };
type Training = { id: string; title: string; isSystem: boolean };
type EmailTemplate = { id: string; name: string; category: string };
type PageTemplate = { id: string; name: string; category: string };

const OBJECTIVES = [
  { value: 'REDUCE_CLICKS', label: 'Réduire les clics' },
  { value: 'IMPROVE_REPORTING', label: 'Améliorer le signalement' },
  { value: 'TEST_TEAM', label: 'Tester une équipe' },
  { value: 'RAISE_AWARENESS', label: 'Sensibiliser aux emails frauduleux' },
];

export default function NewCampaignPage() {
  const router = useRouter();
  const [name, setName] = useState('');
  const [objective, setObjective] = useState('REDUCE_CLICKS');
  const [scenarioId, setScenarioId] = useState('');
  const [emailTemplateId, setEmailTemplateId] = useState('');
  const [landingPageTemplateId, setLandingPageTemplateId] = useState('');
  const [trainingId, setTrainingId] = useState('');
  const [groupIds, setGroupIds] = useState<string[]>([]);
  const [employeeIds, setEmployeeIds] = useState<string[]>([]);
  const [scheduledAt, setScheduledAt] = useState('');
  const [error, setError] = useState('');

  const { data: scenarios = [] } = useQuery<Scenario[]>({ queryKey: ['scenarios'], queryFn: () => apiFetch<Scenario[]>('/scenarios') });
  const employeesQuery = useQuery<{ data: Employee[] }>({ queryKey: ['employees-list'], queryFn: () => apiFetch('/employees') });
  const groupsQuery = useQuery<Group[]>({ queryKey: ['groups'], queryFn: () => apiFetch('/groups') });
  const trainingQuery = useQuery<Training[]>({ queryKey: ['training'], queryFn: () => apiFetch('/training') });
  const emailTemplatesQuery = useQuery<EmailTemplate[]>({ queryKey: ['email-templates'], queryFn: () => apiFetch('/email-templates') });
  const pageTemplatesQuery = useQuery<PageTemplate[]>({ queryKey: ['page-templates'], queryFn: () => apiFetch('/page-templates') });

  const employeeList = employeesQuery.data?.data ?? [];
  const groups = groupsQuery.data ?? [];
  const trainings = trainingQuery.data ?? [];
  const emailTemplates = emailTemplatesQuery.data ?? [];
  const pageTemplates = pageTemplatesQuery.data ?? [];

  const groupMemberTotal = groups.filter((g) => groupIds.includes(g.id)).reduce((sum, g) => sum + g.memberCount, 0);
  const recipientEstimate = groupMemberTotal + employeeIds.length;

  const createMutation = useMutation({
    mutationFn: () =>
      apiFetch<{ id: string }>('/campaigns', {
        method: 'POST',
        body: JSON.stringify({
          name,
          objective,
          scenarioId,
          trainingId: trainingId || undefined,
          emailTemplateId: emailTemplateId || undefined,
          landingPageTemplateId: landingPageTemplateId || undefined,
          employeeIds,
          groupIds,
          scheduledAt: scheduledAt ? new Date(scheduledAt).toISOString() : undefined,
        }),
      }),
    onSuccess: (created) => router.push(`/campaigns/${created.id}`),
    onError: (cause) => setError(cause instanceof Error ? cause.message : 'Création impossible'),
  });

  function toggleGroup(id: string) {
    setGroupIds((current) => (current.includes(id) ? current.filter((g) => g !== id) : [...current, id]));
  }
  function toggleEmployee(id: string) {
    setEmployeeIds((current) => (current.includes(id) ? current.filter((e) => e !== id) : [...current, id]));
  }

  const canSubmit = name.trim().length > 0 && scenarioId && recipientEstimate > 0;

  return (
    <div className="mx-auto max-w-4xl space-y-7">
      <Link href="/campaigns" className="inline-flex items-center gap-2 text-xs font-semibold text-slate-500 hover:text-slate-800"><ArrowLeft size={14} />Retour aux campagnes</Link>
      <div>
        <h2 className="text-3xl font-bold tracking-tight text-slate-950">Nouvelle campagne</h2>
        <p className="mt-2 text-sm text-slate-500">Configurez votre simulation de sensibilisation en quelques étapes.</p>
      </div>

      <div className="space-y-6 rounded-2xl border border-slate-200/80 bg-white p-6 shadow-[0_2px_10px_rgba(15,23,42,0.025)]">
        <section>
          <h3 className="text-sm font-bold text-slate-900">1. Objectif</h3>
          <input value={name} onChange={(e) => setName(e.target.value)} placeholder="Nom de la campagne" className="mt-3 h-11 w-full rounded-lg border border-slate-200 px-3.5 text-sm outline-none focus:border-violet-400" />
          <div className="mt-3 grid gap-2 sm:grid-cols-2">
            {OBJECTIVES.map((o) => (
              <button key={o.value} onClick={() => setObjective(o.value)} className={`rounded-lg border px-3 py-2.5 text-left text-xs font-semibold ${objective === o.value ? 'border-violet-400 bg-violet-50 text-violet-700' : 'border-slate-200 text-slate-600'}`}>{o.label}</button>
            ))}
          </div>
        </section>

        <section className="border-t border-slate-100 pt-6">
          <h3 className="text-sm font-bold text-slate-900">2. Audience</h3>
          <p className="mt-1 text-xs text-slate-400">{recipientEstimate} destinataire(s) sélectionné(s)</p>
          {groups.length > 0 && (
            <div className="mt-3">
              <p className="mb-2 text-xs font-semibold text-slate-500">Groupes</p>
              <div className="flex flex-wrap gap-2">
                {groups.map((group) => (
                  <button key={group.id} onClick={() => toggleGroup(group.id)} className={`rounded-full border px-3 py-1.5 text-xs font-medium ${groupIds.includes(group.id) ? 'border-violet-400 bg-violet-50 text-violet-700' : 'border-slate-200 text-slate-600'}`}>{group.name} ({group.memberCount})</button>
                ))}
              </div>
            </div>
          )}
          <div className="mt-4">
            <p className="mb-2 text-xs font-semibold text-slate-500">Employés individuels</p>
            <div className="max-h-48 space-y-1 overflow-y-auto rounded-lg border border-slate-100 p-2">
              {employeeList.map((employee) => (
                <label key={employee.id} className="flex items-center gap-2 rounded-lg px-2 py-1.5 text-xs hover:bg-slate-50">
                  <input type="checkbox" checked={employeeIds.includes(employee.id)} onChange={() => toggleEmployee(employee.id)} />
                  {employee.firstName} {employee.lastName} <span className="text-slate-400">({employee.email})</span>
                </label>
              ))}
              {employeeList.length === 0 && <p className="px-2 py-3 text-xs text-slate-400">Aucun employé. Ajoutez-en depuis la page Employés.</p>}
            </div>
          </div>
        </section>

        <section className="border-t border-slate-100 pt-6">
          <h3 className="text-sm font-bold text-slate-900">3. Scénario</h3>
          <div className="mt-3 grid gap-2 sm:grid-cols-2">
            {scenarios.map((scenario) => (
              <button key={scenario.id} onClick={() => setScenarioId(scenario.id)} className={`rounded-lg border p-3 text-left text-xs ${scenarioId === scenario.id ? 'border-violet-400 bg-violet-50' : 'border-slate-200'}`}>
                <span className="block font-semibold text-slate-800">{scenario.name}</span>
                <span className="mt-1 block text-[10px] uppercase tracking-wide text-slate-400">{scenario.category} · {scenario.difficulty}</span>
              </button>
            ))}
            {scenarios.length === 0 && <p className="text-xs text-slate-400">Chargement des scénarios…</p>}
          </div>
        </section>

        <section className="border-t border-slate-100 pt-6">
          <h3 className="text-sm font-bold text-slate-900">4. Modèle d’e-mail personnalisé (optionnel)</h3>
          <select value={emailTemplateId} onChange={(e) => setEmailTemplateId(e.target.value)} className="mt-3 h-11 w-full rounded-lg border border-slate-200 px-3.5 text-sm">
            <option value="">Utiliser l&apos;e-mail par défaut du scénario</option>
            {emailTemplates.map((t) => <option key={t.id} value={t.id}>{t.name} ({t.category})</option>)}
          </select>
          <p className="mt-2 text-[11px] text-slate-400">Remplace le contenu de l’e-mail du scénario par un de vos modèles.</p>
        </section>

        <section className="border-t border-slate-100 pt-6">
          <h3 className="text-sm font-bold text-slate-900">5. Page de simulation (optionnel)</h3>
          <select value={landingPageTemplateId} onChange={(e) => setLandingPageTemplateId(e.target.value)} className="mt-3 h-11 w-full rounded-lg border border-slate-200 px-3.5 text-sm">
            <option value="">Aucune — accès direct à la page pédagogique</option>
            {pageTemplates.map((t) => <option key={t.id} value={t.id}>{t.name} ({t.category})</option>)}
          </select>
          <p className="mt-2 text-[11px] text-slate-400">Affichée juste après le clic, avant la révélation pédagogique. Tout formulaire y est automatiquement neutralisé.</p>
        </section>

        <section className="border-t border-slate-100 pt-6">
          <h3 className="text-sm font-bold text-slate-900">6. Formation associée (optionnel)</h3>
          <select value={trainingId} onChange={(e) => setTrainingId(e.target.value)} className="mt-3 h-11 w-full rounded-lg border border-slate-200 px-3.5 text-sm">
            <option value="">Aucune formation</option>
            {trainings.map((t) => <option key={t.id} value={t.id}>{t.title}</option>)}
          </select>
          <p className="mt-2 text-[11px] text-slate-400">Cette formation sera proposée aux employés qui cliquent sur le lien simulé.</p>
        </section>

        <section className="border-t border-slate-100 pt-6">
          <h3 className="text-sm font-bold text-slate-900">7. Planification (optionnel)</h3>
          <input type="datetime-local" value={scheduledAt} onChange={(e) => setScheduledAt(e.target.value)} className="mt-3 h-11 w-full max-w-xs rounded-lg border border-slate-200 px-3.5 text-sm" />
          <p className="mt-2 text-[11px] text-slate-400">Laissez vide pour créer un brouillon à lancer manuellement.</p>
        </section>

        <div className="flex items-start gap-2 rounded-lg border border-amber-100 bg-amber-50 p-3 text-xs text-amber-700">
          <ShieldAlert size={15} className="mt-0.5 shrink-0" />
          Simulation pédagogique uniquement : aucun mot de passe réel n’est jamais collecté.
        </div>

        {error && <p className="text-sm text-rose-600">{error}</p>}

        <div className="flex justify-end border-t border-slate-100 pt-6">
          <button onClick={() => createMutation.mutate()} disabled={!canSubmit || createMutation.isPending} className="rounded-xl bg-slate-950 px-5 py-2.5 text-sm font-semibold text-white disabled:opacity-40">
            {createMutation.isPending ? 'Création…' : 'Créer la campagne'}
          </button>
        </div>
      </div>
    </div>
  );
}
