"use client";

import { useQuery } from '@tanstack/react-query';
import { Mail, Scale } from 'lucide-react';
import Link from 'next/link';
import { useState } from 'react';
import { useAuth } from '../../lib/auth-context';
import { apiFetch } from '../../lib/api';
import { gamificationApi } from '../../lib/gamification-api';
import { PERIOD_LABELS, type Period } from '../../lib/gamification-types';
import { plural } from '../../lib/league-format';
import { BadgeIcon } from './BadgeIcon';
import { CultureKpis } from './CultureKpis';
import { ImpactCard } from './ImpactCard';
import { TeamChallengesManager } from './TeamChallengesManager';
import { TeamBoard } from './TeamBoard';

const PERIODS: [Period, string][] = [['week', 'Semaine'], ['month', 'Mois'], ['quarter', 'Trimestre'], ['all-time', 'Depuis le début']];
const TOOL = 'inline-flex min-h-10 items-center gap-1.5 rounded-xl border border-slate-200 bg-white px-3 text-sm font-semibold text-slate-800 hover:border-violet-300 hover:text-violet-700 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-200 dark:hover:border-violet-500 dark:hover:text-violet-300';
const CARD = 'rounded-2xl border border-slate-200 bg-white p-5 dark:border-slate-800 dark:bg-slate-900';
const KIND: Record<string, string> = { WEEKLY: 'Hebdomadaire', ONE_OFF: 'Ponctuel', PERSONAL: 'Personnel' };

/**
 * Managers' monitoring, in the order the questions come: is it adopted (engagement on the period) → where do people stand
 * (levels, badges) → did it change behaviour (before / after) → teams → challenges. Aggregates only: never a per-person error.
 */
export function PilotageSection() {
  const { hasPermission } = useAuth();
  const canManage = hasPermission('gamification.manage');
  // The French labour-law kit concerns organisations established in France (Paramètres → Général → Pays).
  const { data: organization } = useQuery<{ country: string }>({ queryKey: ['organization', 'me'], queryFn: () => apiFetch('/organizations/me') });
  const [period, setPeriod] = useState<Period>('month');
  const overview = useQuery({ queryKey: ['gamification', 'overview', period], queryFn: () => gamificationApi.overview(period), placeholderData: (p) => p });
  const teams = useQuery({ queryKey: ['gamification', 'teams', period], queryFn: () => gamificationApi.teams(period), placeholderData: (p) => p });
  const challenges = useQuery({ queryKey: ['gamification', 'challenges'], queryFn: gamificationApi.challenges });
  const o = overview.data;

  if (overview.isLoading && !o) return <div role="status" className="space-y-4"><div className="h-28 animate-pulse rounded-2xl bg-slate-100 dark:bg-slate-800 motion-reduce:animate-none" /><div className="h-64 animate-pulse rounded-2xl bg-slate-100 dark:bg-slate-800 motion-reduce:animate-none" /><span className="sr-only">Chargement du pilotage…</span></div>;
  if (overview.isError && !o) return <p role="alert" className="rounded-2xl bg-rose-50 p-4 text-sm text-rose-700 dark:bg-rose-950/40 dark:text-rose-300">Impossible de charger les indicateurs. <button type="button" onClick={() => void overview.refetch()} className="font-semibold underline">Réessayer</button></p>;
  if (!o?.enabled) return null;

  const levels = o.levelDistribution;
  const profiles = levels ? levels.reduce((s, l) => s + l.count, 0) : 0;
  const periodLabel = PERIOD_LABELS[period].toLowerCase();

  return (
    <section aria-label="Pilotage de l’engagement" className="space-y-6">
      <div className="flex flex-col gap-3 lg:flex-row lg:items-center lg:justify-between">
        <p className="max-w-2xl text-sm leading-6 text-slate-500 dark:text-slate-400">Des indicateurs agrégés pour suivre l’adoption de la Cyber League. Ils ne mesurent pas le risque (c’est le rôle du Risque humain) et n’exposent jamais d’erreur individuelle.{o.restrictedToGroups ? ` Limités à vos groupes : ${o.restrictedToGroups.join(', ') || 'aucun groupe'}.` : ''}</p>
        <div className="flex flex-wrap gap-2">
          {canManage && <Link href="/gamification/recap" className={TOOL}><Mail size={15} aria-hidden />Récap mensuel</Link>}
          {organization?.country === 'FR' && <Link href="/gamification/conformite" className={TOOL}><Scale size={15} aria-hidden />Conformité France</Link>}
        </div>
      </div>

      <section aria-labelledby="pilot-engagement" className="space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <h3 id="pilot-engagement" className="text-base font-bold text-slate-900 dark:text-slate-100">Engagement · {periodLabel}</h3>
          <div role="group" aria-label="Période des indicateurs, badges et équipes" className="flex w-fit flex-wrap gap-0.5 rounded-xl border border-slate-200 bg-white p-0.5 dark:border-slate-700 dark:bg-slate-900">
            {PERIODS.map(([p, label]) => (
              <button key={p} type="button" aria-pressed={period === p} title={PERIOD_LABELS[p]} onClick={() => setPeriod(p)} className={`min-h-9 rounded-lg px-3 text-xs font-semibold outline-none focus-visible:ring-2 focus-visible:ring-violet-400 ${period === p ? 'bg-slate-900 text-white dark:bg-violet-600' : 'text-slate-600 hover:bg-slate-50 dark:text-slate-400 dark:hover:bg-slate-800'}`}>{label}</button>
            ))}
          </div>
        </div>
        <CultureKpis data={o} />
      </section>

      <div className="grid gap-4 lg:grid-cols-5">
        <section aria-labelledby="pilot-levels" className={`${CARD} lg:col-span-3`}>
          <div className="flex flex-wrap items-baseline justify-between gap-2">
            <h3 id="pilot-levels" className="text-sm font-bold text-slate-900 dark:text-slate-100">Où en sont les collaborateurs</h3>
            {levels && <p className="text-xs text-slate-500 dark:text-slate-400">{plural(profiles, 'profil', 'profils')} · tous niveaux confondus</p>}
          </div>
          {!levels ? <p className="mt-3 text-sm text-slate-500 dark:text-slate-400">Affichée dès que {o.minGroupSize ?? 5} personnes ont un profil (seuil de confidentialité de l’organisation).</p> : (
            <>
              <ul className="mt-4 space-y-2" aria-label="Répartition des profils par niveau">
                {levels.map((l) => {
                  const share = profiles ? Math.round((l.count / profiles) * 100) : 0;
                  return (
                    <li key={l.level} className="grid grid-cols-[7.5rem_1fr_4.5rem] items-center gap-3 text-xs">
                      <span className="truncate text-slate-700 dark:text-slate-300"><span className="tabular-nums text-slate-400 dark:text-slate-500">{l.level}.</span> {l.name}</span>
                      <span className="h-2.5 overflow-hidden rounded-full bg-slate-100 dark:bg-slate-800"><span className="lx-bar block h-full rounded-full bg-violet-500 dark:bg-violet-400" style={{ width: `${share}%` }} /></span>
                      <span className="text-right tabular-nums"><span className="font-semibold text-slate-900 dark:text-slate-100">{l.count}</span> <span className="text-slate-400 dark:text-slate-500">{share} %</span></span>
                    </li>
                  );
                })}
              </ul>
              <p className="mt-3 text-[11px] text-slate-400 dark:text-slate-500">Le niveau dépend des XP cumulés depuis le début, quelle que soit la période choisie.</p>
            </>
          )}
        </section>
        <section aria-labelledby="pilot-badges" className={`${CARD} lg:col-span-2`}>
          <h3 id="pilot-badges" className="text-sm font-bold text-slate-900 dark:text-slate-100">Badges les plus débloqués · {periodLabel}</h3>
          {o.badgesUnlocked.length === 0 ? <p className="mt-3 text-sm text-slate-500 dark:text-slate-400">Aucun badge débloqué sur la période.</p> : (
            <ul className="mt-3 space-y-2">{o.badgesUnlocked.map((b) => <li key={b.slug} className="flex items-center gap-3 text-sm"><span aria-hidden className="flex h-8 w-8 items-center justify-center rounded-lg bg-violet-50 text-violet-700 dark:bg-violet-500/15 dark:text-violet-300"><BadgeIcon name={b.icon} size={16} /></span><span className="flex-1 text-slate-800 dark:text-slate-200">{b.name}</span><span className="font-bold tabular-nums text-slate-900 dark:text-slate-100">×{b.count}</span></li>)}</ul>
          )}
          <Link href="/achievements" className="mt-4 inline-block text-xs font-semibold text-violet-700 hover:underline dark:text-violet-300">Voir le catalogue des badges</Link>
        </section>
      </div>

      <ImpactCard />

      <section aria-labelledby="pilot-teams" className="space-y-3">
        <div>
          <h3 id="pilot-teams" className="text-base font-bold text-slate-900 dark:text-slate-100">Équipes · {periodLabel}</h3>
          <p className="mt-0.5 text-xs text-slate-500 dark:text-slate-400">Un score normalisé : la taille de l’équipe n’avantage personne.</p>
        </div>
        {teams.data ? <TeamBoard view={teams.data} /> : <div className="h-40 animate-pulse rounded-2xl bg-slate-100 dark:bg-slate-800 motion-reduce:animate-none" />}
        {o.settings.leaderboardTeams && (
          <div className="pt-2">
            <h4 className="text-sm font-bold text-slate-900 dark:text-slate-100">Défis d’équipe</h4>
            <p className="mb-3 mt-0.5 text-xs text-slate-500 dark:text-slate-400">Un objectif mensuel sur un ratio du classement par équipes, par exemple « Ventes : 80 % de signalements ce mois-ci ».</p>
            <TeamChallengesManager canManage={canManage} />
          </div>
        )}
      </section>

      <section aria-labelledby="pilot-challenges" className="space-y-3">
        <div>
          <h3 id="pilot-challenges" className="text-base font-bold text-slate-900 dark:text-slate-100">Défis individuels</h3>
          <p className="mt-0.5 text-xs text-slate-500 dark:text-slate-400">Proposés à chaque collaborateur sur sa page Cyber League. Nombre de personnes, depuis le lancement des défis.</p>
        </div>
        {challenges.data && challenges.data.length > 0 ? (
          <ul className={`${CARD} divide-y divide-slate-100 p-0 dark:divide-slate-800`}>
            {challenges.data.map((c) => (
              <li key={c.slug} className="flex flex-col gap-2 px-5 py-4 sm:flex-row sm:items-center sm:gap-6">
                <div className="min-w-0 flex-1">
                  <p className="flex flex-wrap items-center gap-2"><span className="text-sm font-bold text-slate-900 dark:text-slate-100">{c.title}</span><span className="rounded-full bg-slate-100 px-2 py-0.5 text-[11px] font-semibold text-slate-600 dark:bg-slate-800 dark:text-slate-400">{KIND[c.kind] ?? 'Défi'}</span><span className="rounded-full bg-violet-50 px-2 py-0.5 text-[11px] font-bold text-violet-700 dark:bg-violet-500/15 dark:text-violet-300">+{c.xpReward} XP</span></p>
                  <p className="mt-1 text-xs leading-5 text-slate-500 dark:text-slate-400">{c.description}</p>
                </div>
                <dl className="flex shrink-0 gap-6 text-xs sm:text-right">
                  <div><dt className="text-slate-500 dark:text-slate-400">Commencé par</dt><dd className="text-base font-bold tabular-nums text-slate-900 dark:text-slate-100">{c.started}</dd></div>
                  <div><dt className="text-slate-500 dark:text-slate-400">Relevé par</dt><dd className="text-base font-bold tabular-nums text-slate-900 dark:text-slate-100">{c.completed}</dd></div>
                </dl>
              </li>
            ))}
          </ul>
        ) : challenges.data ? <p className="rounded-2xl border border-dashed border-slate-200 p-6 text-center text-sm text-slate-500 dark:border-slate-800 dark:text-slate-400">Aucun défi actif.</p> : <div className="h-32 animate-pulse rounded-2xl bg-slate-100 dark:bg-slate-800 motion-reduce:animate-none" />}
      </section>
    </section>
  );
}
