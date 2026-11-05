"use client";

import { ArrowUpRight, Flag, Medal, Sparkles, Trophy } from 'lucide-react';
import { useEffect, useState } from 'react';
import type { EnabledHub, MePosition } from '../../lib/gamification-types';
import { gapText, ordinalFr, plural, pointsTrend, rankChangeText } from '../../lib/league-format';
import { useCountUp } from '../../lib/use-count-up';
import { CYBER_MONTH_TITLE, CyberMonthMedal } from './CyberMonthMedal';

const readRank = (key: string): number | null => {
  try {
    const raw = window.localStorage.getItem(key);
    const n = raw === null ? NaN : Number(raw);
    return Number.isFinite(n) ? n : null;
  } catch { return null; }
};
const writeRank = (key: string, rank: number) => { try { window.localStorage.setItem(key, String(rank)); } catch { /* private mode: the chip just never shows */ } };

/** Places gained or lost since the person's LAST VISIT (kept in this browser only) — the small "you overtook someone" moment. */
function useRankSinceLastVisit(storageKey: string, rank: number | null, enabled: boolean): number | null {
  const [change, setChange] = useState<number | null>(null);
  useEffect(() => {
    if (!enabled || rank === null) return;
    const id = requestAnimationFrame(() => {
      const previous = readRank(storageKey);
      setChange(previous === null || previous === rank ? null : previous - rank);
      writeRank(storageKey, rank);
    });
    return () => cancelAnimationFrame(id);
  }, [storageKey, rank, enabled]);
  return change;
}

/**
 * "Where do I stand": leads with the person's OWN points and evolution, then the rank and what is needed for the next step.
 * Never a bottom band, never "last": below the top half the message is progression, not position.
 */
export function MyPosition({ me, hub, scope }: { me: MePosition; hub: EnabledHub; scope: string }) {
  const points = useCountUp(me.score);
  const sinceVisit = useRankSinceLastVisit(`humely_league_rank:${scope}:${hub.season.key}`, me.rank, hub.season.current);
  const trend = pointsTrend(me.delta, me.previousScore, hub.season.previousLabel);
  const move = rankChangeText(me.rank !== null && me.previousRank !== null ? me.previousRank - me.rank : null);
  const visit = sinceVisit !== null && sinceVisit !== 0 ? rankChangeText(sinceVisit) : null;
  const next = me.gapToNext;
  const inTopHalf = me.rank !== null && me.band !== null;

  return (
    <section aria-labelledby="league-me" className="flex h-full flex-col rounded-3xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-5 sm:p-6">
      <p className="flex items-center gap-2 text-[11px] font-bold uppercase tracking-[0.16em] text-violet-600 dark:text-violet-300"><Flag size={13} aria-hidden />Ma position</p>
      <h2 id="league-me" className="sr-only">Ma position dans la saison {hub.season.label}</h2>

      <p className="mt-3 flex items-baseline gap-1.5">
        <span className="text-5xl font-bold tabular-nums tracking-tight text-slate-950 dark:text-slate-100" aria-label={`${me.score} points`}>{points}</span>
        <span className="text-sm font-semibold text-slate-500 dark:text-slate-400">{hub.season.current ? 'pts ce mois-ci' : `pts en ${hub.season.label}`}</span>
      </p>
      <p className={`mt-1 text-sm ${trend.tone === 'up' ? 'font-semibold text-emerald-700 dark:text-emerald-400' : 'text-slate-500 dark:text-slate-400'}`}>{trend.text}</p>

      {me.rank !== null ? (
        <div className="mt-4 rounded-2xl bg-slate-50 dark:bg-slate-800 p-4">
          <p className="flex flex-wrap items-baseline gap-x-2 gap-y-1">
            <span className="text-2xl font-bold text-slate-950 dark:text-slate-100">{ordinalFr(me.rank)}</span>
            <span className="text-sm text-slate-500 dark:text-slate-400">sur {plural(me.total, 'participant', 'participants')}</span>
            {inTopHalf && <span className="rounded-full bg-violet-100 px-2 py-0.5 text-xs font-bold text-violet-800 dark:bg-violet-500/20 dark:text-violet-200">Top {me.band} %</span>}
          </p>
          <p className="mt-1 flex flex-wrap gap-x-3 text-xs text-slate-500 dark:text-slate-400">
            {(visit ?? move) && <span className={(visit ?? move)!.tone === 'up' ? 'font-semibold text-emerald-700 dark:text-emerald-400' : ''}>{(visit ?? move)!.text}{visit ? ' depuis votre dernière visite' : ` vs ${hub.season.previousLabel}`}</span>}
            {me.tied && <span>Ex æquo, départagé</span>}
          </p>
          {me.onPodium ? (
            <p className="mt-3 flex items-center gap-2 text-sm font-semibold text-amber-800 dark:text-amber-300"><Trophy size={16} aria-hidden />Vous êtes sur le podium.</p>
          ) : next ? (
            <div className="mt-3">
              <p className="text-sm font-medium text-slate-700 dark:text-slate-300">{gapText(next.points, next.toRank, next.label)}</p>
              <div className="mt-2 h-1.5 overflow-hidden rounded-full bg-slate-200 dark:bg-slate-700" role="progressbar" aria-valuemin={0} aria-valuemax={100} aria-valuenow={Math.round((me.score / (me.score + next.points)) * 100)} aria-label="Distance jusqu’à la place suivante"><div className="lx-bar h-full rounded-full bg-violet-500" style={{ width: `${Math.round((me.score / (me.score + next.points)) * 100)}%` }} /></div>
              {me.gapToPodium && me.gapToPodium.toRank !== next.toRank && <p className="mt-2 text-xs text-slate-500 dark:text-slate-400">Le podium est à {plural(me.gapToPodium.points, 'point', 'points')}.</p>}
            </div>
          ) : null}
        </div>
      ) : me.score === 0 ? (
        <p className="mt-4 rounded-2xl bg-violet-50 p-4 text-sm leading-6 text-violet-900 dark:bg-violet-500/10 dark:text-violet-200"><Sparkles size={15} aria-hidden className="mr-1.5 inline" />Votre saison démarre avec votre première bonne action : signaler un message suspect, terminer une formation ou relever un défi.</p>
      ) : null}

      {(me.isRecord || me.titles.length > 0) && (
        <ul className="mt-4 space-y-2 text-sm">
          {me.isRecord && <li className="flex items-center gap-2 font-semibold text-amber-800 dark:text-amber-300"><Medal size={16} aria-hidden />Votre meilleur mois jusqu’ici</li>}
          {me.titles.length > 0 && (
            <li className="flex items-center gap-2.5 text-slate-800 dark:text-slate-200"><CyberMonthMedal size="sm" count={me.titles.length} /><span><span className="font-semibold">{CYBER_MONTH_TITLE}</span><span className="block text-xs text-slate-500 dark:text-slate-400">{me.titles.map((t) => t.label).join(', ')}</span></span></li>
          )}
        </ul>
      )}
      <dl className="mt-5 grid grid-cols-3 gap-2 border-t border-slate-100 dark:border-slate-800 pt-4 text-center">
        <div><dt className="text-[11px] text-slate-500 dark:text-slate-400">Semaines actives</dt><dd className="mt-0.5 text-lg font-bold tabular-nums text-slate-900 dark:text-slate-100">{me.breakdown.activeWeeks}</dd></div>
        <div><dt className="text-[11px] text-slate-500 dark:text-slate-400">Mois précédent</dt><dd className="mt-0.5 text-lg font-bold tabular-nums text-slate-900 dark:text-slate-100">{me.previousScore}</dd></div>
        <div><dt className="text-[11px] text-slate-500 dark:text-slate-400">Meilleur mois</dt><dd className="mt-0.5 text-lg font-bold tabular-nums text-slate-900 dark:text-slate-100">{Math.max(me.bestPreviousScore, me.score)}</dd></div>
      </dl>
      <p className="mt-auto flex items-center gap-1 pt-4 text-xs text-slate-400 dark:text-slate-500"><ArrowUpRight size={12} aria-hidden />Votre rang n’est visible que par vous.</p>
    </section>
  );
}
