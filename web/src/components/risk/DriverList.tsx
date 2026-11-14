"use client";

import { ArrowDownRight, ArrowUpRight } from 'lucide-react';
import type { Driver } from '../../lib/risk';

/** "Pourquoi ce score ?" — signed contributions in score points, worded neutrally. */
export function DriverList({ drivers, empty, mode }: { drivers: Driver[]; empty: string; mode: 'risk' | 'positive' }) {
  if (drivers.length === 0) return <p className="py-6 text-center text-xs text-slate-500 dark:text-slate-400">{empty}</p>;
  return (
    <ul className="divide-y divide-slate-100 dark:divide-slate-800">
      {drivers.map((d) => {
        const impact = d.totalImpact ?? d.impact ?? 0;
        const rounded = Math.round(impact * 10) / 10;
        const sign = rounded > 0 ? '+' : rounded < 0 ? '−' : '';
        return (
          <li key={d.type} className="flex items-center gap-3 py-2.5">
            <span className={`flex h-7 w-7 shrink-0 items-center justify-center rounded-lg ${mode === 'risk' ? 'bg-amber-50 text-amber-600 dark:bg-amber-500/15 dark:text-amber-300' : 'bg-emerald-50 text-emerald-600 dark:bg-emerald-500/15 dark:text-emerald-300'}`}>
              {mode === 'risk' ? <ArrowUpRight size={14} aria-hidden /> : <ArrowDownRight size={14} aria-hidden />}
            </span>
            <span className="min-w-0 flex-1">
              <span className="block text-sm font-medium text-slate-800 dark:text-slate-200">{d.label}</span>
              {(d.employeesAffected !== undefined || (d.evidenceCount ?? 0) > 0) && (
                <span className="block text-[11px] text-slate-500 dark:text-slate-400">
                  {d.employeesAffected !== undefined ? `${d.employeesAffected} employé${d.employeesAffected > 1 ? 's' : ''}` : ''}
                  {d.employeesAffected !== undefined && d.evidenceCount ? ' · ' : ''}
                  {d.evidenceCount ? `${d.evidenceCount} observation${d.evidenceCount > 1 ? 's' : ''}` : ''}
                </span>
              )}
            </span>
            <span className={`shrink-0 text-sm font-semibold tabular-nums ${mode === 'risk' ? 'text-amber-700 dark:text-amber-300' : 'text-emerald-700 dark:text-emerald-300'}`}>{sign}{Math.abs(rounded).toLocaleString('fr-FR')} pt{Math.abs(rounded) >= 2 ? 's' : ''}</span>
          </li>
        );
      })}
    </ul>
  );
}
