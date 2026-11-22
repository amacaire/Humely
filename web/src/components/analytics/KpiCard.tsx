"use client";

import { ArrowDown, ArrowUp, type LucideIcon, Minus } from 'lucide-react';
import { useT } from '../../lib/i18n';

const COLOR_CLASSES: Record<string, string> = {
  violet: 'bg-violet-50 text-violet-600 dark:bg-violet-500/15 dark:text-violet-300',
  emerald: 'bg-emerald-50 text-emerald-600 dark:bg-emerald-500/15 dark:text-emerald-300',
  blue: 'bg-blue-50 text-blue-600 dark:bg-blue-500/15 dark:text-blue-300',
  amber: 'bg-amber-50 text-amber-600 dark:bg-amber-500/15 dark:text-amber-300',
  rose: 'bg-rose-50 text-rose-600 dark:bg-rose-500/15 dark:text-rose-300',
};

/** `higherIsBetter` flips which delta direction is shown as "good" (green) vs "needs attention"
 * (amber) — a rising click rate is bad news, a rising report rate is good news, even though both
 * are the same shape of KPI card. */
export function KpiCard({
  label,
  value,
  delta,
  deltaLabel,
  icon: Icon,
  color = 'violet',
  higherIsBetter = false,
}: {
  label: string;
  value: string;
  delta?: number;
  deltaLabel?: string;
  icon: LucideIcon;
  color?: keyof typeof COLOR_CLASSES;
  higherIsBetter?: boolean;
}) {
  const t = useT();
  // "stable" only when there WAS a comparison and it did not move — never for a figure that has nothing to be compared with.
  const compared = typeof delta === 'number' && Number.isFinite(delta);
  const hasDelta = compared && Math.abs(delta) > 0.0001;
  const isGood = hasDelta ? (higherIsBetter ? delta! > 0 : delta! < 0) : null;

  return (
    <div className="rounded-2xl border border-slate-200/80 bg-white p-5 shadow-[0_2px_10px_rgba(15,23,42,0.025)] dark:border-slate-800 dark:bg-slate-900 dark:shadow-none">
      <div className="flex items-start justify-between">
        <span className={`flex h-9 w-9 items-center justify-center rounded-xl ${COLOR_CLASSES[color]}`}><Icon size={17} /></span>
        {hasDelta ? (
          <span className={`flex items-center gap-1 text-[11px] font-semibold ${isGood ? 'text-emerald-600 dark:text-emerald-400' : 'text-rose-500 dark:text-rose-400'}`}>
            {delta! < 0 ? <ArrowDown size={12} /> : <ArrowUp size={12} />}
            {deltaLabel}
          </span>
        ) : compared ? (
          <span className="flex items-center gap-1 text-[11px] font-medium text-slate-400 dark:text-slate-500"><Minus size={12} />{t('stable')}</span>
        ) : null}
      </div>
      <div className="mt-5 text-2xl font-bold text-slate-950 dark:text-slate-100">{value}</div>
      <div className="mt-1 text-xs font-medium text-slate-400 dark:text-slate-500">{label}</div>
    </div>
  );
}
