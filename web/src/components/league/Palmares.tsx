"use client";

import { Award, Rocket } from 'lucide-react';
import { useState } from 'react';
import type { EnabledHub, PalmaresEntry } from '../../lib/gamification-types';
import { ordinalFr } from '../../lib/league-format';
import { palmaresSeasons, selectedPalmares } from '../../lib/league-season';
import { CyberMonthMedal } from './CyberMonthMedal';
import { PersonAvatar } from './PersonAvatar';
import { Eyebrow, SURFACE } from './league-ui';

const capitalise = (s: string) => s.charAt(0).toUpperCase() + s.slice(1);

function Line({ entry, rank, titled }: { entry: PalmaresEntry; rank: number; titled?: boolean }) {
  const first = rank === 1;
  return (
    <li className={`flex items-center gap-3 rounded-xl px-3 py-2.5 ${first ? 'bg-amber-50/70 dark:bg-amber-500/10' : ''}`}>
      <span className="w-7 text-center text-xs font-bold tabular-nums text-slate-600 dark:text-slate-400">{ordinalFr(rank)}</span>
      {first && titled ? <CyberMonthMedal size="sm" decorative /> : <PersonAvatar label={entry.label} initials={entry.initials} avatarUrl={entry.avatarUrl} levelIcon={entry.levelIcon} size={first ? 'md' : 'sm'} ring={entry.you ? 'you' : undefined} />}
      <span className="min-w-0 flex-1">
        <span className={`block truncate text-sm ${first ? 'font-bold' : 'font-semibold'} ${entry.you ? 'text-violet-700 dark:text-violet-300' : 'text-slate-950 dark:text-slate-100'}`}>{entry.label}{entry.you ? ' (vous)' : ''}</span>
        <span className="block truncate text-[11px] text-slate-600 dark:text-slate-400">Niveau {entry.level} · {entry.levelName}</span>
      </span>
      <span className="text-sm font-bold tabular-nums text-slate-900 dark:text-slate-100">{entry.score}<span className="ml-1 text-[11px] font-medium text-slate-500 dark:text-slate-400">pts</span></span>
    </li>
  );
}

/** The past seasons, one at a time: pick a month, read its podium. Newest first, nothing but the months that actually had a podium. */
export function Palmares({ hub }: { hub: EnabledHub }) {
  const list = palmaresSeasons(hub.palmares);
  const [picked, setPicked] = useState<string | null>(null);
  const current = selectedPalmares(list, picked);
  return (
    <section aria-labelledby="league-palmares" className={`${SURFACE} p-5 sm:p-6`}>
      <Eyebrow className="flex items-center gap-2"><Award size={13} aria-hidden />Palmarès</Eyebrow>
      <h2 id="league-palmares" className="mt-1 text-xl font-bold tracking-tight text-slate-950 dark:text-slate-100">Les saisons passées</h2>
      {!current ? (
        <p className="mt-3 text-sm leading-6 text-slate-700 dark:text-slate-300">Le premier palmarès sera publié à la clôture de {hub.season.label}. Les podiums des mois passés resteront consultables ici.</p>
      ) : (
        <>
          <div role="group" aria-label="Choisir une saison" className="-mx-1 mt-4 flex gap-1.5 overflow-x-auto px-1 pb-1">
            {list.map((s) => (
              <button key={s.key} type="button" aria-pressed={current.key === s.key} onClick={() => setPicked(s.key)} className={`min-h-9 shrink-0 rounded-full border px-3.5 text-xs font-semibold outline-offset-2 focus-visible:outline-2 focus-visible:outline-violet-500 ${current.key === s.key ? 'border-[#4F39F6] bg-[#4F39F6] text-white' : 'border-slate-200 text-slate-700 hover:border-violet-300 dark:border-slate-700 dark:text-slate-300 dark:hover:border-violet-500'}`}>{capitalise(s.label)}</button>
            ))}
          </div>
          <div key={current.key} className="lx-rise mt-3">
            <p className="text-xs text-slate-600 dark:text-slate-400">{current.participants} {current.participants > 1 ? 'participants' : 'participant'}{current.titleAwarded ? ' · titre décerné' : ' · titre non décerné'}</p>
            <ol aria-label={`Podium ${current.label}`} className="mt-2 space-y-1">
              {current.podium.map((e) => <Line key={e.rank} entry={e} rank={e.rank} titled={current.titleAwarded} />)}
            </ol>
            {current.rising && (
              <p className="mt-3 flex items-center gap-2 rounded-xl bg-emerald-50 px-3 py-2.5 text-xs text-emerald-900 dark:bg-emerald-500/10 dark:text-emerald-200"><Rocket size={14} aria-hidden className="shrink-0" /><span><span className="font-semibold">Plus belle progression : </span>{current.rising.label}{current.rising.you ? ' (vous)' : ''} · {current.rising.score} pts</span></p>
            )}
          </div>
        </>
      )}
    </section>
  );
}
