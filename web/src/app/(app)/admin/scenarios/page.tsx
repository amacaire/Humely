"use client";

import Link from 'next/link';
import { ArrowLeft, FileText, Plus, Repeat, Search, Sparkles } from 'lucide-react';
import { useMemo, useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import { apiFetch } from '../../../../lib/api';
import { useAuth } from '../../../../lib/auth-context';
import { EmptyState } from '../../../../components/analytics/EmptyState';
import { KpiCard } from '../../../../components/analytics/KpiCard';

type Scenario = {
  id: string;
  name: string;
  category: string;
  difficulty: string;
  status: 'DRAFT' | 'PUBLISHED' | 'UNPUBLISHED' | 'ARCHIVED';
  isRecommended: boolean;
  updatedAt: string;
  tags: string[];
  usage: number;
};

const STATUS_LABELS: Record<string, string> = { DRAFT: 'Brouillon', PUBLISHED: 'Publié', UNPUBLISHED: 'Dépublié', ARCHIVED: 'Archivé' };
const STATUS_STYLES: Record<string, string> = {
  DRAFT: 'border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-800 text-slate-500 dark:text-slate-400',
  PUBLISHED: 'border-emerald-200 bg-emerald-50 text-emerald-700',
  UNPUBLISHED: 'border-amber-200 bg-amber-50 text-amber-700',
  ARCHIVED: 'border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-800 text-slate-400 dark:text-slate-500',
};
const STATUS_FILTERS = [
  { value: '', label: 'Tous' },
  { value: 'DRAFT', label: 'Brouillons' },
  { value: 'PUBLISHED', label: 'Publiés' },
  { value: 'UNPUBLISHED', label: 'Dépubliés' },
  { value: 'ARCHIVED', label: 'Archivés' },
];

function formatDate(value: string) {
  return new Date(value).toLocaleDateString('fr-FR', { day: 'numeric', month: 'short', year: 'numeric' });
}

export default function AdminScenariosPage() {
  const { user } = useAuth();
  const [status, setStatus] = useState('');
  const [search, setSearch] = useState('');

  const { data: scenarios = [], isLoading } = useQuery<Scenario[]>({
    queryKey: ['admin-scenarios', status],
    queryFn: () => apiFetch(`/admin/scenarios${status ? `?status=${status}` : ''}`),
    enabled: Boolean(user?.isPlatformAdmin),
  });

  const visible = useMemo(() => {
    const term = search.trim().toLowerCase();
    if (!term) return scenarios;
    return scenarios.filter((s) => `${s.name} ${s.category} ${s.tags.join(' ')}`.toLowerCase().includes(term));
  }, [scenarios, search]);

  if (!user?.isPlatformAdmin) {
    return <div className="rounded-2xl border border-rose-200 bg-rose-50 p-8 text-sm text-rose-700">Réservé à l’équipe Humely.</div>;
  }

  const counts = {
    total: scenarios.length,
    published: scenarios.filter((s) => s.status === 'PUBLISHED').length,
    draft: scenarios.filter((s) => s.status === 'DRAFT').length,
    archived: scenarios.filter((s) => s.status === 'ARCHIVED').length,
  };

  return (
    <div className="space-y-6">
      <Link href="/admin" className="inline-flex items-center gap-2 text-xs font-semibold text-slate-500 dark:text-slate-400 hover:text-slate-800 dark:hover:text-slate-200"><ArrowLeft size={14} />Retour à l’administration</Link>

      <header className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <div className="mb-2 flex items-center gap-2"><span className="h-1.5 w-1.5 rounded-full bg-amber-500" /><span className="text-[11px] font-bold uppercase tracking-[0.14em] text-amber-600">Catalogue global</span></div>
          <h2 className="text-2xl font-bold tracking-tight text-slate-950 dark:text-slate-100">Scénarios de simulation</h2>
          <p className="mt-2 max-w-xl text-sm text-slate-500 dark:text-slate-400">Le catalogue partagé avec tous les clients — chaque publication crée une version immuable.</p>
        </div>
        <Link href="/admin/scenarios/new" className="flex items-center gap-2 rounded-xl bg-slate-950 px-4 py-2.5 text-sm font-semibold text-white hover:bg-slate-800"><Plus size={16} />Créer un template</Link>
      </header>

      <div className="grid gap-3 sm:grid-cols-4">
        <KpiCard label="Templates" value={String(counts.total)} icon={FileText} color="violet" />
        <KpiCard label="Publiés" value={String(counts.published)} icon={Repeat} color="emerald" />
        <KpiCard label="Brouillons" value={String(counts.draft)} icon={FileText} color="amber" />
        <KpiCard label="Archivés" value={String(counts.archived)} icon={FileText} color="blue" />
      </div>

      <section className="overflow-hidden rounded-2xl border border-slate-200/80 dark:border-slate-800 bg-white dark:bg-slate-900 shadow-[0_2px_10px_rgba(15,23,42,0.025)]">
        <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-100 dark:border-slate-800 px-5 py-3.5">
          <div className="flex flex-wrap gap-2">
            {STATUS_FILTERS.map((opt) => (
              <button key={opt.value} onClick={() => setStatus(opt.value)} className={`rounded-lg px-3 py-1.5 text-[11px] font-semibold ${status === opt.value ? 'bg-slate-900 text-white' : 'text-slate-500 dark:text-slate-400 hover:bg-slate-50 dark:hover:bg-slate-800'}`}>{opt.label}</button>
            ))}
          </div>
          <div className="relative min-w-[200px] flex-1 sm:max-w-xs">
            <Search size={14} aria-hidden className="absolute left-3 top-1/2 -translate-y-1/2 text-slate-400 dark:text-slate-500" />
            <label htmlFor="scenario-search" className="sr-only">Rechercher un scénario</label>
            <input id="scenario-search" value={search} onChange={(e) => setSearch(e.target.value)} placeholder="Rechercher un scénario…" className="h-9 w-full rounded-lg border border-slate-200 dark:border-slate-800 bg-slate-50/50 dark:bg-slate-800 pl-8 pr-3 text-xs outline-none focus:border-violet-300 focus:bg-white dark:focus:bg-slate-900" />
          </div>
        </div>

        {isLoading && <div className="px-6 py-16 text-center text-sm text-slate-400 dark:text-slate-500">Chargement…</div>}
        {!isLoading && scenarios.length === 0 && (
          <EmptyState icon={Repeat} title="Aucun template" description="Créez le premier scénario du catalogue global." />
        )}
        {!isLoading && scenarios.length > 0 && visible.length === 0 && (
          <div className="px-6 py-14 text-center">
            <p className="text-sm font-semibold text-slate-800 dark:text-slate-200">Aucun scénario ne correspond à « {search} ».</p>
            <button type="button" onClick={() => setSearch('')} className="mt-3 min-h-9 rounded-lg border border-slate-200 dark:border-slate-800 px-4 text-xs font-semibold text-slate-700 dark:text-slate-300 hover:bg-slate-50 dark:hover:bg-slate-800">Réinitialiser la recherche</button>
          </div>
        )}

        {!isLoading && visible.length > 0 && (
          <div className="overflow-x-auto">
            <table className="w-full min-w-[820px]">
              <thead>
                <tr className="border-b border-slate-100 dark:border-slate-800 bg-slate-50/40 dark:bg-slate-800">
                  <th className="px-6 py-3 text-left text-[10px] font-bold uppercase tracking-wider text-slate-400 dark:text-slate-500">Template</th>
                  <th className="px-4 py-3 text-left text-[10px] font-bold uppercase tracking-wider text-slate-400 dark:text-slate-500">Catégorie</th>
                  <th className="px-4 py-3 text-left text-[10px] font-bold uppercase tracking-wider text-slate-400 dark:text-slate-500">Difficulté</th>
                  <th className="px-4 py-3 text-left text-[10px] font-bold uppercase tracking-wider text-slate-400 dark:text-slate-500">Statut</th>
                  <th className="px-4 py-3 text-left text-[10px] font-bold uppercase tracking-wider text-slate-400 dark:text-slate-500">Utilisation</th>
                  <th className="px-4 py-3 text-left text-[10px] font-bold uppercase tracking-wider text-slate-400 dark:text-slate-500">Modifié</th>
                </tr>
              </thead>
              <tbody>
                {visible.map((scenario) => (
                  <tr key={scenario.id} className="group border-b border-slate-100 dark:border-slate-800 transition hover:bg-slate-50/60 dark:hover:bg-slate-800">
                    <td className="px-6 py-3.5">
                      <Link href={`/admin/scenarios/${scenario.id}`} className="flex items-center gap-1.5 text-xs font-semibold text-slate-800 dark:text-slate-200 group-hover:text-violet-700">
                        {scenario.isRecommended && <Sparkles size={12} className="shrink-0 text-amber-500" />}
                        {scenario.name}
                      </Link>
                      {scenario.tags.length > 0 && <p className="mt-1 text-[10px] text-slate-400 dark:text-slate-500">{scenario.tags.map((t) => `#${t}`).join(' ')}</p>}
                    </td>
                    <td className="px-4 py-3.5 text-xs text-slate-600 dark:text-slate-400">{scenario.category}</td>
                    <td className="px-4 py-3.5 text-xs text-slate-600 dark:text-slate-400">{scenario.difficulty}</td>
                    <td className="px-4 py-3.5">
                      <span className={`inline-flex items-center gap-1.5 rounded-full border px-2.5 py-1 text-[11px] font-semibold ${STATUS_STYLES[scenario.status]}`}>
                        <span className="h-1.5 w-1.5 rounded-full bg-current" />{STATUS_LABELS[scenario.status]}
                      </span>
                    </td>
                    <td className="px-4 py-3.5 text-xs text-slate-500 dark:text-slate-400">{scenario.usage} campagne{scenario.usage > 1 ? 's' : ''}</td>
                    <td className="px-4 py-3.5 text-xs text-slate-500 dark:text-slate-400">{formatDate(scenario.updatedAt)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </section>
    </div>
  );
}
