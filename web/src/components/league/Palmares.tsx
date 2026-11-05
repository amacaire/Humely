"use client";

import { Award } from 'lucide-react';
import type { EnabledHub, PalmaresEntry } from '../../lib/gamification-types';
import { CyberMonthMedal } from './CyberMonthMedal';
import { PersonAvatar } from './PersonAvatar';

const capitalise = (s: string) => s.charAt(0).toUpperCase() + s.slice(1);

function Runner({ entry, rank }: { entry: PalmaresEntry; rank: number }) {
  return <span className={`inline-flex items-center gap-1.5 text-xs ${entry.you ? 'font-bold text-violet-700 dark:text-violet-300' : 'text-slate-600 dark:text-slate-400'}`}><span className="font-semibold text-slate-400 dark:text-slate-500">{rank === 2 ? '2e' : '3e'}</span>{entry.avatarUrl && <PersonAvatar label={entry.label} initials={null} levelIcon={entry.levelIcon} avatarUrl={entry.avatarUrl} size="sm" />}{entry.label}{entry.you ? ' (vous)' : ''}<span className="tabular-nums text-slate-400 dark:text-slate-500">· {entry.score}</span></span>;
}

/** Closed seasons, newest first: who took the title and the podium. Fixed once the month is closed. */
export function Palmares({ hub }: { hub: EnabledHub }) {
  const list = hub.palmares.filter((season) => season.podium.length > 0);
  return (
    <section aria-labelledby="league-palmares" className="rounded-3xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-5 sm:p-6">
      <h2 id="league-palmares" className="flex items-center gap-2 text-lg font-bold text-slate-950 dark:text-slate-100"><Award size={18} aria-hidden className="text-amber-600" />Palmarès</h2>
      {list.length === 0 ? (
        <p className="mt-3 rounded-2xl border border-dashed border-slate-200 dark:border-slate-800 p-5 text-sm leading-6 text-slate-500 dark:text-slate-400">Le premier palmarès sera publié à la clôture de {hub.season.label}. Les podiums des mois passés resteront consultables ici.</p>
      ) : (
        <ol className="mt-3 divide-y divide-slate-100 dark:divide-slate-800">
          {list.map((season) => {
            const [first, second, third] = [season.podium.find((p) => p.rank === 1), season.podium.find((p) => p.rank === 2), season.podium.find((p) => p.rank === 3)];
            return (
              <li key={season.key} className="py-3">
                <div className="flex items-center gap-3">
                  {first && (season.titleAwarded ? <CyberMonthMedal size="sm" decorative /> : <PersonAvatar label={first.label} initials={first.initials} avatarUrl={first.avatarUrl} levelIcon={first.levelIcon} size="md" />)}
                  <div className="min-w-0 flex-1">
                    <p className="text-[11px] font-bold uppercase tracking-wider text-slate-400 dark:text-slate-500">{capitalise(season.label)}</p>
                    {first ? <p className={`truncate text-sm font-bold ${first.you ? 'text-violet-700 dark:text-violet-300' : 'text-slate-950 dark:text-slate-100'}`}>{first.label}{first.you ? ' (vous)' : ''}<span className="ml-2 text-xs font-semibold tabular-nums text-slate-500 dark:text-slate-400">{first.score} pts</span></p> : null}
                    {!season.titleAwarded && <p className="text-[11px] text-slate-400 dark:text-slate-500">Titre non décerné · {season.participants} participant{season.participants > 1 ? 's' : ''}</p>}
                  </div>
                </div>
                {(second || third) && <p className="mt-1.5 flex flex-wrap gap-x-4 gap-y-0.5 pl-0 sm:pl-[52px]">{second && <Runner entry={second} rank={2} />}{third && <Runner entry={third} rank={3} />}</p>}
              </li>
            );
          })}
        </ol>
      )}
    </section>
  );
}
