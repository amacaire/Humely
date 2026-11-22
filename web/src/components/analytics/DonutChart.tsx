"use client";

import { useId, useState } from 'react';
import { useT } from '../../lib/i18n';

export type DonutSlice = { key: string; label: string; value: number; color: string };

/** A real doughnut chart for genuine part-of-a-whole breakdowns (never for funnel/cumulative
 * steps, which would be mathematically misleading here). Hover highlights a slice and shows its
 * value/percentage/count in a tooltip; clicking a slice is exposed via `onSelect` only where the
 * caller actually has something to filter — many uses of this chart have no drill-down, so the
 * click affordance is opt-in rather than always-on chrome. */
export function DonutChart({
  slices,
  size = 132,
  onSelect,
  selectedKey,
}: {
  slices: DonutSlice[];
  size?: number;
  onSelect?: (key: string) => void;
  selectedKey?: string | null;
}) {
  const t = useT();
  const id = useId();
  const [hovered, setHovered] = useState<string | null>(null);
  const total = slices.reduce((sum, s) => sum + s.value, 0);
  const radius = size / 2;
  const stroke = radius * 0.34;
  const innerRadius = radius - stroke / 2;
  const circumference = 2 * Math.PI * innerRadius;

  if (total === 0) {
    return <div className="flex items-center justify-center text-xs text-slate-400 dark:text-slate-500" style={{ width: size, height: size }}>{t('Pas de données')}</div>;
  }

  const active = hovered ?? selectedKey ?? null;

  // Cumulative start-angle per slice, built with a fold rather than a mutated loop variable
  // (the render body must stay free of reassignment).
  const cumulativeStarts = slices.reduce<number[]>((starts) => {
    const previousEnd = starts.length > 0 ? starts[starts.length - 1] + slices[starts.length - 1].value / total : 0;
    return [...starts, previousEnd];
  }, []);

  return (
    <div className="flex items-center gap-4">
      <div className="relative shrink-0" style={{ width: size, height: size }}>
        <svg width={size} height={size} viewBox={`0 0 ${size} ${size}`} className="-rotate-90">
          {slices.map((slice, index) => {
            const fraction = slice.value / total;
            const dash = fraction * circumference;
            const offset = cumulativeStarts[index] * circumference;
            const isActive = active === slice.key;
            const isDimmed = active !== null && !isActive;
            return (
              <circle
                key={slice.key}
                r={innerRadius}
                cx={radius}
                cy={radius}
                fill="none"
                stroke={slice.color}
                strokeWidth={isActive ? stroke * 1.12 : stroke}
                strokeDasharray={`${dash} ${circumference - dash}`}
                strokeDashoffset={-offset}
                opacity={isDimmed ? 0.35 : 1}
                style={{ cursor: onSelect ? 'pointer' : 'default', transition: 'opacity 150ms, stroke-width 150ms' }}
                onMouseEnter={() => setHovered(slice.key)}
                onMouseLeave={() => setHovered(null)}
                onClick={() => onSelect?.(slice.key)}
              />
            );
          })}
        </svg>
        <div className="pointer-events-none absolute inset-0 flex flex-col items-center justify-center">
          <span className="text-lg font-bold text-slate-900 dark:text-slate-100">{active ? slices.find((s) => s.key === active)?.value : total}</span>
          <span className="text-[9px] font-medium text-slate-400 dark:text-slate-500">{active ? Math.round(((slices.find((s) => s.key === active)?.value ?? 0) / total) * 100) + '%' : t('total')}</span>
        </div>
      </div>
      <ul className="space-y-1.5">
        {slices.map((slice) => (
          <li
            key={slice.key}
            onMouseEnter={() => setHovered(slice.key)}
            onMouseLeave={() => setHovered(null)}
            onClick={() => onSelect?.(slice.key)}
            className={`flex items-center gap-2 rounded px-1 py-0.5 text-xs ${onSelect ? 'cursor-pointer' : ''} ${active === slice.key ? 'bg-slate-50 dark:bg-slate-800' : ''}`}
          >
            <span className="h-2.5 w-2.5 shrink-0 rounded-full" style={{ background: slice.color }} />
            <span className="text-slate-600 dark:text-slate-400">{slice.label}</span>
            <span className="ml-auto font-semibold text-slate-800 dark:text-slate-200">{slice.value}</span>
            <span className="w-9 text-right text-[10px] text-slate-400 dark:text-slate-500">{Math.round((slice.value / total) * 100)}%</span>
          </li>
        ))}
      </ul>
      <span className="sr-only" id={id} />
    </div>
  );
}
