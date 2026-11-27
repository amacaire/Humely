"use client";

import { ArrowDownRight, ArrowUpRight, Minus } from 'lucide-react';
import { LEVEL_BOUNDS, LEVEL_META, SUPPORT_META, type EmployeeProfile } from '../../../lib/risk';
import { assessedText, evolutionReading, needMeaning } from '../../../lib/risk-people';
import { ConfidenceMeter } from '../ConfidenceMeter';
import { PANEL } from '../risk-ui';
import { NeedDot } from '../people/need-style';

const ZONE_FILL: Record<string, string> = { VERY_LOW: 'bg-emerald-200 dark:bg-emerald-500/30', LOW: 'bg-sky-200 dark:bg-sky-500/30', MODERATE: 'bg-amber-200 dark:bg-amber-500/30', HIGH: 'bg-orange-200 dark:bg-orange-500/30', VERY_HIGH: 'bg-rose-200 dark:bg-rose-500/30' };
const TONE = { good: 'text-emerald-700 dark:text-emerald-300', bad: 'text-orange-700 dark:text-orange-300', neutral: 'text-slate-700 dark:text-slate-300' } as const;

/**
 * The index on its own 0–100 scale, drawn as the five levels the model really has (never invented thresholds): the pin is where the person stands now, the hollow mark
 * where they stood at the start of the compared window — so « 53 → 49, and lower is better » is seen before it is read.
 */
function LevelGauge({ score, previous }: { score: number; previous: number | null }) {
  const level = LEVEL_BOUNDS.find((b) => score >= b.from && score <= b.to);
  return (
    <div role="img" aria-label={`Indice ${score} sur 100${level ? `, niveau ${LEVEL_META[level.level].label.toLowerCase()}` : ''}${previous !== null ? `, il y a quelques semaines : ${previous}` : ''}. Plus l’indice est bas, mieux c’est.`}>
      <div className="relative mx-2.5">
        <div className="flex h-3 gap-0.5" aria-hidden>
          {LEVEL_BOUNDS.map((b) => <span key={b.level} className={`${ZONE_FILL[b.level]} first:rounded-l-full last:rounded-r-full`} style={{ width: `${b.to - b.from + 1}%` }} />)}
        </div>
        {previous !== null && previous !== score && (
          <>
            <span aria-hidden className="absolute top-1/2 h-0.5 -translate-y-1/2 bg-slate-400/70 dark:bg-slate-500" style={{ left: `${Math.min(previous, score)}%`, width: `${Math.abs(score - previous)}%` }} />
            <span aria-hidden className="absolute top-1/2 h-3 w-3 -translate-x-1/2 -translate-y-1/2 rounded-full border-2 border-slate-400 bg-white dark:bg-slate-900" style={{ left: `${previous}%` }} />
          </>
        )}
        <span aria-hidden className="absolute top-1/2 h-[18px] w-[18px] -translate-x-1/2 -translate-y-1/2 rounded-full border-[3px] border-white bg-slate-950 shadow-[0_1px_4px_rgba(15,23,42,0.35)] dark:border-slate-900 dark:bg-slate-100" style={{ left: `${score}%` }} />
      </div>
      <div className="relative mx-2.5 mt-2 flex text-[11px] leading-4 text-slate-600 dark:text-slate-400" aria-hidden>
        {LEVEL_BOUNDS.map((b) => (
          <span key={b.level} className="min-w-0 pr-1" style={{ width: `${b.to - b.from + 1}%` }}>
            <span className={`block break-words ${level?.level === b.level ? 'font-bold text-slate-950 dark:text-white' : 'font-medium'}`}>{LEVEL_META[b.level].label}</span>
            <span className="tabular-nums">{b.from}–{b.to}</span>
          </span>
        ))}
      </div>
    </div>
  );
}

function Fact({ label, children }: { label: string; children: React.ReactNode }) {
  return <div className="px-5 py-3.5"><dt className="text-xs font-medium text-slate-600 dark:text-slate-400">{label}</dt><dd className="mt-1">{children}</dd></div>;
}

/** B — the whole situation in a few seconds: how the person is supported, where the index stands and whether it is moving the right way, how far the figure can be trusted, how fresh it is. */
export function ReportSummary({ data }: { data: EmployeeProfile }) {
  const c = data.current;
  if (!c || c.score === null) return null;
  const need = data.support?.need ?? 'NOT_MEASURED';
  const fragile = c.reliability === 'LOW';
  const meaning = needMeaning(need, fragile);
  const evolution = evolutionReading({ score: c.score, evolution: c.evolution, trendChange: c.trendChange, trendWindowDays: c.trendWindowDays });
  const level = c.riskLevel ? LEVEL_META[c.riskLevel] : null;
  const Arrow = c.trendChange === null || c.trendChange === 0 ? Minus : c.trendChange < 0 ? ArrowDownRight : ArrowUpRight;

  return (
    <section aria-label="Synthèse individuelle" className={`${PANEL} grid lg:grid-cols-[minmax(0,1.35fr)_minmax(0,1fr)]`}>
      <div className="min-w-0 p-6 sm:p-7">
        <p className="flex items-center gap-2 text-sm font-bold text-slate-950 dark:text-slate-100"><NeedDot need={need} /><span className="sr-only">{SUPPORT_META[need].label} : </span>{meaning.headline}</p>
        <p className="mt-1 max-w-xl text-[13px] leading-6 text-slate-700 dark:text-slate-300">{meaning.detail}</p>

        <div className="mt-6 flex flex-wrap items-end gap-x-6 gap-y-3">
          <div>
            <p className="text-xs font-semibold uppercase tracking-[0.12em] text-slate-500 dark:text-slate-400">Indice de risque</p>
            <p className="mt-1 flex items-end gap-2"><span className="text-[4.25rem] font-bold leading-[0.9] tracking-tighter tabular-nums text-slate-950 dark:text-white">{c.score}</span><span className="pb-1 text-xl font-medium text-slate-500 dark:text-slate-400">/ 100</span></p>
          </div>
          <div className="pb-1">
            {level && <p className="flex items-center gap-2 text-sm font-semibold text-slate-900 dark:text-slate-100"><span aria-hidden className={`h-2.5 w-2.5 rounded-full ${level.bar}`} />Niveau {level.label.toLowerCase()}</p>}
            <p className="mt-0.5 text-xs text-slate-600 dark:text-slate-400">Plus l’indice est bas, mieux c’est.</p>
            <p className={`mt-2 flex items-center gap-1.5 text-sm font-semibold ${TONE[evolution.tone]}`}><Arrow size={15} aria-hidden />{evolution.label}{evolution.detail && <span className="font-medium text-slate-700 dark:text-slate-300"> · {evolution.detail}{c.previousScore !== null && evolution.comparable ? ` (${c.previousScore} → ${c.score})` : ''}</span>}</p>
            {evolution.comparable && c.trendChange !== null && c.trendChange !== 0 && <p className={`mt-0.5 pl-[21px] text-xs font-semibold ${c.trendChange < 0 ? 'text-emerald-700 dark:text-emerald-300' : 'text-orange-700 dark:text-orange-300'}`}>{c.trendChange < 0 ? 'Une baisse de l’indice est favorable.' : 'L’indice a augmenté : à surveiller.'}</p>}
          </div>
        </div>

        <div className="mt-6"><LevelGauge score={c.score} previous={evolution.comparable ? c.previousScore : null} /></div>
        {evolution.comparable && c.previousScore !== null && <p className="mt-3 flex flex-wrap items-center gap-x-4 gap-y-1 text-[11px] text-slate-600 dark:text-slate-400" aria-hidden><span className="inline-flex items-center gap-1.5"><span className="h-2.5 w-2.5 rounded-full bg-slate-950 dark:bg-slate-100" />Aujourd’hui : {c.score}</span><span className="inline-flex items-center gap-1.5"><span className="h-2.5 w-2.5 rounded-full border-2 border-slate-400" />Il y a {c.trendWindowDays} jours : {c.previousScore}</span></p>}
        {!evolution.comparable && <p className="mt-3 text-xs text-slate-600 dark:text-slate-400">Pas encore comparable : il manque une évaluation fiable à comparer. Ce n’est pas une absence de progrès.</p>}
      </div>

      <dl className="divide-y divide-slate-100 border-t border-slate-100 dark:divide-slate-800 dark:border-slate-800 lg:border-l lg:border-t-0">
        <Fact label="Fiabilité de l’évaluation">
          <ConfidenceMeter confidence={c.confidence} />
          <p className="mt-1.5 text-xs leading-5 text-slate-700 dark:text-slate-300">{fragile ? 'Encore fragile : peu de simulations reçues, à confirmer avec les prochaines.' : c.reliability === 'HIGH' ? 'Assez de simulations pour s’y fier.' : 'Exploitable, à consolider avec les prochaines simulations.'}</p>
          <p className="mt-1 text-[11px] leading-4 text-slate-600 dark:text-slate-400">Elle dit la solidité de la mesure, pas la performance de la personne.</p>
        </Fact>
        <Fact label="Dernière évaluation">
          <p className="text-[15px] font-semibold text-slate-950 dark:text-white">{assessedText(c.lastAssessmentAt).replace(/^Évaluée /, '').replace(/^./, (ch) => ch.toUpperCase())}</p>
          <p className="mt-0.5 text-xs text-slate-700 dark:text-slate-300">{c.exposureCount} simulation{c.exposureCount > 1 ? 's' : ''} reçue{c.exposureCount > 1 ? 's' : ''} au total</p>
        </Fact>
        <Fact label="Ce que ce bilan est">
          <p className="text-xs leading-5 text-slate-700 dark:text-slate-300">Des comportements observés en simulation et en formation, pour accompagner. Pas un jugement sur la personne, ses intentions ou ses compétences.</p>
        </Fact>
      </dl>
    </section>
  );
}
