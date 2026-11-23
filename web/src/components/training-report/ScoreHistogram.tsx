"use client";

import { niceTicks, scoreBuckets } from '../../lib/course-learning';
import { ChartTooltip, useChartTooltip } from './chart-tooltip';

const PLOT_HEIGHT = 'h-52';
/** Below this many results the shape of the distribution says little: the chart says so instead of pretending to be a statistic. */
const FEW_RESULTS = 20;

/**
 * How the scores spread: one column per 10-point band, counted from each course's best score. One series, one colour, no legend — the caption names it. Built from ordinary
 * layout (not a scaled drawing) so its type stays at a readable size at any width: the y scale is on the left with light guides, the count sits on top of each column, the band
 * under it (on a phone only every other band is written, the tooltip and the table for screen readers carry them all). A column's whole height answers to hover and focus.
 */
export function ScoreHistogram({ scores, yTitle, unit }: { scores: number[]; yTitle: string; unit: { one: string; many: string } }) {
  const tooltip = useChartTooltip();
  const buckets = scoreBuckets(scores);
  const ticks = niceTicks(Math.max(...buckets.map((b) => b.count)));
  const top = ticks[ticks.length - 1];
  const empty = scores.length === 0;
  const word = (n: number) => `${n} ${n > 1 ? unit.many : unit.one}`;

  return (
    <figure data-chart className="relative">
      <figcaption className="mb-3 text-xs text-slate-600 dark:text-slate-400">{yTitle}, par tranche de note</figcaption>
      <div className="flex gap-2.5">
        <div aria-hidden className={`relative ${PLOT_HEIGHT} w-6 shrink-0`}>
          {ticks.map((t) => <span key={t} className="absolute right-0 translate-y-1/2 text-xs tabular-nums text-slate-600 dark:text-slate-400" style={{ bottom: `${(t / top) * 100}%` }}>{t}</span>)}
        </div>
        <div className="min-w-0 flex-1">
          <div className={`relative ${PLOT_HEIGHT} border-b border-slate-300 dark:border-slate-600`}>
            {ticks.filter((t) => t > 0).map((t) => <span key={t} aria-hidden className="absolute inset-x-0 border-t border-slate-100 dark:border-slate-800" style={{ bottom: `${(t / top) * 100}%` }} />)}
            <div className="absolute inset-0 grid grid-cols-10">
              {buckets.map((b) => {
                const content = { value: word(b.count), title: `${b.label} %` };
                const active = tooltip.tip?.title === content.title;
                return (
                  <div
                    key={b.label}
                    tabIndex={0}
                    role="img"
                    aria-label={`${b.label} % : ${word(b.count)}`}
                    className="relative flex h-full items-end justify-center rounded-sm outline-none focus-visible:ring-2 focus-visible:ring-violet-500"
                    onPointerMove={(e) => tooltip.at(e.currentTarget, e.clientX, e.clientY, content)}
                    onPointerLeave={tooltip.hide}
                    onFocus={(e) => tooltip.atElement(e.currentTarget, content)}
                    onBlur={tooltip.hide}
                  >
                    {b.count > 0 && (
                      <span className={`relative w-[58%] max-w-11 rounded-t-md ${active ? 'bg-violet-800 dark:bg-violet-300' : 'bg-violet-600 dark:bg-violet-400'}`} style={{ height: `${(b.count / top) * 100}%` }}>
                        <span className="absolute -top-5 left-1/2 -translate-x-1/2 text-xs font-semibold tabular-nums text-slate-900 dark:text-slate-100">{b.count}</span>
                      </span>
                    )}
                  </div>
                );
              })}
            </div>
            {empty && <p className="pointer-events-none absolute inset-0 flex items-center justify-center text-sm text-slate-600 dark:text-slate-400">Aucune note pour le moment</p>}
          </div>
          <div aria-hidden className="mt-2 grid grid-cols-10">
            {buckets.map((b, i) => <span key={b.label} className={`text-center text-[11px] tabular-nums text-slate-600 dark:text-slate-400 sm:text-xs ${i % 2 === 1 ? 'max-sm:invisible' : ''}`}>{b.label}</span>)}
          </div>
          <p aria-hidden className="mt-1 text-center text-xs text-slate-600 dark:text-slate-400">Note obtenue (%)</p>
        </div>
      </div>
      {!empty && scores.length < FEW_RESULTS && <p className="mt-3 text-xs leading-5 text-slate-600 dark:text-slate-400">{scores.length === 1 ? 'Un seul résultat' : `${scores.length} résultats seulement`} : à lire comme un aperçu, pas comme une statistique.</p>}
      <div className="sr-only"><table>
        <caption>{yTitle} selon la note, par tranches de 10 points</caption>
        <thead><tr><th scope="col">Tranche de note (%)</th><th scope="col">Nombre</th></tr></thead>
        <tbody>{buckets.map((b) => <tr key={b.label}><th scope="row">{b.label}</th><td>{b.count}</td></tr>)}</tbody>
      </table></div>
      <ChartTooltip tip={tooltip.tip} />
    </figure>
  );
}
