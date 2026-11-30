"use client";

import { useQuery } from '@tanstack/react-query';
import { Mail, Scale } from 'lucide-react';
import Link from 'next/link';
import { useCallback, useState } from 'react';
import { apiFetch } from '../../../lib/api';
import { useAuth } from '../../../lib/auth-context';
import { gamificationApi, leagueToolsApi } from '../../../lib/gamification-api';
import type { Period } from '../../../lib/gamification-types';
import { comparisonText, engagementSuggestions, PERIOD_OPTIONS, windowText } from '../../../lib/league-pilotage';
import { EngagementIndicators } from './EngagementIndicators';
import { ImpactComparison } from './ImpactComparison';
import { IndividualChallenges } from './IndividualChallenges';
import { LevelLadder } from './LevelLadder';
import { Suggestions } from './Suggestions';
import { TeamChallengeBuilder } from './TeamChallengeBuilder';
import { TeamsComparison } from './TeamsComparison';

const TOOL = 'inline-flex min-h-10 items-center gap-1.5 rounded-xl border border-slate-200 bg-white px-3 text-sm font-semibold text-slate-800 outline-offset-2 hover:border-violet-300 hover:text-violet-700 focus-visible:outline-2 focus-visible:outline-violet-500 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-200 dark:hover:border-violet-500 dark:hover:text-violet-300';

/**
 * « Pilotage de l'engagement » — for the people who run the programme, in the order of their questions: do people take part, and is it growing (the four indicators for the
 * chosen period, against the previous one at the same point) → where they stand and what could help → did behaviour change (before/after) → which teams, which challenges.
 * Aggregates only: never a person's error, never a risk score; every figure says what it counts.
 */
export function PilotageView() {
  const { hasPermission } = useAuth();
  const canManage = hasPermission('gamification.manage');
  const { data: organization } = useQuery<{ country: string }>({ queryKey: ['organization', 'me'], queryFn: () => apiFetch('/organizations/me') });
  const [period, setPeriod] = useState<Period>('month');
  const [challengeState, setChallengeState] = useState<{ hasChallenge: boolean; eligible: number }>({ hasChallenge: true, eligible: 0 });
  const overview = useQuery({ queryKey: ['gamification', 'overview', period], queryFn: () => gamificationApi.overview(period), placeholderData: (p) => p });
  const teams = useQuery({ queryKey: ['gamification', 'teams', period], queryFn: () => gamificationApi.teams(period), placeholderData: (p) => p });
  const challenges = useQuery({ queryKey: ['gamification', 'challenges'], queryFn: gamificationApi.challenges });
  const league = useQuery({ queryKey: ['gamification', 'league', 'current'], queryFn: () => gamificationApi.league(), staleTime: 60_000 });
  const recap = useQuery({ queryKey: ['gamification', 'recap'], queryFn: () => leagueToolsApi.recap(), enabled: canManage, retry: false });
  const o = overview.data;
  const onChallengeState = useCallback((s: { hasChallenge: boolean; eligible: number }) => setChallengeState((prev) => (prev.hasChallenge === s.hasChallenge && prev.eligible === s.eligible ? prev : s)), []);

  if (overview.isLoading && !o) return <div role="status" className="space-y-4"><div className="h-12 animate-pulse rounded-2xl bg-slate-100 motion-reduce:animate-none dark:bg-slate-800" /><div className="h-56 animate-pulse rounded-2xl bg-slate-100 motion-reduce:animate-none dark:bg-slate-800" /><div className="h-64 animate-pulse rounded-2xl bg-slate-100 motion-reduce:animate-none dark:bg-slate-800" /><span className="sr-only">Chargement du pilotage…</span></div>;
  if (overview.isError && !o) return <p role="alert" className="rounded-2xl bg-rose-50 p-4 text-sm text-rose-800 dark:bg-rose-950/40 dark:text-rose-300">Impossible de charger les indicateurs. <button type="button" onClick={() => void overview.refetch()} className="font-semibold underline">Réessayer</button></p>;
  if (!o?.enabled) return null;

  const hub = league.data?.enabled ? league.data.hub : null;
  const goal = hub && hub.enabled ? hub.collective?.target ?? null : null;
  const suggestions = engagementSuggestions({
    overview: o, goalPercent: goal, individualRanking: o.settings.leaderboardIndividual,
    hasTeamChallenge: challengeState.hasChallenge, eligibleTeams: challengeState.eligible,
    recapSentOnce: recap.data ? recap.data.months.some((m) => (m.stats?.sent ?? 0) > 0) : null,
  });
  const fetching = overview.isFetching && overview.isPlaceholderData;

  return (
    <section aria-label="Pilotage de l’engagement" className="space-y-8">
      <div className="flex flex-col gap-3 lg:flex-row lg:items-center lg:justify-between">
        <p className="max-w-2xl text-sm leading-6 text-slate-600 dark:text-slate-400">Des indicateurs agrégés pour suivre l’adoption de la Cyber League. Ils ne mesurent pas le risque (c’est le rôle du Risque humain) et n’exposent jamais d’erreur individuelle.{o.restrictedToGroups ? ` Limités à vos groupes : ${o.restrictedToGroups.join(', ') || 'aucun groupe'}.` : ''}</p>
        <div className="flex flex-wrap gap-2">
          {canManage && <Link href="/gamification/recap" className={TOOL}><Mail size={15} aria-hidden />Récap mensuel</Link>}
          {organization?.country === 'FR' && <Link href="/gamification/conformite" className={TOOL}><Scale size={15} aria-hidden />Conformité France</Link>}
        </div>
      </div>

      <section aria-labelledby="pilot-engagement" className="space-y-4">
        <div className="flex flex-wrap items-end justify-between gap-x-6 gap-y-3">
          <div>
            <h3 id="pilot-engagement" className="text-xl font-bold tracking-tight text-slate-950 dark:text-slate-100">Engagement · {PERIOD_OPTIONS.find((p) => p.id === period)?.long.toLowerCase()}</h3>
            <p className="mt-1 text-sm text-slate-700 dark:text-slate-300">{windowText(o)}. <span className="text-slate-600 dark:text-slate-400">{comparisonText(o)}</span></p>
          </div>
          <div role="group" aria-label="Période des indicateurs, du classement des équipes et des badges" className="flex w-fit flex-wrap gap-0.5 rounded-xl border border-slate-200 bg-white p-0.5 dark:border-slate-700 dark:bg-slate-900">
            {PERIOD_OPTIONS.map((p) => (
              <button key={p.id} type="button" aria-pressed={period === p.id} title={p.long} onClick={() => setPeriod(p.id)} className={`min-h-10 rounded-lg px-3.5 text-sm font-semibold outline-none focus-visible:ring-2 focus-visible:ring-violet-400 ${period === p.id ? 'bg-slate-900 text-white dark:bg-violet-600' : 'text-slate-700 hover:bg-slate-50 dark:text-slate-300 dark:hover:bg-slate-800'}`}>{p.label}</button>
            ))}
          </div>
        </div>
        <div aria-busy={fetching} className={`transition-opacity duration-200 motion-reduce:transition-none ${fetching ? 'opacity-60' : ''}`}><EngagementIndicators overview={o} /></div>
      </section>

      <div className="grid gap-6 lg:grid-cols-5">
        <div className="lg:col-span-3"><LevelLadder overview={o} /></div>
        <div className="lg:col-span-2"><Suggestions items={suggestions} /></div>
      </div>

      <ImpactComparison />

      {o.settings.leaderboardTeams && (teams.data ? <TeamsComparison view={teams.data} /> : <div className="h-40 animate-pulse rounded-2xl bg-slate-100 motion-reduce:animate-none dark:bg-slate-800" />)}
      {o.settings.leaderboardTeams && <TeamChallengeBuilder canManage={canManage} onState={onChallengeState} />}

      <IndividualChallenges challenges={challenges.data} />
    </section>
  );
}
