"use client";

import { GraduationCap, ShieldCheck, Sparkles, Users, type LucideIcon } from 'lucide-react';
import type { Overview } from '../../../lib/gamification-types';
import { indicatorsOf, type Indicator, type IndicatorKey } from '../../../lib/league-pilotage';
import { MovePill } from './parts';

type On = Extract<Overview, { enabled: true }>;

const META: Record<IndicatorKey, { label: string; icon: LucideIcon; bar: string; tile: string }> = {
  participation: { label: 'Participation', icon: Users, bar: 'bg-[#4F39F6]', tile: 'bg-violet-50 text-violet-700 dark:bg-violet-500/15 dark:text-violet-300' },
  training: { label: 'Formations terminées', icon: GraduationCap, bar: 'bg-sky-500', tile: 'bg-sky-50 text-sky-700 dark:bg-sky-500/15 dark:text-sky-300' },
  reports: { label: 'Signalements', icon: ShieldCheck, bar: 'bg-emerald-500', tile: 'bg-emerald-50 text-emerald-700 dark:bg-emerald-500/15 dark:text-emerald-300' },
  xp: { label: 'XP gagnés', icon: Sparkles, bar: 'bg-amber-500', tile: 'bg-amber-50 text-amber-700 dark:bg-amber-500/15 dark:text-amber-300' },
};

function Card({ ind, featured }: { ind: Indicator; featured?: boolean }) {
  const m = META[ind.key];
  const Icon = m.icon;
  const isPercent = ind.key !== 'xp';
  return (
    <article aria-label={m.label} className={`flex flex-col rounded-2xl border border-slate-200 bg-white p-5 dark:border-slate-800 dark:bg-slate-900 ${featured ? 'sm:p-7' : ''}`}>
      <h4 className="flex items-center gap-2 text-sm font-semibold text-slate-800 dark:text-slate-200"><span className={`flex h-8 w-8 items-center justify-center rounded-lg ${m.tile}`}><Icon size={16} aria-hidden /></span>{m.label}</h4>
      <p className={`mt-4 font-bold tabular-nums leading-none tracking-tight text-slate-950 dark:text-slate-50 ${featured ? 'text-6xl' : 'text-4xl'}`}>
        {ind.value === null ? '—' : isPercent ? <>{ind.value}<span className={featured ? 'text-3xl' : 'text-2xl'}>&nbsp;%</span></> : ind.value.toLocaleString('fr-FR')}
      </p>
      <p className="mt-3 text-sm leading-6 text-slate-700 dark:text-slate-300">{ind.context}</p>
      {isPercent && ind.value !== null && (
        <div className="mt-3 h-2 overflow-hidden rounded-full bg-slate-100 dark:bg-slate-800" role="img" aria-label={`${ind.value} % sur une échelle de 0 à 100 %`}>
          <div className={`lx-bar h-full rounded-full ${m.bar}`} style={{ width: `${Math.max(ind.count ? 1.5 : 0, Math.min(100, ind.value))}%` }} />
        </div>
      )}
      <div className="mt-auto pt-4">
        {ind.move ? (
          <>
            <MovePill move={ind.move} />
            {ind.move.previous !== null && <p className="mt-1.5 text-xs text-slate-600 dark:text-slate-400">Période précédente, au même moment : {ind.move.previous.toLocaleString('fr-FR')}{ind.move.unit === '%' ? ' XP' : ' %'}</p>}
          </>
        ) : <p className="text-xs leading-5 text-slate-600 dark:text-slate-400">Pas de comparaison : {ind.moveMissing?.charAt(0).toLowerCase()}{ind.moveMissing?.slice(1)}</p>}
      </div>
    </article>
  );
}

/**
 * The four figures that answer « does the Cyber League live? », in the order of the questions: who takes part (the large one), do they train, do they report, how much do they
 * earn. Each says what it counts, with its denominator, and how it moved against the previous period at the same point — green or red only when the gap is readable.
 */
export function EngagementIndicators({ overview }: { overview: On }) {
  const [participation, ...others] = indicatorsOf(overview);
  return (
    <div className="grid gap-4 lg:grid-cols-5">
      <div className="lg:col-span-2 lg:row-span-1"><Card ind={participation} featured /></div>
      <div className="grid gap-4 sm:grid-cols-3 lg:col-span-3">{others.map((i) => <Card key={i.key} ind={i} />)}</div>
    </div>
  );
}
