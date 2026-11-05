"use client";

import { LEVEL_META, type DataState, type RiskLevel } from '../../lib/risk';

/** Level = icon + text + colour (never colour alone). Unmeasured people get an explicit "Non mesuré", never a fake level. */
export function RiskLevelBadge({ level, dataState, size = 'md' }: { level: RiskLevel | null; dataState?: DataState; size?: 'sm' | 'md' }) {
  const pad = size === 'sm' ? 'px-2 py-0.5 text-[10px]' : 'px-2.5 py-1 text-xs';
  if (!level) {
    return <span className={`inline-flex items-center gap-1 rounded-full bg-slate-50 dark:bg-slate-800 font-semibold text-slate-500 dark:text-slate-400 ring-1 ring-inset ring-slate-200 dark:ring-slate-700 ${pad}`}>Non mesuré</span>;
  }
  const meta = LEVEL_META[level];
  const Icon = meta.icon;
  return (
    <span className={`inline-flex items-center gap-1 rounded-full font-semibold ring-1 ring-inset ${meta.chip} ${pad}`} title={dataState === 'LOW_CONFIDENCE' ? 'Confiance faible dans ce score' : undefined}>
      <Icon size={size === 'sm' ? 11 : 13} aria-hidden />
      {meta.label}
    </span>
  );
}
