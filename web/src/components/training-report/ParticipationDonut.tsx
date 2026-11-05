"use client";

import { useState } from 'react';
import type { Participation } from '../../lib/course-learning';
import { ChartTooltip, useChartTooltip } from './chart-tooltip';

// Validated with the dataviz checker: emerald / amber pass lightness, chroma, normal-vision and contrast; their CVD distance sits in
// the legal 6–8 band, which is why the secondary encodings below are mandatory (legend with counts, 2px gaps, tooltips, and the
// table view). "Not started" is a neutral gray on purpose: it is context, not a fault — the product never shames a person.
const SEGMENTS = [
  { key: 'done', label: 'Terminé', color: '#059669' },
  { key: 'inProgress', label: 'Incomplet', color: '#d97706' },
  { key: 'notStarted', label: 'Pas encore commencé', color: '#94a3b8' },
] as const;
type SegmentKey = (typeof SEGMENTS)[number]['key'];

const SIZE = 200;
const R = 78;
const STROKE = 22;
const STROKE_HOVER = 28;
const C = 2 * Math.PI * R;
const GAP = 2;

/** Part-to-whole at a glance (three segments only): done / in progress / not started, with the completion rate at the centre.
 * Hovering (or focusing) a ring segment OR its legend row — either drives the same `hovered` state — thickens that segment,
 * dims the other two, and swaps the centre number for that segment's own share, all cross-fading rather than snapping, so the
 * chart reads as one connected thing instead of a ring and a legend that happen to share a caption. */
export function ParticipationDonut({ data, unit }: { data: Participation; unit: { one: string; many: string } }) {
  const tooltip = useChartTooltip();
  const [hovered, setHovered] = useState<SegmentKey | null>(null);
  const counts = { done: data.done, inProgress: data.inProgress, notStarted: data.notStarted };
  const visible = SEGMENTS.filter((s) => counts[s.key] > 0).map((s, i, list) => ({ ...s, start: list.slice(0, i).reduce((sum, previous) => sum + counts[previous.key], 0) }));
  const hoveredSegment = hovered ? SEGMENTS.find((s) => s.key === hovered) : undefined;
  const hoveredPercent = hoveredSegment && data.total > 0 ? Math.round((100 * counts[hoveredSegment.key]) / data.total) : 0;

  return (
    <div className="flex flex-col items-center gap-6">
      <div data-chart className="relative shrink-0">
        <svg viewBox={`0 0 ${SIZE} ${SIZE}`} className="h-[200px] w-[200px]" role="img" aria-label={data.total === 0 ? 'Aucun cours assigné.' : `${data.donePercent} % terminés. ${SEGMENTS.map((s) => `${s.label} : ${counts[s.key]}`).join(' ; ')}`}>
          <g transform={`rotate(-90 ${SIZE / 2} ${SIZE / 2})`}>
            {data.total === 0 && <circle cx={SIZE / 2} cy={SIZE / 2} r={R} fill="none" className="stroke-slate-100 dark:stroke-slate-800" strokeWidth={STROKE} />}
            {visible.map((s) => {
              const length = (counts[s.key] / data.total) * C;
              const drawn = visible.length > 1 ? Math.max(length - GAP, 0.5) : length;
              const dashOffset = -(s.start / data.total) * C;
              const percent = Math.round((100 * counts[s.key]) / data.total);
              const content = { value: `${counts[s.key]} ${counts[s.key] > 1 ? unit.many : unit.one}`, title: s.label, detail: `${percent} %` };
              const isHovered = hovered === s.key;
              const dimmed = hovered !== null && !isHovered;
              return (
                <circle
                  key={s.key} cx={SIZE / 2} cy={SIZE / 2} r={R} fill="none" stroke={s.color}
                  strokeWidth={isHovered ? STROKE_HOVER : STROKE}
                  strokeDasharray={`${drawn} ${C - drawn}`} strokeDashoffset={dashOffset} tabIndex={0}
                  aria-label={`${s.label} : ${counts[s.key]}`}
                  opacity={dimmed ? 0.35 : 1}
                  className="outline-none transition-[stroke-width,opacity] duration-200 ease-out focus-visible:opacity-80"
                  onPointerEnter={() => setHovered(s.key)}
                  onPointerMove={(e) => tooltip.at(e.currentTarget, e.clientX, e.clientY, content)}
                  onPointerLeave={() => { tooltip.hide(); setHovered(null); }}
                  onFocus={(e) => { setHovered(s.key); tooltip.atElement(e.currentTarget, content); }}
                  onBlur={() => { tooltip.hide(); setHovered(null); }}
                />
              );
            })}
          </g>

          <g className={`transition-opacity duration-200 ${hovered ? 'opacity-0' : 'opacity-100'}`}>
            <text x={SIZE / 2} y={SIZE / 2 - 2} textAnchor="middle" className="fill-slate-900 dark:fill-slate-100 text-[30px] font-semibold tabular-nums">{data.total === 0 ? '—' : `${data.donePercent}%`}</text>
            <text x={SIZE / 2} y={SIZE / 2 + 20} textAnchor="middle" className="fill-slate-500 dark:fill-slate-400 text-[12px]">{data.total === 0 ? 'rien d’assigné' : 'terminés'}</text>
          </g>
          <g className={`transition-opacity duration-200 ${hovered ? 'opacity-100' : 'opacity-0'}`}>
            <text x={SIZE / 2} y={SIZE / 2 - 2} textAnchor="middle" className="fill-slate-900 dark:fill-slate-100 text-[30px] font-semibold tabular-nums">{hoveredSegment ? `${hoveredPercent}%` : ''}</text>
            <text x={SIZE / 2} y={SIZE / 2 + 20} textAnchor="middle" className="fill-slate-500 dark:fill-slate-400 text-[12px]">{hoveredSegment?.label ?? ''}</text>
          </g>
        </svg>
        <ChartTooltip tip={tooltip.tip} />
      </div>

      <ul className="w-full max-w-xs space-y-1">
        {SEGMENTS.map((s) => (
          <li
            key={s.key}
            onPointerEnter={() => setHovered(s.key)}
            onPointerLeave={() => setHovered(null)}
            onFocus={() => setHovered(s.key)}
            onBlur={() => setHovered(null)}
            tabIndex={0}
            className={`flex items-center gap-2.5 rounded-lg px-2 py-1.5 text-sm outline-none transition-colors duration-200 ${hovered === s.key ? 'bg-slate-50 dark:bg-slate-800' : ''}`}
          >
            <span aria-hidden className={`h-2.5 w-2.5 shrink-0 rounded-sm transition-transform duration-200 ${hovered === s.key ? 'scale-125' : ''}`} style={{ backgroundColor: s.color }} />
            <span className="flex-1 text-slate-600 dark:text-slate-400">{s.label}</span>
            <span className="font-semibold tabular-nums text-slate-900 dark:text-slate-100">{counts[s.key]}</span>
            <span className="w-9 text-right text-xs tabular-nums text-slate-400 dark:text-slate-500">{data.total === 0 ? '' : `${Math.round((100 * counts[s.key]) / data.total)}%`}</span>
          </li>
        ))}
      </ul>
    </div>
  );
}
