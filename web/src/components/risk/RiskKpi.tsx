"use client";

import { ArrowDown, ArrowUp, Minus, type LucideIcon } from 'lucide-react';

/** KPI tile that distinguishes "unchanged" from "not measurable yet" (the generic KpiCard cannot). */
export function RiskKpi({
  label,
  value,
  unit = '',
  delta,
  deltaUnit = '',
  deltaPeriod,
  icon: Icon,
  higherIsBetter = false,
  hint,
}: {
  label: string;
  value: number | null;
  unit?: string;
  delta?: number | null;
  deltaUnit?: string;
  /** What the delta compares with ("sur 90 j"): a change is never shown without its period. */
  deltaPeriod?: string;
  icon: LucideIcon;
  higherIsBetter?: boolean;
  hint?: string;
}) {
  const hasDelta = delta !== null && delta !== undefined;
  const good = hasDelta && delta !== 0 ? (higherIsBetter ? delta > 0 : delta < 0) : null;
  return (
    <div className="rounded-2xl border border-slate-200/80 bg-white p-4 shadow-[0_2px_10px_rgba(15,23,42,0.025)] dark:border-slate-800 dark:bg-slate-900">
      <div className="flex items-center gap-2 text-xs font-medium text-slate-500 dark:text-slate-400">
        <Icon size={14} aria-hidden className="shrink-0 text-violet-500 dark:text-violet-400" />{label}
      </div>
      <div className="mt-2 text-2xl font-bold tabular-nums text-slate-950 dark:text-slate-100">{value === null ? '—' : `${value}${unit}`}</div>
      {hasDelta ? (
        delta === 0 ? (
          <div className="mt-1 flex items-center gap-1 text-[11px] font-medium text-slate-500 dark:text-slate-400"><Minus size={11} aria-hidden />Stable{deltaPeriod ? ` ${deltaPeriod}` : ''}</div>
        ) : (
          <div className={`mt-1 flex items-center gap-1 text-[11px] font-semibold ${good ? 'text-emerald-600 dark:text-emerald-400' : 'text-rose-600 dark:text-rose-400'}`}>{delta! < 0 ? <ArrowDown size={11} aria-hidden /> : <ArrowUp size={11} aria-hidden />}{Math.abs(delta!)}{deltaUnit}{deltaPeriod ? <span className="font-normal text-slate-500 dark:text-slate-400"> {deltaPeriod}</span> : null}</div>
        )
      ) : hint ? null : (
        <div className="mt-1 text-[11px] text-slate-500 dark:text-slate-400">Pas encore de comparaison</div>
      )}
      {hint && <div className="mt-1 text-[11px] text-slate-500 dark:text-slate-400">{hint}</div>}
    </div>
  );
}
