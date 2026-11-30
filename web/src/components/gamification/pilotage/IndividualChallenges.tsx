"use client";

import type { AdminChallenge } from '../../../lib/gamification-types';
import { challengeCompletion } from '../../../lib/league-pilotage';
import { PANEL, PanelHeading } from './parts';

const KIND: Record<string, string> = { WEEKLY: 'Chaque semaine', ONE_OFF: 'Une fois', PERSONAL: 'Personnel' };

/**
 * The individual challenges the league proposes to everyone — each with what it asks, how often, what it pays and how it is going: how many started, how many finished, and the
 * share of those who started who finished (which says whether the challenge is within reach, whatever the size of the organisation).
 */
export function IndividualChallenges({ challenges }: { challenges: AdminChallenge[] | undefined }) {
  return (
    <section aria-labelledby="pilot-challenges" className={PANEL}>
      <PanelHeading id="pilot-challenges" title="Défis individuels" description="Proposés à chaque collaborateur sur sa page Cyber League. Les chiffres comptent des personnes, depuis le lancement des défis." />
      {!challenges ? <div className="h-32 animate-pulse rounded-2xl bg-slate-100 motion-reduce:animate-none dark:bg-slate-800" /> : challenges.length === 0 ? <p className="rounded-2xl border border-dashed border-slate-300 p-6 text-center text-sm text-slate-700 dark:border-slate-700 dark:text-slate-300">Aucun défi actif.</p> : (
        <ul className="divide-y divide-slate-100 dark:divide-slate-800">
          {challenges.map((c) => {
            const done = challengeCompletion(c);
            return (
              <li key={c.slug} className="grid gap-x-8 gap-y-3 py-5 first:pt-0 last:pb-0 md:grid-cols-[minmax(0,1.5fr)_minmax(0,1fr)] md:items-center">
                <div className="min-w-0">
                  <p className="flex flex-wrap items-center gap-2">
                    <span className="text-base font-bold text-slate-950 dark:text-slate-100">{c.title}</span>
                    <span className="rounded-full bg-slate-100 px-2.5 py-0.5 text-xs font-semibold text-slate-700 dark:bg-slate-800 dark:text-slate-300">{KIND[c.kind] ?? 'Défi'}</span>
                    <span className="rounded-full bg-violet-100 px-2.5 py-0.5 text-xs font-bold tabular-nums text-violet-900 dark:bg-violet-500/20 dark:text-violet-200">+{c.xpReward} XP</span>
                  </p>
                  <p className="mt-1.5 text-sm leading-6 text-slate-700 dark:text-slate-300">{c.description}</p>
                </div>
                <div>
                  <dl className="flex gap-8 text-sm">
                    <div><dd className="text-2xl font-bold tabular-nums text-slate-950 dark:text-slate-100">{c.started}</dd><dt className="text-xs text-slate-600 dark:text-slate-400">ont commencé</dt></div>
                    <div><dd className="text-2xl font-bold tabular-nums text-emerald-700 dark:text-emerald-300">{c.completed}</dd><dt className="text-xs text-slate-600 dark:text-slate-400">ont terminé</dt></div>
                  </dl>
                  <div className="mt-2 h-2 overflow-hidden rounded-full bg-slate-100 dark:bg-slate-800" role="img" aria-label={done === null ? 'Personne n’a encore commencé' : `${done} % de ceux qui ont commencé ont terminé`}>
                    {done !== null && <div className="lx-bar h-full rounded-full bg-emerald-500" style={{ width: `${Math.max(done > 0 ? 2 : 0, done)}%` }} />}
                  </div>
                  <p className="mt-1 text-xs text-slate-600 dark:text-slate-400">{done === null ? 'Personne n’a encore commencé.' : `${done} % de ceux qui ont commencé l’ont terminé.`}</p>
                </div>
              </li>
            );
          })}
        </ul>
      )}
    </section>
  );
}
