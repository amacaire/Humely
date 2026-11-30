"use client";

import { CARD, SectionHeading } from '../campaign-report/parts';
import { MaturityChart } from '../risk/MaturityChart';
import { FIGURE_TONE, Movement, Unavailable, missingReason } from './parts';
import { pct } from '../simulation-results/parts';
import { BAND_META, EVOLUTION_META, type Overview as RiskOverview, type RiskPeriodKey } from '../../lib/risk';
import { academyReading, type AcademyPosture, type Delta } from '../../lib/posture';
import { buildCards } from '../../lib/simulation-results';
import type { ReportOverview } from '../../lib/report-overview';
import { useT } from '../../lib/i18n';
import type { Source } from './use-posture-data';

type Row = { id: string; label: string; now: string; before: string | null; delta: Delta | null; note?: string; /** How good the current figure is for the organisation. */ tone: keyof typeof FIGURE_TONE };

/**
 * « Ce qui a changé » — the maturity curve, then each module's figure against the equally long period before it. One reading per row: the figure now, the figure
 * then, and a movement that is called an improvement or a worsening ONLY when it is significant (see lib/posture.ts). A row with nothing to compare says why.
 */
export function PostureEvolution({ period, risk, simulation, academy }: { period: RiskPeriodKey; risk: Source<RiskOverview>; simulation: Source<ReportOverview>; academy: Source<AcademyPosture> }) {
  const t = useT();
  const rows: Row[] = [];
  const maturity = risk.data?.maturity;
  if (maturity) {
    const evolution = EVOLUTION_META[maturity.evolution];
    rows.push({ id: 'maturity', label: t('Maturité'), now: `${maturity.value}/100`, before: maturity.change !== null ? `${maturity.value - maturity.change}/100` : null,
      delta: maturity.change !== null ? { points: maturity.change, direction: maturity.change === 0 ? 'flat' : maturity.change > 0 ? 'up' : 'down', significant: maturity.evolution !== 'STEADY' && maturity.evolution !== 'INSUFFICIENT_DATA', verdict: maturity.evolution === 'IMPROVING' ? 'better' : maturity.evolution === 'DECLINING' ? 'worse' : 'neutral' } : null,
      note: maturity.change === null ? maturity.evolutionLabel : evolution.label, tone: maturity.band === 'SOLID' ? 'good' : maturity.band === 'PRACTICE' ? 'watch' : maturity.band === 'REINFORCE' ? 'alert' : 'neutral' });
  }
  const sim = simulation.data;
  if (sim && sim.hasData && !sim.privacy?.suppressedGroup) {
    for (const c of buildCards(sim)) {
      if (c.key === 'score' || c.value === null) continue;
      rows.push({ id: c.key, label: c.key === 'click' ? t('Taux de clic') : c.key === 'report' ? t('Taux de signalement') : t('Saisie d’identifiants'), now: pct(c.value), before: c.previous !== null ? pct(c.previous) : null, delta: c.delta, note: c.deltaMissing ? missingReason(t, c.deltaMissing) : undefined, tone: c.tone });
    }
  }
  if (academy.data && academy.data.population > 0) {
    const a = academyReading(academy.data);
    rows.push({ id: 'coverage', label: t('Personnes ayant terminé un cours'), now: a.coverage.rate === null ? '—' : pct(a.coverage.rate), before: a.previousRate !== null ? pct(a.previousRate) : null, delta: a.delta,
      tone: 'neutral',
      note: a.deltaMissing === 'no-previous' ? t('aucune formation sur la période précédente') : a.deltaMissing === 'sample' ? t('population trop petite pour comparer') : undefined });
  }

  return (
    <section id="evolution" aria-labelledby="evolution-title" className="scroll-mt-24">
      <SectionHeading id="evolution-title" title={t('Comment la situation évolue')} description={t('La maturité dans le temps, puis chaque mesure comparée à la période précédente de même durée. Un écart n’est qualifié que s’il est significatif.')} />
      <div className="space-y-4">
        {risk.state === 'ready' && risk.data && risk.data.series.length > 0 && !risk.data.suppressed ? (
          <div className={`${CARD} p-5 md:p-6`}>
            <h3 className="mb-3 text-sm font-semibold text-slate-900 dark:text-slate-100">{t('Maturité cyber humaine')}</h3>
            <MaturityChart series={risk.data.series} markers={risk.data.markers} period={period} />
          </div>
        ) : risk.state !== 'ready' ? <Unavailable source={risk} module="risk" /> : null}

        <div className={`${CARD} overflow-hidden`}>
          {rows.length === 0 ? <p className="px-6 py-8 text-sm text-slate-600 dark:text-slate-400">{t('Aucune mesure comparable pour ces filtres.')}</p> : (
            <ul aria-label={t('Évolution par mesure')} className="divide-y divide-slate-100 dark:divide-slate-800">
              <li aria-hidden className="hidden grid-cols-[minmax(0,1.5fr)_7rem_7rem_minmax(0,1.6fr)] gap-4 bg-slate-50 px-6 py-2.5 text-xs font-semibold text-slate-600 md:grid dark:bg-slate-800/60 dark:text-slate-300"><span>{t('Mesure')}</span><span className="text-right">{t('Maintenant')}</span><span className="text-right">{t('Période précédente')}</span><span>{t('Évolution')}</span></li>
              {rows.map((r) => (
                <li key={r.id} className="grid gap-x-4 gap-y-1 px-5 py-3.5 md:grid-cols-[minmax(0,1.5fr)_7rem_7rem_minmax(0,1.6fr)] md:items-center md:px-6">
                  <span className="text-sm font-semibold text-slate-900 dark:text-slate-100">{r.label}</span>
                  <span className="text-sm tabular-nums text-slate-900 md:text-right dark:text-slate-100"><span className="text-xs text-slate-500 md:hidden dark:text-slate-400">{t('Maintenant')} : </span><span className={`font-bold ${FIGURE_TONE[r.tone]}`}>{r.now}</span></span>
                  <span className="text-sm tabular-nums text-slate-600 md:text-right dark:text-slate-400"><span className="text-xs text-slate-500 md:hidden dark:text-slate-400">{t('Période précédente')} : </span>{r.before ?? '—'}</span>
                  <span className="min-w-0 text-sm">{r.delta ? <Movement delta={r.delta} /> : <span className="text-slate-500 dark:text-slate-400">{r.note ?? t('pas de comparaison')}</span>}</span>
                </li>
              ))}
            </ul>
          )}
        </div>
      </div>
    </section>
  );
}

/** « Pourquoi ? » — what weighs on the maturity, what protects it, and where each behaviour stands. All of it is the Human Risk module's own breakdown. */
export function PostureDrivers({ risk }: { risk: Source<RiskOverview> }) {
  const t = useT();
  const o = risk.data;
  if (risk.state !== 'ready' || !o || o.suppressed || !o.maturity) return null;
  const drivers = (o.topRiskDrivers ?? []).filter((d) => d.direction === 'RISK_INCREASING').slice(0, 3);
  const protect = (o.positiveSignals ?? []).slice(0, 3);
  const behaviors = o.behaviors ?? [];
  if (drivers.length + protect.length + behaviors.length === 0) return null;

  return (
    <section id="facteurs" aria-labelledby="facteurs-title" className="scroll-mt-24">
      <SectionHeading id="facteurs-title" title={t('Pourquoi ce niveau ?')} description={t('Ce qui pèse sur la maturité, ce qui la protège, et où en est chacun des quatre comportements mesurés.')} />
      <div className={`${CARD} grid lg:grid-cols-2`}>
        <div className="p-6">
          <h3 className="text-sm font-semibold text-slate-950 dark:text-slate-50">{t('Ce qui pèse')}</h3>
          {drivers.length === 0 ? <p className="mt-3 text-sm leading-6 text-slate-600 dark:text-slate-400">{t('Aucun facteur de risque ne se détache sur cette période.')}</p> : (
            <ul className="mt-3 space-y-3">{drivers.map((d) => <li key={d.type} className="text-[15px] leading-6 text-slate-900 dark:text-slate-100">{d.label}{d.employeesAffected ? <span className="block text-sm text-slate-500 dark:text-slate-400">{t('{count, plural, one {# personne concernée} other {# personnes concernées}}', { count: d.employeesAffected })}</span> : null}</li>)}</ul>
          )}
          <h3 className="mt-6 text-sm font-semibold text-slate-950 dark:text-slate-50">{t('Ce qui protège')}</h3>
          {protect.length === 0 ? <p className="mt-3 text-sm leading-6 text-slate-600 dark:text-slate-400">{t('Aucun signal protecteur mesuré pour l’instant.')}</p> : (
            <ul className="mt-3 space-y-3">{protect.map((d) => <li key={d.type} className="text-[15px] leading-6 text-slate-900 dark:text-slate-100">{d.label}</li>)}</ul>
          )}
        </div>
        <div className="border-t border-slate-100 p-6 lg:border-l lg:border-t-0 dark:border-slate-800">
          <h3 className="text-sm font-semibold text-slate-950 dark:text-slate-50">{t('Les quatre comportements')}</h3>
          {behaviors.length === 0 ? <p className="mt-3 text-sm leading-6 text-slate-600 dark:text-slate-400">{t('Le détail par comportement n’est pas inclus dans l’offre de l’organisation.')}</p> : (
            <ul className="mt-3 divide-y divide-slate-100 dark:divide-slate-800">
              {behaviors.map((b) => {
                const meta = BAND_META[b.band];
                return (
                  <li key={b.key} className="flex items-start justify-between gap-4 py-3">
                    <span className="min-w-0"><span className="block text-sm font-semibold text-slate-900 dark:text-slate-100">{b.label}</span><span className="block text-xs leading-5 text-slate-500 dark:text-slate-400">{b.evolutionLabel}</span></span>
                    <span className="flex shrink-0 flex-col items-end gap-1"><span className="text-lg font-bold tabular-nums text-slate-950 dark:text-slate-50">{b.mastery === null ? '—' : b.mastery}</span><span className={`rounded-full px-2 py-0.5 text-[11px] font-semibold ring-1 ${meta.chip}`}>{meta.label}</span></span>
                  </li>
                );
              })}
            </ul>
          )}
        </div>
      </div>
    </section>
  );
}
