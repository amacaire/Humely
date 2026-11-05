"use client";

import { confidenceLabel } from '../../lib/risk';

export function ConfidenceMeter({ confidence, showLabel = true }: { confidence: number | null | undefined; showLabel?: boolean }) {
  if (confidence === null || confidence === undefined) return <span className="text-xs text-slate-300 dark:text-slate-600">—</span>;
  const tone = confidence >= 75 ? 'bg-emerald-500' : confidence >= 40 ? 'bg-sky-500' : 'bg-slate-300';
  return (
    <span className="inline-flex items-center gap-2" title={`Confiance ${confidenceLabel(confidence).toLowerCase()} (${confidence} %)`}>
      <span className="h-1.5 w-14 overflow-hidden rounded-full bg-slate-100 dark:bg-slate-800"><span className={`block h-full rounded-full ${tone}`} style={{ width: `${confidence}%` }} /></span>
      {showLabel && <span className="text-[11px] font-medium text-slate-500 dark:text-slate-400">{confidence} % · {confidenceLabel(confidence)}</span>}
    </span>
  );
}
