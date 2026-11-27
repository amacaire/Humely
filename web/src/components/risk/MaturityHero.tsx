"use client";

import { ArrowRight } from 'lucide-react';
import { BAND_META, EVOLUTION_META, MATURITY_THRESHOLDS, type MasteryBand, type Overview, type RiskPeriodKey } from '../../lib/risk';
import { PERIOD_LABEL, behaviorHighlights, clampPercent, evolutionReading, measuredText } from '../../lib/risk-dashboard';
import { PANEL, ProportionBar, ReliabilityMeter } from './risk-ui';

const ZONES: Array<{ band: MasteryBand; from: number; to: number; label: string; fill: string }> = [
  { band: 'REINFORCE', from: 0, to: MATURITY_THRESHOLDS.practice, label: 'À renforcer', fill: 'bg-orange-100 dark:bg-orange-500/20' },
  { band: 'PRACTICE', from: MATURITY_THRESHOLDS.practice, to: MATURITY_THRESHOLDS.solid, label: 'À pratiquer', fill: 'bg-amber-100 dark:bg-amber-500/20' },
  { band: 'SOLID', from: MATURITY_THRESHOLDS.solid, to: 100, label: 'Solide', fill: 'bg-emerald-100 dark:bg-emerald-500/20' },
];

const TONE = { good: 'text-emerald-700 dark:text-emerald-300', bad: 'text-orange-700 dark:text-orange-300', neutral: 'text-slate-600 dark:text-slate-300' } as const;

/**
 * The three bands drawn as what they are — three zones with their thresholds — and the maturity as a pin on them. When the evolution is comparable, a hollow mark
 * shows where the organisation stood at the start of the chosen period: the same figure as the sentence under the number, never a second one.
 */
export function Gauge({ value, previous, band, periodLabel, reference }: { value: number; previous: number | null; band: MasteryBand; periodLabel: string; /** A second reading to set the first against (the organisation, for a group): a tick on the same scale, named in the legend. */ reference?: { label: string; value: number } | null }) {
  const label = `Maturité ${value} sur 100, niveau ${BAND_META[band].label}${previous !== null ? ` ; il y a ${periodLabel} : ${previous}` : ''}${reference ? ` ; ${reference.label} : ${reference.value}` : ''}`;
  return (
    <div className="mt-7" role="img" aria-label={label}>
      <div className="relative mx-2.5">
        <div className="flex h-3 gap-0.5" aria-hidden>
          {ZONES.map((z) => <span key={z.band} className={`${z.fill} first:rounded-l-full last:rounded-r-full`} style={{ width: `${z.to - z.from}%` }} />)}
        </div>
        {previous !== null && (
          <>
            <span aria-hidden className="absolute top-1/2 h-0.5 -translate-y-1/2 bg-slate-400/70 dark:bg-slate-500" style={{ left: `${clampPercent(Math.min(previous, value))}%`, width: `${Math.abs(clampPercent(value) - clampPercent(previous))}%` }} />
            <span aria-hidden className="absolute top-1/2 h-3 w-3 -translate-x-1/2 -translate-y-1/2 rounded-full border-2 border-slate-400 bg-white dark:border-slate-400 dark:bg-slate-900" style={{ left: `${clampPercent(previous)}%` }} />
          </>
        )}
        {reference && <span aria-hidden className="absolute top-1/2 h-6 w-0.5 -translate-x-1/2 -translate-y-1/2 rounded-full bg-slate-500 dark:bg-slate-400" style={{ left: `${clampPercent(reference.value)}%` }} />}
        <span aria-hidden className="absolute top-1/2 h-[18px] w-[18px] -translate-x-1/2 -translate-y-1/2 rounded-full border-[3px] border-white bg-slate-950 shadow-[0_1px_4px_rgba(15,23,42,0.35)] dark:border-slate-900 dark:bg-slate-100" style={{ left: `${clampPercent(value)}%` }} />
      </div>
      <div className="relative mx-2.5 mt-2 flex text-[11px] leading-4 text-slate-500 dark:text-slate-400" aria-hidden>
        {ZONES.map((z) => (
          <span key={z.band} className="min-w-0 pr-1" style={{ width: `${z.to - z.from}%` }}>
            <span className="block truncate font-semibold text-slate-600 dark:text-slate-300">{z.label}</span>
            <span className="tabular-nums">{z.from}–{z.to === 100 ? 100 : z.to - 1}</span>
          </span>
        ))}
      </div>
      {(previous !== null || reference) && (
        <p className="mt-2.5 flex flex-wrap items-center gap-x-4 gap-y-1 text-[11px] text-slate-500 dark:text-slate-400" aria-hidden>
          <span className="inline-flex items-center gap-1.5"><span className="h-2.5 w-2.5 rounded-full bg-slate-950 dark:bg-slate-100" />Aujourd’hui : {value}</span>
          {previous !== null && <span className="inline-flex items-center gap-1.5"><span className="h-2.5 w-2.5 rounded-full border-2 border-slate-400" />Il y a {periodLabel} : {previous}</span>}
          {reference && <span className="inline-flex items-center gap-1.5"><span className="h-3.5 w-0.5 rounded-full bg-slate-500 dark:bg-slate-400" />{reference.label} : {reference.value}</span>}
        </p>
      )}
    </div>
  );
}

export function Fact({ label, children }: { label: string; children: React.ReactNode }) {
  return (
    <div className="px-5 py-3.5">
      <dt className="text-xs font-medium text-slate-500 dark:text-slate-400">{label}</dt>
      <dd className="mt-1">{children}</dd>
    </div>
  );
}

/** A — where are we: the maturity, its band, how it moved over the chosen period, and the four facts that frame it (who is measured, how reliable, what to reinforce first, what is most advanced). */
export function MaturityHero({ overview, period }: { overview: Overview; period: RiskPeriodKey }) {
  const maturity = overview.maturity;
  if (!maturity) return null;
  const band = BAND_META[maturity.band];
  const BandIcon = band.icon;
  const periodLabel = PERIOD_LABEL[period];
  const evolution = evolutionReading(maturity, period);
  const tone = EVOLUTION_META[maturity.evolution].tone;
  const highlights = behaviorHighlights(overview.behaviors);
  const minGroupSize = overview.minGroupSize ?? 5;
  const { coverage } = overview;
  const group = overview.scope === 'GROUP';

  return (
    <section aria-label="Maturité cyber humaine" className={`${PANEL} grid lg:grid-cols-[minmax(0,1fr)_300px]`}>
      <div className="min-w-0 p-6 sm:p-7">
        <p className="text-xs font-semibold uppercase tracking-[0.12em] text-slate-500 dark:text-slate-400">{group ? 'Maturité cyber humaine du groupe' : 'Maturité cyber humaine'}</p>
        <div className="mt-3 flex flex-wrap items-center gap-x-5 gap-y-3">
          <p className="flex items-end gap-2">
            <span className="text-[4.5rem] font-bold leading-[0.9] tracking-tighter tabular-nums text-slate-950 dark:text-white">{maturity.value}</span>
            <span className="pb-1 text-xl font-medium text-slate-500 dark:text-slate-400">/ 100</span>
          </p>
          <span className={`inline-flex items-center gap-1.5 rounded-full px-3.5 py-1.5 text-sm font-bold ring-1 ring-inset ${band.chip}`}><BandIcon size={16} aria-hidden />{band.label}</span>
        </div>

        <p className={`mt-4 text-sm leading-6 ${TONE[tone]}`}>
          <span className="font-semibold"><span aria-hidden>{EVOLUTION_META[maturity.evolution].symbol}</span> {evolution.headline}</span>
          <span className={evolution.comparable ? 'text-slate-600 dark:text-slate-300' : 'text-slate-500 dark:text-slate-400'}> · {evolution.detail}</span>
        </p>

        <Gauge value={maturity.value} previous={evolution.previous} band={maturity.band} periodLabel={periodLabel} />
      </div>

      <dl className="divide-y divide-slate-100 border-t border-slate-100 dark:divide-slate-800 dark:border-slate-800 lg:border-l lg:border-t-0">
        <Fact label="Personnes mesurées">
          <p className="flex items-baseline justify-between gap-2 text-sm"><span className="text-base font-semibold tabular-nums text-slate-950 dark:text-slate-100">{coverage.measured === null ? `< ${minGroupSize}` : `${coverage.measured} sur ${coverage.total}`}</span>{coverage.percent !== null && <span className="text-xs tabular-nums text-slate-500 dark:text-slate-400">{coverage.percent} %</span>}</p>
          <div className="mt-2"><ProportionBar part={coverage.measured} total={coverage.total} label={measuredText(coverage, minGroupSize)} /></div>
        </Fact>
        <Fact label="Fiabilité de la mesure">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <ReliabilityMeter level={maturity.reliability.level} />
            {overview.behaviors && <a href="#qualite-mesure" className="inline-flex items-center gap-1 text-xs font-semibold text-violet-700 outline-none hover:underline focus-visible:ring-2 focus-visible:ring-violet-400 dark:text-violet-300">Pourquoi<ArrowRight size={11} aria-hidden /></a>}
          </div>
        </Fact>
        {overview.behaviors && (
          <>
            <Fact label="À renforcer en priorité">
              {highlights.toReinforce ? (
                <a href="#comportements" className="group flex items-baseline justify-between gap-2 outline-none focus-visible:ring-2 focus-visible:ring-violet-400">
                  <span className="text-sm font-semibold text-slate-950 group-hover:underline dark:text-slate-100">{highlights.toReinforce.label}</span>
                  <span className="shrink-0 text-xs tabular-nums text-slate-500 dark:text-slate-400">{highlights.toReinforce.mastery} / 100</span>
                </a>
              ) : (
                <p className="text-sm text-slate-600 dark:text-slate-300">{highlights.measuredCount === 0 ? 'Aucun comportement mesuré pour l’instant.' : 'Aucun : tout ce qui est mesuré est solide.'}</p>
              )}
            </Fact>
            {highlights.strongest && (
              <Fact label="Le plus avancé">
                <p className="flex items-baseline justify-between gap-2"><span className="text-sm font-semibold text-slate-950 dark:text-slate-100">{highlights.strongest.label}</span><span className="shrink-0 text-xs tabular-nums text-slate-500 dark:text-slate-400">{highlights.strongest.mastery} / 100</span></p>
              </Fact>
            )}
          </>
        )}
      </dl>
    </section>
  );
}
