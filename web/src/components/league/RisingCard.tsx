"use client";

import { Rocket } from 'lucide-react';
import type { EnabledHub } from '../../lib/gamification-types';
import { PersonAvatar } from './PersonAvatar';
import { Eyebrow, SURFACE } from './league-ui';

/**
 * « Plus belle progression » — a distinction of its own, outside the podium: it rewards the biggest gain over last month, so that everyone can aim at it whatever their volume.
 * With a winner it shows who, how much they gained and the two months side by side; without one it says plainly what is required instead of leaving a hole.
 */
export function RisingCard({ hub }: { hub: EnabledHub }) {
  const row = hub.rising;
  const min = hub.ruleSummary.risingMinScore;
  const max = row ? Math.max(row.score, row.previousScore, 1) : 1;
  return (
    <section aria-labelledby="league-rising" className={`${SURFACE} relative overflow-hidden p-5 sm:p-6`}>
      <span aria-hidden className="absolute inset-y-0 left-0 w-1 bg-emerald-500" />
      <Eyebrow className="flex items-center gap-2 !text-emerald-700 dark:!text-emerald-300"><Rocket size={13} aria-hidden />Plus belle progression</Eyebrow>
      <h2 id="league-rising" className="sr-only">Plus belle progression de {hub.season.label}</h2>
      {row ? (
        <div className="mt-4">
          <div className="flex items-center gap-4">
            <PersonAvatar label={row.label} initials={row.initials} avatarUrl={row.avatarUrl} levelIcon={row.levelIcon} size="lg" ring={row.you ? 'you' : undefined} />
            <div className="min-w-0 flex-1">
              <p className="truncate text-base font-bold text-slate-950 dark:text-slate-100">{row.label}{row.you && <span className="ml-1.5 rounded-full bg-violet-600 px-2 py-0.5 align-middle text-[10px] font-bold uppercase text-white">Vous</span>}</p>
              <p className="text-xs text-slate-600 dark:text-slate-400">Niveau {row.level} · {row.levelName}</p>
            </div>
            <p className="text-right"><span className="block text-3xl font-bold tabular-nums leading-none text-emerald-700 dark:text-emerald-300">+{row.delta}</span><span className="text-xs font-semibold text-slate-600 dark:text-slate-400">points</span></p>
          </div>
          <dl className="mt-5 space-y-2.5 text-xs">
            {[[hub.season.previousLabel, row.previousScore, 'bg-slate-300 dark:bg-slate-600'], [hub.season.label, row.score, 'bg-emerald-500']].map(([label, value, color]) => (
              <div key={String(label)} className="grid grid-cols-[6.5rem_1fr_2.5rem] items-center gap-3">
                <dt className="truncate capitalize text-slate-600 dark:text-slate-400">{label}</dt>
                <dd className="h-2 overflow-hidden rounded-full bg-slate-100 dark:bg-slate-800"><span className={`lx-bar block h-full rounded-full ${color}`} style={{ width: `${Math.max(2, (Number(value) / max) * 100)}%` }} /></dd>
                <dd className="text-right font-bold tabular-nums text-slate-900 dark:text-slate-100">{value}</dd>
              </div>
            ))}
          </dl>
          <p className="mt-4 text-xs leading-5 text-slate-600 dark:text-slate-400">Le plus fort gain de points par rapport à {hub.season.previousLabel}, hors podium.</p>
        </div>
      ) : (
        <div className="mt-3">
          <p className="text-base font-bold text-slate-950 dark:text-slate-100">Pas encore décernée</p>
          <ul className="mt-2 space-y-1 text-sm leading-6 text-slate-700 dark:text-slate-300">
            <li>Elle revient à la personne qui gagne le plus de points par rapport à {hub.season.previousLabel}.</li>
            <li>Hors podium, avec au moins {min} points chaque mois.</li>
          </ul>
          <p className="mt-2 text-xs text-slate-600 dark:text-slate-400">Elle peut être vous.</p>
        </div>
      )}
    </section>
  );
}
