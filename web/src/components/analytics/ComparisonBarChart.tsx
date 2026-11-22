"use client";

import { useState } from 'react';
import { useT } from '../../lib/i18n';

export type ComparisonBarMetric = { key: string; label: string };
export type ComparisonBarSeries = { id: string; label: string; color: string; values: Record<string, number> };

/** Rounded top corners, square baseline — never all four corners — per the bar mark spec: a bar
 * "grows from a single baseline", so only its free end is rounded. */
function roundedTopPath(x: number, y: number, w: number, h: number, r: number): string {
  if (h <= 0 || w <= 0) return '';
  const radius = Math.max(0, Math.min(r, w / 2, h));
  return `M${x},${y + h} V${y + radius} Q${x},${y} ${x + radius},${y} H${x + w - radius} Q${x + w},${y} ${x + w},${y + radius} V${y + h} Z`;
}

/** Grouped bar chart: one group per metric, one bar per campaign. This is the right form for
 * "tell distinct series apart" (campaigns are the series) — not a radar/spider chart, which
 * distorts area and invites comparing axes that aren't the same unit, and not a stacked bar,
 * which would wrongly imply these independent rates sum to something. Series color follows the
 * campaign (the entity), fixed by selection order — never recolored if the selection changes. */
export function ComparisonBarChart({
  metrics,
  series,
  height = 240,
  formatValue = (v) => `${Math.round(v * 100)}%`,
}: {
  metrics: ComparisonBarMetric[];
  series: ComparisonBarSeries[];
  height?: number;
  formatValue?: (v: number) => string;
}) {
  const t = useT();
  const [hovered, setHovered] = useState<{ metric: string; seriesId: string } | null>(null);
  const width = 640;
  const padding = { top: 16, right: 8, bottom: 26, left: 8 };
  const plotWidth = width - padding.left - padding.right;
  const plotHeight = height - padding.top - padding.bottom;

  const maxValue = Math.max(0.0001, ...metrics.flatMap((m) => series.map((s) => s.values[m.key] ?? 0)));
  const scaleMax = maxValue * 1.2;
  const groupWidth = plotWidth / Math.max(1, metrics.length);
  const barGap = 2;
  const barWidth = Math.min(22, (groupWidth - barGap * (series.length + 1)) / Math.max(1, series.length));
  const groupInnerWidth = barWidth * series.length + barGap * Math.max(0, series.length - 1);
  const gridFractions = [0.25, 0.5, 0.75, 1];

  if (metrics.length === 0 || series.length === 0) {
    return <div className="flex h-[240px] items-center justify-center text-xs text-slate-400 dark:text-slate-500">{t('Pas encore de données à comparer.')}</div>;
  }

  const hoveredBar = (() => {
    if (!hovered) return null;
    const mi = metrics.findIndex((m) => m.key === hovered.metric);
    const si = series.findIndex((s) => s.id === hovered.seriesId);
    if (mi === -1 || si === -1) return null;
    const s = series[si];
    const value = s.values[hovered.metric] ?? 0;
    const groupX = padding.left + mi * groupWidth + (groupWidth - groupInnerWidth) / 2;
    const barHeight = (value / scaleMax) * plotHeight;
    const x = groupX + si * (barWidth + barGap) + barWidth / 2;
    const y = padding.top + plotHeight - barHeight;
    return { s, value, x, y };
  })();

  return (
    <div className="relative">
      <svg viewBox={`0 0 ${width} ${height}`} className="w-full" preserveAspectRatio="none">
        {gridFractions.map((f) => {
          const y = padding.top + plotHeight - f * plotHeight;
          return <line key={f} x1={padding.left} y1={y} x2={width - padding.right} y2={y} stroke="#e2e8f0" strokeWidth={1} />;
        })}
        <line x1={padding.left} y1={padding.top + plotHeight} x2={width - padding.right} y2={padding.top + plotHeight} stroke="#cbd5e1" strokeWidth={1} />

        {metrics.map((metric, mi) => {
          const groupX = padding.left + mi * groupWidth + (groupWidth - groupInnerWidth) / 2;
          return (
            <g key={metric.key}>
              {series.map((s, si) => {
                const value = s.values[metric.key] ?? 0;
                const barHeight = (value / scaleMax) * plotHeight;
                const x = groupX + si * (barWidth + barGap);
                const y = padding.top + plotHeight - barHeight;
                const isHovered = hovered?.metric === metric.key && hovered?.seriesId === s.id;
                const path = roundedTopPath(x, y, barWidth, barHeight, 4);
                if (!path) return null;
                return (
                  <path
                    key={s.id}
                    d={path}
                    fill={s.color}
                    opacity={hovered && !isHovered ? 0.45 : 1}
                    style={{ transition: 'opacity 120ms', cursor: 'pointer' }}
                    onMouseEnter={() => setHovered({ metric: metric.key, seriesId: s.id })}
                    onMouseLeave={() => setHovered(null)}
                  />
                );
              })}
              <text x={groupX + groupInnerWidth / 2} y={height - 8} textAnchor="middle" fontSize={10.5} fontWeight={600} fill="#94a3b8">{metric.label}</text>
            </g>
          );
        })}
      </svg>

      {hoveredBar && (
        <div
          className="pointer-events-none absolute z-10 -translate-x-1/2 -translate-y-full whitespace-nowrap rounded-lg bg-slate-900 px-2.5 py-1.5 text-[11px] leading-4 text-white shadow-lg"
          style={{ left: `${(hoveredBar.x / width) * 100}%`, top: `${(hoveredBar.y / height) * 100}%`, marginTop: -6 }}
        >
          <p className="font-bold">{formatValue(hoveredBar.value)}</p>
          <p className="text-slate-300">{hoveredBar.s.label}</p>
        </div>
      )}

      {series.length > 1 && (
        <div className="mt-3 flex flex-wrap gap-3">
          {series.map((s) => (
            <div key={s.id} className="flex items-center gap-1.5 text-[11px] text-slate-500 dark:text-slate-400">
              <span className="h-2.5 w-2.5 shrink-0 rounded-sm" style={{ background: s.color }} />
              <span className="font-semibold text-slate-700 dark:text-slate-300">{s.label}</span>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}
