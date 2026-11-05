"use client";

import { Rocket } from 'lucide-react';
import type { EnabledHub } from '../../lib/gamification-types';
import { PersonAvatar } from './PersonAvatar';

/** "Plus belle progression": the way in for everyone who will not win on volume — awarded outside the podium, on the gain over last month. */
export function RisingCard({ hub }: { hub: EnabledHub }) {
  const row = hub.rising;
  return (
    <section aria-labelledby="league-rising" className="rounded-3xl border border-emerald-200 bg-gradient-to-br from-emerald-50 to-white p-5 sm:p-6 dark:border-emerald-900/70 dark:from-emerald-950/40 dark:to-slate-900">
      <p className="flex items-center gap-2 text-[11px] font-bold uppercase tracking-[0.16em] text-emerald-700 dark:text-emerald-300"><Rocket size={13} aria-hidden />Plus belle progression</p>
      <h2 id="league-rising" className="sr-only">Plus belle progression de {hub.season.label}</h2>
      {row ? (
        <div className="mt-3 flex items-center gap-3">
          <PersonAvatar label={row.label} initials={row.initials} avatarUrl={row.avatarUrl} levelIcon={row.levelIcon} size="lg" ring={row.you ? 'you' : undefined} />
          <div className="min-w-0">
            <p className="truncate text-base font-bold text-slate-950 dark:text-slate-100">{row.label}{row.you && <span className="ml-1.5 rounded-full bg-violet-600 px-2 py-0.5 align-middle text-[10px] font-bold uppercase text-white">Vous</span>}</p>
            <p className="text-sm font-semibold text-emerald-700 dark:text-emerald-400">+{row.delta} pts vs {hub.season.previousLabel}</p>
            <p className="text-xs text-slate-500 dark:text-slate-400">{row.previousScore} → {row.score} pts</p>
          </div>
        </div>
      ) : (
        <p className="mt-3 text-sm leading-6 text-slate-600 dark:text-slate-400">Décernée à la personne, hors podium, qui gagne le plus de points par rapport à {hub.season.previousLabel} (au moins {hub.ruleSummary.risingMinScore} points chaque mois). Elle peut être vous.</p>
      )}
    </section>
  );
}
