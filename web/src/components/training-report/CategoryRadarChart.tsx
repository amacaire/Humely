"use client";

import { ChartTooltip, useChartTooltip } from './chart-tooltip';

export type RadarSeries = { label: string; color: string; values: number[] };

const SIZE = 340;
const CENTER = SIZE / 2;
const R = 112;
const RINGS = [0.25, 0.5, 0.75, 1];
const LABEL_OFFSET = 20;

function point(angle: number, radius: number): [number, number] {
  return [CENTER + radius * Math.sin(angle), CENTER - radius * Math.cos(angle)];
}

function polygonPoints(angles: number[], radii: number[]) {
  return angles.map((a, i) => point(a, radii[i])).map(([x, y]) => `${x},${y}`).join(' ');
}

/** Each category's own standing on two axes at once (completion rate, average score) overlaid on the same radial
 * scale — the single chart that answers "where is this organization strong or weak", which no flat table can show
 * at a glance. A lone category has nowhere to form a shape against, so that one case falls back to a plain
 * comparison bar; two or more draw as a real radar — two opposite spokes read more like a mirrored pair than a
 * web, but it's still an honest, readable comparison, and it fills out as soon as a third category has data. */
export function CategoryRadarChart({ axes, series, formatValue = (v: number) => `${Math.round(v * 100)}%` }: { axes: string[]; series: RadarSeries[]; formatValue?: (v: number) => string }) {
  const tooltip = useChartTooltip();

  if (axes.length === 0) {
    return <div className="flex h-[200px] items-center justify-center text-xs text-slate-400 dark:text-slate-500">Pas encore de catégorie à comparer.</div>;
  }

  if (axes.length < 2) {
    return (
      <div className="space-y-3">
        {axes.map((axis, i) => (
          <div key={axis}>
            <p className="text-xs font-semibold text-slate-700 dark:text-slate-300">{axis}</p>
            <div className="mt-1.5 space-y-1">
              {series.map((s) => (
                <div key={s.label} className="flex items-center gap-2">
                  <span className="w-28 shrink-0 truncate text-[11px] text-slate-500 dark:text-slate-400">{s.label}</span>
                  <div className="h-2 flex-1 overflow-hidden rounded-full bg-slate-100 dark:bg-slate-800"><div className="h-full rounded-full" style={{ width: `${Math.round((s.values[i] ?? 0) * 100)}%`, background: s.color }} /></div>
                  <span className="w-10 shrink-0 text-right text-[11px] font-semibold tabular-nums text-slate-700 dark:text-slate-300">{formatValue(s.values[i] ?? 0)}</span>
                </div>
              ))}
            </div>
          </div>
        ))}
      </div>
    );
  }

  const n = axes.length;
  const angles = axes.map((_, i) => (i * 2 * Math.PI) / n);

  return (
    <div className="flex flex-col items-center gap-5">
      <div data-chart className="relative w-full max-w-[380px]">
        <svg viewBox={`0 0 ${SIZE} ${SIZE}`} className="h-auto w-full" role="img" aria-label={`Comparaison par catégorie. ${axes.map((axis, i) => `${axis} : ${series.map((s) => `${s.label} ${formatValue(s.values[i] ?? 0)}`).join(', ')}`).join(' ; ')}`}>
          {RINGS.map((ring) => (
            <polygon key={ring} points={polygonPoints(angles, angles.map(() => R * ring))} fill="none" className="stroke-slate-200 dark:stroke-slate-700" strokeWidth={1} />
          ))}
          {angles.map((a, i) => {
            const [x, y] = point(a, R);
            return <line key={axes[i]} x1={CENTER} y1={CENTER} x2={x} y2={y} className="stroke-slate-200 dark:stroke-slate-700" strokeWidth={1} />;
          })}

          {series.map((s) => {
            const radii = axes.map((_, i) => Math.max(0, Math.min(1, s.values[i] ?? 0)) * R);
            return (
              <g key={s.label}>
                <polygon points={polygonPoints(angles, radii)} fill={s.color} fillOpacity={0.14} stroke={s.color} strokeWidth={2} strokeLinejoin="round" />
                {angles.map((a, i) => {
                  const [x, y] = point(a, radii[i]);
                  const content = { value: formatValue(s.values[i] ?? 0), title: axes[i], detail: s.label };
                  return (
                    <circle
                      key={axes[i]} cx={x} cy={y} r={4} fill={s.color} tabIndex={0}
                      aria-label={`${axes[i]} · ${s.label} : ${formatValue(s.values[i] ?? 0)}`}
                      className="outline-none focus-visible:opacity-70"
                      onPointerMove={(e) => tooltip.at(e.currentTarget, e.clientX, e.clientY, content)}
                      onPointerLeave={tooltip.hide}
                      onFocus={(e) => tooltip.atElement(e.currentTarget, content)}
                      onBlur={tooltip.hide}
                    />
                  );
                })}
              </g>
            );
          })}

          {angles.map((a, i) => {
            const [x, y] = point(a, R + LABEL_OFFSET);
            const cos = Math.sin(a);
            const anchor = Math.abs(cos) < 0.15 ? 'middle' : cos > 0 ? 'start' : 'end';
            return <text key={axes[i]} x={x} y={y} textAnchor={anchor} dominantBaseline="middle" className="fill-slate-600 dark:fill-slate-400 text-[11px] font-medium">{axes[i]}</text>;
          })}
        </svg>
        <ChartTooltip tip={tooltip.tip} />
      </div>
      <ul className="flex flex-wrap justify-center gap-4">
        {series.map((s) => (
          <li key={s.label} className="flex items-center gap-1.5 text-[11px] text-slate-500 dark:text-slate-400">
            <span aria-hidden className="h-2.5 w-2.5 shrink-0 rounded-sm" style={{ backgroundColor: s.color }} />
            <span className="font-semibold text-slate-700 dark:text-slate-300">{s.label}</span>
          </li>
        ))}
      </ul>
    </div>
  );
}
