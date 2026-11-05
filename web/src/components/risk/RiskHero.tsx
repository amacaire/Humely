"use client";

import { HelpCircle, Info } from 'lucide-react';
import { LEVEL_META, type Overview } from '../../lib/risk';
import { ConfidenceMeter } from './ConfidenceMeter';
import { RiskLevelBadge } from './RiskLevelBadge';
import { TrendIndicator } from './TrendIndicator';

/** Answers, in five seconds: where are we, is it moving, how sure are we. The number is never shown alone. */
/** `periodLabel`: the comparison window chosen on the page ("90 jours") — the change is always said with it. */
export function RiskHero({ overview, onExplain, periodLabel }: { overview: Overview; onExplain: () => void; periodLabel?: string }) {
  const hero = overview.hero;
  if (!hero) return null;
  const level = hero.riskLevel;
  const accent = level ? LEVEL_META[level].hex : '#94a3b8';
  const comparison = hero.changeVsPeriod ?? hero.change30d;
  const comparisonLabel = hero.changeVsPeriod !== null ? (periodLabel ? `en ${periodLabel}` : 'sur la période') : 'en 30 jours';

  return (
    <section className="rounded-2xl border border-slate-200/80 dark:border-slate-800 bg-white dark:bg-slate-900 p-6 shadow-[0_2px_10px_rgba(15,23,42,0.025)]" aria-label="Risque humain">
      <div className="flex flex-wrap items-start justify-between gap-6">
        <div>
          <div className="flex flex-wrap items-center gap-x-2 gap-y-1 text-xs font-medium text-slate-500 dark:text-slate-400">
            {overview.scope === 'GROUP' ? 'Risque humain du groupe' : 'Risque humain observé'}
            <button type="button" onClick={onExplain} className="inline-flex items-center gap-1 rounded-md px-1.5 py-0.5 font-semibold text-violet-700 outline-none hover:bg-violet-50 focus-visible:ring-2 focus-visible:ring-violet-400 dark:text-violet-300 dark:hover:bg-violet-500/10"><HelpCircle size={12} aria-hidden />Comment est calculé ce score ?</button>
          </div>
          <div className="mt-3 flex items-end gap-3">
            <span className="text-6xl font-bold leading-none tracking-tight text-slate-950 dark:text-slate-100" style={{ color: hero.score === null ? '#94a3b8' : undefined }}>{hero.score ?? '—'}</span>
            {hero.score !== null && <span className="pb-1.5 text-lg font-medium text-slate-400 dark:text-slate-500">/ 100</span>}
          </div>
          <div className="mt-3 flex flex-wrap items-center gap-3">
            <RiskLevelBadge level={level} dataState={hero.dataState} />
            {hero.score !== null && comparison !== null && Math.abs(comparison) >= 1 && (
              <span className={`text-sm font-semibold ${comparison < 0 ? 'text-emerald-600 dark:text-emerald-400' : 'text-rose-600 dark:text-rose-400'}`}>
                {comparison < 0 ? '↓' : '↑'} {Math.abs(comparison)} point{Math.abs(comparison) > 1 ? 's' : ''} {comparisonLabel}
              </span>
            )}
            {hero.trend === 'INSUFFICIENT_DATA'
              ? <span className="text-xs text-slate-500 dark:text-slate-400">Tendance sur 30 jours : pas encore mesurable</span>
              : <span className="inline-flex items-center gap-1 text-xs text-slate-500 dark:text-slate-400">Tendance sur 30 jours :<TrendIndicator trend={hero.trend} change={hero.change30d} /></span>}
          </div>
        </div>

        <div className="w-full space-y-3 rounded-xl bg-slate-50/70 p-4 sm:w-auto sm:min-w-[240px] dark:bg-slate-800/60">
          <div>
            <div className="text-xs font-medium text-slate-500 dark:text-slate-400">Confiance dans ce score</div>
            <div className="mt-1"><ConfidenceMeter confidence={hero.confidence} /></div>
          </div>
          <div className="flex justify-between gap-4 text-xs text-slate-500 dark:text-slate-400">
            <span>Employés mesurés</span>
            <span className="font-semibold tabular-nums text-slate-700 dark:text-slate-300">{hero.measured} / {hero.users}</span>
          </div>
          {hero.dataState === 'LOW_CONFIDENCE' && <p className="max-w-[260px] text-[11px] leading-4 text-amber-700 dark:text-amber-300">Première estimation, à interpréter avec prudence : elle se fiabilise avec de nouvelles simulations.</p>}
        </div>
      </div>

      <div className="mt-5 h-1.5 overflow-hidden rounded-full bg-slate-100 dark:bg-slate-800" aria-hidden>
        <div className="h-full rounded-full" style={{ width: `${hero.score ?? 0}%`, background: accent }} />
      </div>

      <p className="mt-4 flex items-start gap-2 text-sm leading-6 text-slate-600 dark:text-slate-400"><Info size={15} aria-hidden className="mt-1 shrink-0 text-violet-400" />{overview.executiveSummary}</p>
      {hero.score === 0 && <p className="mt-2 text-xs text-slate-500 dark:text-slate-400">Un score de 0 signifie qu’aucun comportement à risque n’a été observé — pas l’absence de risque.</p>}
    </section>
  );
}
