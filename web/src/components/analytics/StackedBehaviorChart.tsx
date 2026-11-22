"use client";

import { useState } from 'react';
import { useT } from '../../lib/i18n';

export type BehaviorSegmentDef = { key: string; label: string; color: string };
export type BehaviorBar = { id: string; label: string; breakdown: Record<string, number> };

function roundedTopPath(x: number, y: number, w: number, h: number, r: number): string {
  if (h <= 0 || w <= 0) return '';
  const radius = Math.max(0, Math.min(r, w / 2, h));
  return `M${x},${y + h} V${y + radius} Q${x},${y} ${x + radius},${y} H${x + w - radius} Q${x + w},${y} ${x + w},${y + radius} V${y + h} Z`;
}

/** 100%-stacked bar — one bar per campaign, segments are the behavior buckets (not the campaign
 * identity: color here encodes outcome severity, the same fixed mapping the single-campaign
 * donut already uses, so the two views never disagree visually). Normalized to a share of that
 * campaign's own recipients so campaigns with different audience sizes stay comparable. */
export function StackedBehaviorChart({ bars, segments, height = 260 }: { bars: BehaviorBar[]; segments: BehaviorSegmentDef[]; height?: number }) {
  const t = useT();
  const [hovered, setHovered] = useState<{ barId: string; segmentKey: string } | null>(null);
  const width = 640;
  const padding = { top: 16, right: 8, bottom: 30, left: 8 };
  const plotWidth = width - padding.left - padding.right;
  const plotHeight = height - padding.top - padding.bottom;

  const nonEmptyBars = bars.filter((b) => Object.values(b.breakdown).reduce((a, v) => a + v, 0) > 0);
  if (nonEmptyBars.length === 0) {
    return <div className="flex h-[260px] items-center justify-center text-xs text-slate-400 dark:text-slate-500">{t('Pas encore de données à comparer.')}</div>;
  }

  const slot = plotWidth / bars.length;
  const barWidth = Math.min(56, slot * 0.6);
  const gap = 1; // surface gap between stacked segments

  return (
    <div className="relative">
      <svg viewBox={`0 0 ${width} ${height}`} className="w-full" preserveAspectRatio="none">
        {[0.25, 0.5, 0.75, 1].map((f) => {
          const y = padding.top + plotHeight - f * plotHeight;
          return <line key={f} x1={padding.left} y1={y} x2={width - padding.right} y2={y} stroke="#e2e8f0" strokeWidth={1} />;
        })}
        <line x1={padding.left} y1={padding.top + plotHeight} x2={width - padding.right} y2={padding.top + plotHeight} stroke="#cbd5e1" strokeWidth={1} />

        {bars.map((bar, bi) => {
          const total = Object.values(bar.breakdown).reduce((a, v) => a + v, 0);
          const x = padding.left + bi * slot + (slot - barWidth) / 2;
          let cursor = padding.top + plotHeight; // build bottom-up
          return (
            <g key={bar.id}>
              {total === 0 ? (
                <text x={x + barWidth / 2} y={padding.top + plotHeight - 6} textAnchor="middle" fontSize={10} fill="#cbd5e1">—</text>
              ) : (
                segments.map((seg, si) => {
                  const value = bar.breakdown[seg.key] ?? 0;
                  if (value <= 0) return null;
                  const segHeight = (value / total) * plotHeight;
                  const top = cursor - segHeight;
                  const isLast = si === segments.length - 1 || segments.slice(si + 1).every((s) => (bar.breakdown[s.key] ?? 0) <= 0);
                  const drawTop = top + (isLast ? 0 : gap / 2);
                  const drawHeight = Math.max(0, segHeight - (isLast ? 0 : gap / 2) - gap / 2);
                  const isHovered = hovered?.barId === bar.id && hovered?.segmentKey === seg.key;
                  cursor = top;
                  const path = isLast ? roundedTopPath(x, drawTop, barWidth, drawHeight, 4) : '';
                  return isLast ? (
                    <path key={seg.key} d={path} fill={seg.color} opacity={hovered && !isHovered ? 0.5 : 1} style={{ transition: 'opacity 120ms', cursor: 'pointer' }} onMouseEnter={() => setHovered({ barId: bar.id, segmentKey: seg.key })} onMouseLeave={() => setHovered(null)} />
                  ) : (
                    <rect key={seg.key} x={x} y={drawTop} width={barWidth} height={drawHeight} fill={seg.color} opacity={hovered && !isHovered ? 0.5 : 1} style={{ transition: 'opacity 120ms', cursor: 'pointer' }} onMouseEnter={() => setHovered({ barId: bar.id, segmentKey: seg.key })} onMouseLeave={() => setHovered(null)} />
                  );
                })
              )}
              <text x={x + barWidth / 2} y={height - 10} textAnchor="middle" fontSize={10} fontWeight={600} fill="#94a3b8">
                {bar.label.length > 14 ? `${bar.label.slice(0, 13)}…` : bar.label}
              </text>
            </g>
          );
        })}
      </svg>

      {hovered && (() => {
        const bar = bars.find((b) => b.id === hovered.barId);
        const seg = segments.find((s) => s.key === hovered.segmentKey);
        if (!bar || !seg) return null;
        const total = Object.values(bar.breakdown).reduce((a, v) => a + v, 0);
        const value = bar.breakdown[seg.key] ?? 0;
        const bi = bars.findIndex((b) => b.id === bar.id);
        const x = padding.left + bi * slot + slot / 2;
        return (
          <div className="pointer-events-none absolute z-10 -translate-x-1/2 -translate-y-1/2 whitespace-nowrap rounded-lg bg-slate-900 px-2.5 py-1.5 text-[11px] leading-4 text-white shadow-lg" style={{ left: `${(x / width) * 100}%`, top: '38%' }}>
            <p className="font-bold">{t('{percent}% · {count, plural, one {{count} personne} other {{count} personnes}}', { percent: total > 0 ? Math.round((value / total) * 100) : 0, count: value })}</p>
            <p className="text-slate-300">{seg.label} — {bar.label}</p>
          </div>
        );
      })()}

      <div className="mt-3 flex flex-wrap gap-3">
        {segments.map((s) => (
          <div key={s.key} className="flex items-center gap-1.5 text-[11px] text-slate-500 dark:text-slate-400">
            <span className="h-2.5 w-2.5 shrink-0 rounded-sm" style={{ background: s.color }} />
            <span className="font-semibold text-slate-700 dark:text-slate-300">{s.label}</span>
          </div>
        ))}
      </div>
    </div>
  );
}
