"use client";

import { Minus, TrendingDown, TrendingUp } from 'lucide-react';
import { TREND_META, type RiskTrend } from '../../lib/risk';

/** Lower risk is better: a falling score is shown as an improvement. */
export function TrendIndicator({ trend, change, compact = false }: { trend: RiskTrend; change?: number | null; compact?: boolean }) {
  const meta = TREND_META[trend];
  const tone = meta.tone === 'good' ? 'text-emerald-600' : meta.tone === 'bad' ? 'text-rose-600' : 'text-slate-400 dark:text-slate-500';
  const Icon = trend === 'IMPROVING' ? TrendingDown : trend === 'DETERIORATING' ? TrendingUp : Minus;
  const points = change !== null && change !== undefined && Math.abs(change) >= 1 ? ` ${change < 0 ? '−' : '+'}${Math.abs(change)} pts` : '';
  return (
    <span className={`inline-flex items-center gap-1 text-xs font-semibold ${tone}`}>
      <Icon size={13} aria-hidden />
      {compact ? (points ? points.trim() : meta.label) : `${meta.label}${points}`}
    </span>
  );
}
