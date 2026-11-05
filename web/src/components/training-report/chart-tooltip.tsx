"use client";

import { useState } from 'react';

export type TooltipState = { x: number; y: number; title: string; value: string; detail?: string } | null;

/** One tooltip per chart, positioned inside the chart's own container (the nearest `[data-chart]` ancestor of the hovered mark).
 * Content is always inserted as React text (never as HTML), and the same details are shown on keyboard focus as on pointer hover. */
export function useChartTooltip() {
  const [tip, setTip] = useState<TooltipState>(null);
  const at = (target: Element, clientX: number, clientY: number, content: Omit<NonNullable<TooltipState>, 'x' | 'y'>) => {
    const box = target.closest('[data-chart]')?.getBoundingClientRect();
    if (box) setTip({ x: clientX - box.left, y: clientY - box.top, ...content });
  };
  const atElement = (element: Element, content: Omit<NonNullable<TooltipState>, 'x' | 'y'>) => {
    const r = element.getBoundingClientRect();
    at(element, r.left + r.width / 2, r.top, content);
  };
  return { tip, at, atElement, hide: () => setTip(null) };
}

export function ChartTooltip({ tip }: { tip: TooltipState }) {
  if (!tip) return null;
  return (
    <div role="status" className="pointer-events-none absolute z-10 -translate-x-1/2 -translate-y-[calc(100%+10px)] whitespace-nowrap rounded-lg border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 px-3 py-2 shadow-lg shadow-slate-900/10" style={{ left: tip.x, top: tip.y }}>
      <p className="text-sm font-semibold tabular-nums text-slate-900 dark:text-slate-100">{tip.value}</p>
      <p className="text-[11px] text-slate-500 dark:text-slate-400">{tip.title}{tip.detail ? ` · ${tip.detail}` : ''}</p>
    </div>
  );
}
