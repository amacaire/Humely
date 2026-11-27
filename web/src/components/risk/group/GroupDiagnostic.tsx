"use client";

import { ArrowRight, Info } from 'lucide-react';
import { BAND_META, EVOLUTION_META, type Overview, type RiskPeriodKey } from '../../../lib/risk';
import { PERIOD_LABEL, evolutionReading, measuredText } from '../../../lib/risk-dashboard';
import { groupDiagnosis } from '../../../lib/risk-group';
import { Fact, Gauge } from '../MaturityHero';
import { PANEL, ProportionBar, ReliabilityMeter } from '../risk-ui';

const TONE = { good: 'text-emerald-700 dark:text-emerald-300', bad: 'text-orange-700 dark:text-orange-300', neutral: 'text-slate-700 dark:text-slate-200' } as const;

/**
 * A — the diagnosis of the group, before anything else: the maturity and its band, what it means in two sentences, how it moved (or why it cannot be said), who is
 * measured and how far the measure can be trusted. The reliability is here, not at the bottom: a score is never read without it.
 */
export function GroupDiagnostic({ overview, period, organizationMaturity }: { overview: Overview; period: RiskPeriodKey; /** The organisation's maturity, to set the group against it; null when it may not be shown. */ organizationMaturity: number | null }) {
  const maturity = overview.maturity;
  if (!maturity) return null;
  const band = BAND_META[maturity.band];
  const BandIcon = band.icon;
  const minGroupSize = overview.minGroupSize ?? 5;
  const periodLabel = PERIOD_LABEL[period];
  const evolution = evolutionReading(maturity, period);
  const meta = EVOLUTION_META[maturity.evolution];
  const diagnosis = groupDiagnosis({ maturity, behaviors: overview.behaviors, minGroupSize });
  const { coverage } = overview;

  return (
    <section aria-label="Diagnostic du groupe" className={`${PANEL} grid lg:grid-cols-[minmax(0,1fr)_320px]`}>
      <div className="min-w-0 p-6 sm:p-8">
        <div className="flex flex-wrap items-center gap-x-5 gap-y-3">
          <p className="flex items-end gap-2" aria-label={`Maturité ${maturity.value} sur 100`}>
            <span className="text-[4.5rem] font-bold leading-[0.9] tracking-tighter tabular-nums text-slate-950 dark:text-white">{maturity.value}</span>
            <span className="pb-1 text-xl font-medium text-slate-500 dark:text-slate-400">/ 100</span>
          </p>
          <span className={`inline-flex items-center gap-1.5 rounded-full px-3.5 py-1.5 text-sm font-bold ring-1 ring-inset ${band.chip}`}><BandIcon size={16} aria-hidden />{band.label}</span>
        </div>

        <p className="mt-5 max-w-2xl text-[15px] leading-6 text-slate-800 dark:text-slate-200">{diagnosis.lead}</p>
        {diagnosis.caution && (
          <p className="mt-3 flex max-w-2xl items-start gap-2 rounded-xl bg-violet-50 px-3.5 py-2.5 text-[13px] leading-5 text-violet-900 dark:bg-violet-500/10 dark:text-violet-200"><Info size={15} aria-hidden className="mt-0.5 shrink-0" />{diagnosis.caution}</p>
        )}

        <Gauge value={maturity.value} previous={evolution.previous} band={maturity.band} periodLabel={periodLabel} reference={organizationMaturity === null ? null : { label: 'Organisation', value: organizationMaturity }} />
      </div>

      <dl className="divide-y divide-slate-100 border-t border-slate-100 dark:divide-slate-800 dark:border-slate-800 lg:border-l lg:border-t-0">
        <Fact label={`Évolution sur ${periodLabel}`}>
          <p className={`text-sm font-semibold ${TONE[meta.tone]}`}><span aria-hidden>{meta.symbol}</span> {evolution.headline}</p>
          <p className="mt-1 text-xs leading-5 text-slate-600 dark:text-slate-400">{evolution.detail}</p>
        </Fact>
        <Fact label="Personnes mesurées">
          <p className="flex items-baseline justify-between gap-2"><span className="text-base font-semibold tabular-nums text-slate-950 dark:text-slate-100">{coverage.measured === null ? `< ${minGroupSize}` : `${coverage.measured} sur ${coverage.total}`}</span>{coverage.percent !== null && <span className="text-xs tabular-nums text-slate-500 dark:text-slate-400">{coverage.percent} %</span>}</p>
          <div className="mt-2"><ProportionBar part={coverage.measured} total={coverage.total} label={measuredText(coverage, minGroupSize)} /></div>
        </Fact>
        <Fact label="Fiabilité de la mesure">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <ReliabilityMeter level={maturity.reliability.level} />
            <a href="#qualite-mesure" className="inline-flex min-h-9 items-center gap-1 text-xs font-semibold text-violet-700 outline-none hover:underline focus-visible:ring-2 focus-visible:ring-violet-400 dark:text-violet-300">Pourquoi<ArrowRight size={11} aria-hidden /></a>
          </div>
          {diagnosis.withheld && <p className="mt-2 text-xs leading-5 text-slate-600 dark:text-slate-400">{diagnosis.withheld}</p>}
        </Fact>
      </dl>
    </section>
  );
}
