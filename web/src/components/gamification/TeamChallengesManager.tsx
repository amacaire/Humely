"use client";

import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { Trash2 } from 'lucide-react';
import { useState } from 'react';
import { leagueToolsApi } from '../../lib/gamification-api';
import type { TeamChallengeMetric } from '../../lib/gamification-types';
import { useToast } from '../../lib/toast-context';
import { TeamChallenges } from '../league/TeamChallenges';

const METRICS: { value: TeamChallengeMetric; label: string }[] = [
  { value: 'REPORT_RATE', label: 'Taux de signalement' },
  { value: 'PARTICIPATION', label: 'Participation' },
  { value: 'TRAINING_COMPLETION', label: 'Formations terminées' },
];

const monthKey = (offset: number) => {
  const d = new Date();
  const m = new Date(d.getFullYear(), d.getMonth() + offset, 1);
  return `${m.getFullYear()}-${String(m.getMonth() + 1).padStart(2, '0')}`;
};
const monthLabel = (key: string) => new Date(`${key}-01T12:00:00`).toLocaleDateString('fr-FR', { month: 'long', year: 'numeric' });

/** Team challenges of the month, and (with gamification.manage) their creation: a target on a ratio the team ranking already shows. */
export function TeamChallengesManager({ canManage }: { canManage: boolean }) {
  const toast = useToast();
  const queryClient = useQueryClient();
  const [season, setSeason] = useState(monthKey(0));
  const list = useQuery({ queryKey: ['gamification', 'team-challenges', season], queryFn: () => leagueToolsApi.teamChallenges(season) });
  const teams = useQuery({ queryKey: ['gamification', 'team-challenges', 'teams'], queryFn: leagueToolsApi.eligibleTeams, enabled: canManage });
  const [groupId, setGroupId] = useState('');
  const [metric, setMetric] = useState<TeamChallengeMetric>('REPORT_RATE');
  const [target, setTarget] = useState('80');
  const parsed = Number(target);
  const valid = Number.isInteger(parsed) && parsed >= 10 && parsed <= 100 && Boolean(groupId);

  const refresh = () => {
    void queryClient.invalidateQueries({ queryKey: ['gamification', 'team-challenges'] });
    void queryClient.invalidateQueries({ queryKey: ['gamification', 'league'] });
  };
  const create = useMutation({
    mutationFn: () => leagueToolsApi.createTeamChallenge({ groupId, metric, target: parsed, seasonKey: season }),
    onSuccess: (c) => { toast.success(`Défi créé : ${c.title}`); setGroupId(''); refresh(); },
    onError: (e) => toast.error(e instanceof Error ? e.message : 'Création impossible'),
  });
  const remove = useMutation({
    mutationFn: (id: string) => leagueToolsApi.deleteTeamChallenge(id),
    onSuccess: () => { toast.success('Défi supprimé.'); refresh(); },
    onError: (e) => toast.error(e instanceof Error ? e.message : 'Suppression impossible'),
  });

  const data = list.data;
  if (data && !data.enabled) return <p className="rounded-2xl border border-dashed border-slate-200 p-6 text-center text-sm text-slate-500 dark:border-slate-800 dark:text-slate-400">Les défis d’équipe s’appuient sur le classement par équipes (offre Pro, réglage « Classement par équipes »).</p>;

  // Nothing to show and nothing a manager can create yet: one sentence instead of month tabs over an empty box.
  if (canManage && data && data.rows.length === 0 && teams.data && teams.data.teams.length === 0 && season === monthKey(0)) {
    return <p className="rounded-2xl border border-dashed border-slate-200 p-5 text-sm leading-6 text-slate-500 dark:border-slate-800 dark:text-slate-400">Aucune équipe ne compte encore {teams.data.minSize} personnes (seuil de confidentialité) : vous pourrez créer un défi d’équipe dès qu’un groupe atteindra cette taille.</p>;
  }

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center gap-2">
        {[0, 1].map((offset) => {
          const key = monthKey(offset);
          return <button key={key} type="button" onClick={() => setSeason(key)} aria-pressed={season === key} className={`min-h-9 rounded-xl px-3 text-xs font-semibold ${season === key ? 'bg-slate-950 text-white dark:bg-violet-600' : 'border border-slate-200 bg-white text-slate-700 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-300'}`}>{offset === 0 ? 'Ce mois-ci' : 'Mois prochain'} · {monthLabel(key)}</button>;
        })}
      </div>

      {data && data.rows.length > 0 ? (
        <div className="space-y-2">
          <TeamChallenges rows={data.rows} intro="Visibles par les membres de chaque équipe sur leur page Cyber League. Aucun point individuel n’est en jeu." />
          {canManage && (
            <ul className="flex flex-wrap gap-2">
              {data.rows.map((c) => <li key={c.id}><button type="button" disabled={remove.isPending} onClick={() => remove.mutate(c.id)} className="inline-flex min-h-9 items-center gap-1.5 rounded-xl border border-slate-200 px-3 text-xs font-semibold text-slate-600 hover:bg-slate-50 disabled:opacity-50 dark:border-slate-700 dark:text-slate-400 dark:hover:bg-slate-800"><Trash2 size={13} aria-hidden />Supprimer « {c.groupName} · {c.metricLabel} »</button></li>)}
            </ul>
          )}
        </div>
      ) : data ? <p className="rounded-2xl border border-dashed border-slate-200 p-5 text-center text-sm text-slate-500 dark:border-slate-800 dark:text-slate-400">Aucun défi d’équipe pour {monthLabel(season)}.</p> : <div className="h-24 animate-pulse rounded-2xl bg-slate-100 dark:bg-slate-800 motion-reduce:animate-none" />}

      {canManage && teams.data && teams.data.teams.length === 0 && (
        <p className="text-xs leading-5 text-slate-500 dark:text-slate-400">Aucune équipe ne compte encore {teams.data.minSize} personnes (seuil de confidentialité) : vous pourrez créer un défi d’équipe dès qu’un groupe atteindra cette taille.</p>
      )}

      {canManage && teams.data && teams.data.teams.length > 0 && (
        <form onSubmit={(e) => { e.preventDefault(); if (valid) create.mutate(); }} className="grid gap-3 rounded-2xl border border-slate-200 bg-white p-4 sm:grid-cols-[1fr_1fr_auto_auto] sm:items-end dark:border-slate-800 dark:bg-slate-900">
          <div>
            <label htmlFor="tc-team" className="block text-xs font-semibold text-slate-600 dark:text-slate-400">Équipe</label>
            <select id="tc-team" value={groupId} onChange={(e) => setGroupId(e.target.value)} className="mt-1 min-h-10 w-full rounded-xl border border-slate-200 bg-white px-3 text-sm dark:border-slate-700 dark:bg-slate-950">
              <option value="">Choisir…</option>
              {teams.data.teams.map((t) => <option key={t.id} value={t.id}>{t.name} ({t.members})</option>)}
            </select>
          </div>
          <div>
            <label htmlFor="tc-metric" className="block text-xs font-semibold text-slate-600 dark:text-slate-400">Indicateur</label>
            <select id="tc-metric" value={metric} onChange={(e) => setMetric(e.target.value as TeamChallengeMetric)} className="mt-1 min-h-10 w-full rounded-xl border border-slate-200 bg-white px-3 text-sm dark:border-slate-700 dark:bg-slate-950">
              {METRICS.map((m) => <option key={m.value} value={m.value}>{m.label}</option>)}
            </select>
          </div>
          <div>
            <label htmlFor="tc-target" className="block text-xs font-semibold text-slate-600 dark:text-slate-400">Objectif (%)</label>
            <input id="tc-target" type="number" min={10} max={100} step={1} value={target} onChange={(e) => setTarget(e.target.value)} className="mt-1 min-h-10 w-24 rounded-xl border border-slate-200 bg-white px-3 text-sm dark:border-slate-700 dark:bg-slate-950" />
          </div>
          <button type="submit" disabled={!valid || create.isPending} className="min-h-10 rounded-xl bg-slate-950 px-4 text-sm font-semibold text-white hover:bg-slate-800 disabled:opacity-40 dark:bg-violet-600">Créer le défi</button>
          <p className="text-[11px] text-slate-400 sm:col-span-4 dark:text-slate-500">Seules les équipes d’au moins {teams.data.minSize} personnes (seuil de confidentialité) peuvent avoir un défi.</p>
        </form>
      )}
    </div>
  );
}
