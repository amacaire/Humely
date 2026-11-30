"use client";

import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { Check, Loader2, Trash2 } from 'lucide-react';
import { useEffect, useState } from 'react';
import { gamificationApi, leagueToolsApi } from '../../../lib/gamification-api';
import type { TeamChallengeMetric } from '../../../lib/gamification-types';
import { challengePreview, TEAM_METRICS } from '../../../lib/league-pilotage';
import { useToast } from '../../../lib/toast-context';
import { ConfirmDialog } from '../../ui/ConfirmDialog';
import { TeamChallenges } from '../../league/TeamChallenges';
import { PANEL, PanelHeading } from './parts';

const monthKey = (offset: number) => { const d = new Date(); const m = new Date(d.getFullYear(), d.getMonth() + offset, 1); return `${m.getFullYear()}-${String(m.getMonth() + 1).padStart(2, '0')}`; };
const monthLabel = (key: string) => new Date(`${key}-01T12:00:00`).toLocaleDateString('fr-FR', { month: 'long', year: 'numeric' });

/**
 * Team challenges: a shared monthly target on a ratio the team already has — with no individual point at stake. Creating one reads as a sentence in four short steps (which team,
 * which figure, which target, which month), and the exact challenge is shown before it is created, with the team's current value so the target is chosen knowingly.
 * Only teams at or above the organisation's confidentiality threshold are offered, as the server requires.
 */
export function TeamChallengeBuilder({ canManage, onState }: { canManage: boolean; /** Tells the page whether a challenge already runs this month and how many teams could get one (for the suggestions). */ onState?: (s: { hasChallenge: boolean; eligible: number }) => void }) {
  const toast = useToast();
  const queryClient = useQueryClient();
  const [season, setSeason] = useState(monthKey(0));
  const [groupId, setGroupId] = useState('');
  const [metric, setMetric] = useState<TeamChallengeMetric>('REPORT_RATE');
  const [target, setTarget] = useState(80);
  const [removing, setRemoving] = useState<{ id: string; title: string } | null>(null);

  const list = useQuery({ queryKey: ['gamification', 'team-challenges', season], queryFn: () => leagueToolsApi.teamChallenges(season) });
  const current = useQuery({ queryKey: ['gamification', 'team-challenges', monthKey(0)], queryFn: () => leagueToolsApi.teamChallenges(monthKey(0)), select: (d) => d.rows.length, enabled: season !== monthKey(0) });
  const eligible = useQuery({ queryKey: ['gamification', 'team-challenges', 'teams'], queryFn: leagueToolsApi.eligibleTeams, enabled: canManage });
  const teams = useQuery({ queryKey: ['gamification', 'teams', 'month'], queryFn: () => gamificationApi.teams('month'), enabled: canManage });
  const team = eligible.data?.teams.find((t) => t.id === groupId) ?? null;
  const ratios = team ? teams.data?.rows.find((r) => r.name === team.name) ?? null : null;
  const currentValue = ratios ? (metric === 'REPORT_RATE' ? ratios.reportRate : metric === 'PARTICIPATION' ? ratios.participation : ratios.completion) : null;
  const preview = challengePreview(team?.name ?? null, metric, target, season === monthKey(0));
  const ready = Boolean(team) && target >= 10 && target <= 100;

  const refresh = () => { void queryClient.invalidateQueries({ queryKey: ['gamification', 'team-challenges'] }); void queryClient.invalidateQueries({ queryKey: ['gamification', 'league'] }); };
  const create = useMutation({
    mutationFn: () => leagueToolsApi.createTeamChallenge({ groupId, metric, target, seasonKey: season }),
    onSuccess: (c) => { toast.success(`Défi créé : ${c.title}`); setGroupId(''); refresh(); },
    onError: (e) => toast.error(e instanceof Error ? e.message : 'Création impossible'),
  });
  const remove = useMutation({
    mutationFn: (id: string) => leagueToolsApi.deleteTeamChallenge(id),
    onSuccess: () => { toast.success('Défi supprimé.'); setRemoving(null); refresh(); },
    onError: (e) => toast.error(e instanceof Error ? e.message : 'Suppression impossible'),
  });

  const data = list.data;
  const thisMonthCount = season === monthKey(0) ? data?.rows.length : current.data;
  const eligibleCount = eligible.data?.teams.length;
  useEffect(() => { if (onState && thisMonthCount !== undefined && eligibleCount !== undefined) onState({ hasChallenge: thisMonthCount > 0, eligible: eligibleCount }); }, [onState, thisMonthCount, eligibleCount]);

  if (data && !data.enabled) return <section id="defis-equipe" aria-labelledby="pilot-team-challenges" className={PANEL}><PanelHeading id="pilot-team-challenges" title="Défis d’équipe" /><p className="text-sm text-slate-700 dark:text-slate-300">Les défis d’équipe s’appuient sur le classement par équipes (offre Pro, réglage « Classement par équipes »).</p></section>;

  return (
    <section id="defis-equipe" aria-labelledby="pilot-team-challenges" className={`${PANEL} scroll-mt-24`}>
      <PanelHeading id="pilot-team-challenges" title="Défis d’équipe" description="Un objectif commun pour une équipe, sur un ratio qu’elle maîtrise. Il se joue ensemble : aucun point individuel n’est en jeu."
        aside={
          <div role="group" aria-label="Mois du défi" className="flex gap-1 rounded-xl bg-slate-100 p-1 dark:bg-slate-800">
            {[0, 1].map((o) => { const k = monthKey(o); return <button key={k} type="button" aria-pressed={season === k} onClick={() => setSeason(k)} className={`min-h-9 rounded-lg px-3 text-xs font-semibold outline-offset-2 focus-visible:outline-2 focus-visible:outline-violet-500 ${season === k ? 'bg-white text-slate-950 shadow-sm dark:bg-slate-900 dark:text-slate-100' : 'text-slate-700 dark:text-slate-300'}`}>{o === 0 ? 'Ce mois-ci' : 'Mois prochain'}</button>; })}
          </div>
        } />

      {data && data.rows.length > 0 ? (
        <div className="space-y-2">
          <TeamChallenges rows={data.rows} intro="Visibles par les membres de chaque équipe sur leur page Cyber League." bare />
          {canManage && <ul className="flex flex-wrap gap-2">{data.rows.map((c) => <li key={c.id}><button type="button" onClick={() => setRemoving({ id: c.id, title: c.title })} className="inline-flex min-h-9 items-center gap-1.5 rounded-xl border border-slate-200 px-3 text-xs font-semibold text-slate-700 outline-offset-2 hover:bg-slate-50 focus-visible:outline-2 focus-visible:outline-violet-500 dark:border-slate-700 dark:text-slate-300 dark:hover:bg-slate-800"><Trash2 size={13} aria-hidden />Supprimer « {c.groupName} »</button></li>)}</ul>}
        </div>
      ) : data ? <p className="rounded-2xl border border-dashed border-slate-300 p-5 text-center text-sm text-slate-700 dark:border-slate-700 dark:text-slate-300">Aucun défi d’équipe pour {monthLabel(season)}.</p> : <div className="h-24 animate-pulse rounded-2xl bg-slate-100 motion-reduce:animate-none dark:bg-slate-800" />}

      {canManage && eligible.data && eligible.data.teams.length === 0 && <p className="mt-4 text-sm leading-6 text-slate-700 dark:text-slate-300">Aucune équipe ne compte encore {eligible.data.minSize} personnes (seuil de confidentialité de l’organisation) : vous pourrez créer un défi dès qu’un groupe atteindra cette taille.</p>}

      {canManage && eligible.data && eligible.data.teams.length > 0 && (
        <form onSubmit={(e) => { e.preventDefault(); if (ready && !create.isPending) create.mutate(); }} className="mt-6 space-y-5 border-t border-slate-100 pt-6 dark:border-slate-800" aria-label="Créer un défi d’équipe">
          <h4 className="text-base font-bold text-slate-950 dark:text-slate-100">Créer un défi</h4>
          <div className="grid gap-5 lg:grid-cols-[minmax(0,1fr)_minmax(0,1.4fr)]">
            <div>
              <label htmlFor="tc-team" className="block text-sm font-semibold text-slate-900 dark:text-slate-100">1. Quelle équipe ?</label>
              <select id="tc-team" value={groupId} onChange={(e) => setGroupId(e.target.value)} className="mt-2 min-h-11 w-full rounded-xl border border-slate-200 bg-white px-3 text-sm text-slate-900 dark:border-slate-700 dark:bg-slate-950 dark:text-slate-100">
                <option value="">Choisir une équipe…</option>
                {eligible.data.teams.map((t) => <option key={t.id} value={t.id}>{t.name} ({t.members} personnes)</option>)}
              </select>
              <p className="mt-1.5 text-xs text-slate-600 dark:text-slate-400">Seules les équipes d’au moins {eligible.data.minSize} personnes sont proposées.</p>
            </div>
            <fieldset>
              <legend className="text-sm font-semibold text-slate-900 dark:text-slate-100">2. Quel indicateur ?</legend>
              <div className="mt-2 grid gap-2 sm:grid-cols-3">
                {TEAM_METRICS.map((m) => (
                  <label key={m.id} className={`flex cursor-pointer flex-col rounded-xl border p-3 text-sm has-[:focus-visible]:outline has-[:focus-visible]:outline-2 has-[:focus-visible]:outline-violet-500 ${metric === m.id ? 'border-[#4F39F6] bg-violet-50 dark:border-violet-400 dark:bg-violet-500/10' : 'border-slate-200 hover:border-violet-300 dark:border-slate-700'}`}>
                    <input type="radio" name="tc-metric" value={m.id} checked={metric === m.id} onChange={() => setMetric(m.id)} className="sr-only" />
                    <span className="flex items-center justify-between gap-1 font-semibold text-slate-950 dark:text-slate-100">{m.short}{metric === m.id && <Check size={14} aria-hidden className="text-[#4F39F6] dark:text-violet-300" />}</span>
                    <span className="mt-1 text-xs leading-5 text-slate-600 dark:text-slate-400">{m.help}</span>
                  </label>
                ))}
              </div>
            </fieldset>
          </div>
          <div className="grid gap-5 lg:grid-cols-[minmax(0,1fr)_minmax(0,1.4fr)]">
            <div>
              <label htmlFor="tc-target" className="block text-sm font-semibold text-slate-900 dark:text-slate-100">3. Quel objectif ? <span className="font-bold tabular-nums text-[#4F39F6] dark:text-violet-300">{target} %</span></label>
              <input id="tc-target" type="range" min={10} max={100} step={5} value={target} onChange={(e) => setTarget(Number(e.target.value))} className="mt-3 w-full accent-[#4F39F6]" aria-describedby="tc-target-help" />
              <p id="tc-target-help" className="mt-1 text-xs text-slate-600 dark:text-slate-400">{currentValue !== null ? `Aujourd’hui, cette équipe est à ${currentValue} % ce mois-ci : un objectif légèrement au-dessus motive sans décourager.` : team ? 'Pas encore de mesure pour cette équipe ce mois-ci.' : 'Entre 10 et 100 %.'}</p>
            </div>
            <div className="rounded-2xl bg-slate-50 p-4 dark:bg-slate-800/60" aria-live="polite">
              <p className="text-xs font-semibold uppercase tracking-wider text-slate-600 dark:text-slate-400">4. Aperçu · {monthLabel(season)}</p>
              <p className={`mt-1.5 text-base font-bold ${preview ? 'text-slate-950 dark:text-slate-50' : 'text-slate-500 dark:text-slate-400'}`}>{preview ?? 'Choisissez une équipe pour voir le défi.'}</p>
              <p className="mt-1 text-xs leading-5 text-slate-600 dark:text-slate-400">Visible par les membres de l’équipe, sans aucun chiffre individuel.</p>
            </div>
          </div>
          <div className="flex flex-wrap items-center gap-3">
            <button type="submit" aria-disabled={!ready || create.isPending} className={`inline-flex min-h-11 items-center gap-2 rounded-xl px-5 text-sm font-semibold outline-offset-2 focus-visible:outline-2 focus-visible:outline-violet-500 ${ready ? 'bg-slate-950 text-white hover:bg-slate-800 dark:bg-violet-600 dark:hover:bg-violet-500' : 'cursor-not-allowed bg-slate-200 text-slate-600 dark:bg-slate-800 dark:text-slate-400'}`}>
              {create.isPending && <Loader2 size={15} aria-hidden className="animate-spin motion-reduce:animate-none" />}{create.isPending ? 'Création…' : 'Créer le défi'}
            </button>
            {!ready && <p className="text-xs text-slate-600 dark:text-slate-400">Choisissez une équipe pour continuer.</p>}
          </div>
        </form>
      )}
      <ConfirmDialog open={removing !== null} onClose={() => setRemoving(null)} onConfirm={() => removing && remove.mutate(removing.id)} pending={remove.isPending} title="Supprimer ce défi d’équipe ?" description={removing ? `« ${removing.title} »` : undefined} consequences={['Le défi disparaît de la page Cyber League des membres de l’équipe.', 'Aucun point individuel n’est touché : un défi d’équipe n’en distribue pas.']} confirmLabel="Supprimer le défi" />
    </section>
  );
}
