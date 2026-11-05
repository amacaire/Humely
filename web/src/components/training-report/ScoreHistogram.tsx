"use client";

import { niceTicks, scoreBuckets } from '../../lib/course-learning';
import { ChartTooltip, useChartTooltip } from './chart-tooltip';

const W = 880;
const H = 300;
const M = { left: 58, right: 16, top: 20, bottom: 58 };
const BAR = 24; // marks stay thin: the band's leftover is air, never a fatter bar
const RADIUS = 4;
const BAR_COLOR = '#7c3aed'; // Humely violet — one series, one color (validated against the white card surface)
const BAR_HOVER = '#5b21b6';

function barPath(x: number, y: number, w: number, h: number) {
  const r = Math.min(RADIUS, h);
  // Rounded data-end (top), square at the baseline.
  return `M${x},${y + h} L${x},${y + r} Q${x},${y} ${x + r},${y} L${x + w - r},${y} Q${x + w},${y} ${x + w},${y + r} L${x + w},${y + h} Z`;
}

/** "Number of completed courses vs score": one column per 10-point band, counted from each course's best score. Single series →
 * no legend; the title names it. Values sit on the bars that have one, the y axis carries the rest, every column has a tooltip,
 * and the same numbers are in the table below the chart. */
export function ScoreHistogram({ scores, yTitle, unit }: { scores: number[]; yTitle: string; unit: { one: string; many: string } }) {
  const tooltip = useChartTooltip();
  const buckets = scoreBuckets(scores);
  const max = Math.max(...buckets.map((b) => b.count));
  const ticks = niceTicks(max);
  const top = ticks[ticks.length - 1];
  const plotW = W - M.left - M.right;
  const plotH = H - M.top - M.bottom;
  const band = plotW / buckets.length;
  const y = (v: number) => M.top + plotH - (v / top) * plotH;
  const empty = scores.length === 0;

  return (
    <div data-chart className="relative overflow-x-auto">
      <svg viewBox={`0 0 ${W} ${H}`} className="h-auto w-full min-w-[560px]" role="img" aria-label={`${yTitle} selon la note, par tranches de 10 points. ${empty ? 'Aucune note pour le moment.' : buckets.filter((b) => b.count > 0).map((b) => `${b.label} % : ${b.count}`).join(' ; ')}`}>
        {ticks.map((t) => (
          <g key={t}>
            <line x1={M.left} x2={W - M.right} y1={y(t)} y2={y(t)} className="stroke-slate-200 dark:stroke-slate-700" strokeWidth={1} />
            <text x={M.left - 10} y={y(t)} textAnchor="end" dominantBaseline="middle" className="fill-slate-500 text-[11px] tabular-nums dark:fill-slate-400">{t}</text>
          </g>
        ))}
        <text transform={`translate(14 ${M.top + plotH / 2}) rotate(-90)`} textAnchor="middle" className="fill-slate-500 text-[11px] dark:fill-slate-400">{yTitle}</text>
        <text x={M.left + plotW / 2} y={H - 8} textAnchor="middle" className="fill-slate-500 text-[11px] dark:fill-slate-400">Note (%)</text>

        {buckets.map((b, i) => {
          const cx = M.left + band * i + band / 2;
          const h = plotH - (y(b.count) - M.top);
          return (
            <g key={b.label}>
              {b.count > 0 && <path d={barPath(cx - BAR / 2, y(b.count), BAR, h)} fill={tooltip.tip?.title === `${b.label} %` ? BAR_HOVER : BAR_COLOR} />}
              {b.count > 0 && <text x={cx} y={y(b.count) - 6} textAnchor="middle" className="fill-slate-700 text-[11px] font-semibold tabular-nums dark:fill-slate-200">{b.count}</text>}
              <text x={cx} y={M.top + plotH + 18} textAnchor="middle" className="fill-slate-500 text-[11px] dark:fill-slate-400">{b.label}</text>
              {/* Hit target: the whole band and the whole plot height, far bigger than the 24px mark. */}
              <rect
                x={M.left + band * i} y={M.top} width={band} height={plotH} fill="transparent" tabIndex={0}
                aria-label={`${b.label} % : ${b.count} ${b.count > 1 ? unit.many : unit.one}`}
                className="outline-none focus-visible:stroke-violet-400"
                onPointerMove={(e) => tooltip.at(e.currentTarget, e.clientX, e.clientY, { value: `${b.count} ${b.count > 1 ? unit.many : unit.one}`, title: `${b.label} %` })}
                onPointerLeave={tooltip.hide}
                onFocus={(e) => tooltip.atElement(e.currentTarget, { value: `${b.count} ${b.count > 1 ? unit.many : unit.one}`, title: `${b.label} %` })}
                onBlur={tooltip.hide}
              />
            </g>
          );
        })}
      </svg>
      {empty && <p className="pointer-events-none absolute inset-x-0 top-[38%] text-center text-sm text-slate-400 dark:text-slate-500">Aucune note pour le moment</p>}
      <ChartTooltip tip={tooltip.tip} />
    </div>
  );
}
