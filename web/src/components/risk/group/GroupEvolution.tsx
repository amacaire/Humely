"use client";

import { useMemo, useState } from 'react';
import type { Overview, RiskPeriodKey } from '../../../lib/risk';
import { PERIOD_LABEL } from '../../../lib/risk-dashboard';
import { seriesFacts, seriesFactsText, zoomDomain } from '../../../lib/risk-group';
import { MaturityChart } from '../MaturityChart';
import { FOCUS } from '../risk-ui';

/**
 * C — how it moves: the curve of the group's maturity, the facts in numbers above it, and the cautions that keep it honest (events are not causes; only the group's
 * own events are drawn). The scale is 0–100 by default, like everywhere else; when the measures hardly move, the reader may zoom on their range — and is told that
 * the zoom makes small gaps look bigger.
 */
export function GroupEvolution({ series, markers, period, minGroupSize }: { series: Overview['series']; markers: Overview['markers']; period: RiskPeriodKey; minGroupSize: number }) {
  const facts = seriesFacts(series);
  const zoom = useMemo(() => zoomDomain(facts), [facts]);
  const [zoomed, setZoomed] = useState(false);
  const active = zoomed && zoom !== null;
  return (
    <div className="space-y-3">
      <div className="flex flex-wrap items-center justify-between gap-x-6 gap-y-2">
        {facts ? <p className="text-sm font-medium text-slate-800 dark:text-slate-200">{seriesFactsText(facts)}</p> : <p className="text-sm text-slate-600 dark:text-slate-400">Aucune mesure sur {PERIOD_LABEL[period]}.</p>}
        {zoom && (
          <div className="flex items-center gap-2 text-xs text-slate-600 dark:text-slate-400">
            <span id="evolution-scale">Échelle</span>
            <div className="flex gap-0.5 rounded-lg border border-slate-200 bg-slate-50 p-0.5 dark:border-slate-700 dark:bg-slate-800" role="group" aria-labelledby="evolution-scale">
              <button type="button" aria-pressed={!zoomed} onClick={() => setZoomed(false)} className={`h-8 rounded-md px-3 font-semibold ${FOCUS} ${!zoomed ? 'bg-white text-slate-950 shadow-sm ring-1 ring-slate-200 dark:bg-slate-950 dark:text-white dark:ring-slate-600' : 'text-slate-600 hover:bg-white/70 dark:text-slate-300 dark:hover:bg-slate-700'}`}>0 – 100</button>
              <button type="button" aria-pressed={zoomed} onClick={() => setZoomed(true)} className={`h-8 rounded-md px-3 font-semibold ${FOCUS} ${zoomed ? 'bg-white text-slate-950 shadow-sm ring-1 ring-slate-200 dark:bg-slate-950 dark:text-white dark:ring-slate-600' : 'text-slate-600 hover:bg-white/70 dark:text-slate-300 dark:hover:bg-slate-700'}`}>Zoom sur la plage</button>
            </div>
          </div>
        )}
      </div>
      <MaturityChart series={series} markers={markers} period={period} domain={active ? zoom : [0, 100]} />
      {active && zoom && <p className="rounded-lg bg-violet-50 px-3 py-2 text-xs leading-5 text-violet-900 dark:bg-violet-500/10 dark:text-violet-200">Échelle agrandie : de {zoom[0]} à {zoom[1]} seulement. Les écarts paraissent plus grands qu’ils ne le sont sur l’échelle complète de 0 à 100 ; les seuils de niveau hors de cette plage ne sont pas tracés.</p>}
      <p className="text-xs leading-5 text-slate-600 dark:text-slate-400">Les repères situent les campagnes reçues par au moins {minGroupSize} membres du groupe et les interventions mesurées sur au moins {minGroupSize} personnes. Une variation dans le temps ne prouve pas qu’une campagne ou une formation en est la cause : elle se constate, elle ne s’attribue pas.</p>
    </div>
  );
}
