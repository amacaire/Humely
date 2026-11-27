"use client";

import { AlertCircle, Check, RefreshCw } from 'lucide-react';
import { useEffect, useState } from 'react';
import { RISK_PERIODS, type GroupRow, type RiskPeriodKey } from '../../lib/risk';
import { lastUpdateText } from '../../lib/risk-dashboard';
import { ReportButton } from './ReportButton';
import { FOCUS } from './risk-ui';

/** A clock that ticks every minute, so « il y a 9 min » never goes stale on a page left open. */
function useNow(everyMs = 60_000) {
  const [now, setNow] = useState(() => Date.now());
  useEffect(() => { const id = setInterval(() => setNow(Date.now()), everyMs); return () => clearInterval(id); }, [everyMs]);
  return now;
}

export type RecalcState = { status: 'idle' } | { status: 'running' } | { status: 'done' } | { status: 'slow' } | { status: 'error'; message: string };

type Props = {
  period: RiskPeriodKey;
  onPeriod: (period: RiskPeriodKey) => void;
  groupId: string | null;
  onGroupChange?: (id: string | null) => void;
  groups: GroupRow[];
  calculatedAt: string | null;
  canRecalculate: boolean;
  recalc: RecalcState;
  onRecalculate: () => void;
  /** The management report only exists when there is something collective to report. */
  canReport: boolean;
};

/**
 * Everything that changes what the page shows, in one place: WHO (the whole organisation or one group), OVER WHAT PERIOD, and the freshness of the figures —
 * with the actions that belong to it (recalculate, management report). Recalculating is always the real calculation: its progress is read from the server's
 * own « calculated at », never simulated.
 */
export function RiskControls({ period, onPeriod, groupId, onGroupChange, groups, calculatedAt, canRecalculate, recalc, onRecalculate, canReport }: Props) {
  const running = recalc.status === 'running';
  const now = useNow();
  return (
    <div className="flex flex-wrap items-end gap-x-5 gap-y-3 rounded-2xl border border-slate-200/80 bg-white px-4 py-3 dark:border-slate-800 dark:bg-slate-900">
      {onGroupChange && groups.length > 0 && (
        <label className="flex flex-col gap-1 text-[11px] font-medium text-slate-500 dark:text-slate-400">
          Population
          <select value={groupId ?? ''} onChange={(e) => onGroupChange(e.target.value || null)} className={`h-9 min-w-[11rem] max-w-[16rem] rounded-lg border border-slate-200 bg-white px-2.5 text-sm font-medium text-slate-800 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-200 ${FOCUS}`}>
            <option value="">Toute l’organisation</option>
            {groups.map((g) => <option key={g.groupId} value={g.groupId}>{g.name}{g.suppressed ? ' · non affiché' : ''}</option>)}
          </select>
        </label>
      )}

      <div className="flex flex-col gap-1">
        <span id="risk-period-label" className="text-[11px] font-medium text-slate-500 dark:text-slate-400">Période de comparaison</span>
        <div className="flex gap-0.5 rounded-lg border border-slate-200 bg-slate-50 p-0.5 dark:border-slate-700 dark:bg-slate-800" role="group" aria-labelledby="risk-period-label">
          {RISK_PERIODS.map((p) => (
            <button key={p.key} type="button" onClick={() => onPeriod(p.key)} aria-pressed={period === p.key} className={`h-8 min-w-[3rem] rounded-md px-3 text-xs font-semibold ${FOCUS} ${period === p.key ? 'bg-white text-slate-950 shadow-sm ring-1 ring-slate-200 dark:bg-slate-950 dark:text-white dark:ring-slate-600' : 'text-slate-600 hover:bg-white/70 dark:text-slate-300 dark:hover:bg-slate-700'}`}>{p.label}</button>
          ))}
        </div>
      </div>

      <div className="ml-auto flex flex-wrap items-end gap-x-4 gap-y-3">
        <div className="flex flex-col gap-1">
          <span className="text-[11px] font-medium text-slate-500 dark:text-slate-400">Dernier calcul</span>
          <div className="flex min-h-9 items-center gap-2">
            <p className="text-xs text-slate-700 dark:text-slate-200" aria-live="polite">
              {running ? 'Recalcul en cours…' : recalc.status === 'done' ? <span className="inline-flex items-center gap-1 font-semibold text-emerald-700 dark:text-emerald-300"><Check size={13} aria-hidden />Scores mis à jour</span> : recalc.status === 'slow' ? 'Recalcul plus long que prévu' : lastUpdateText(calculatedAt, now)}
              {(recalc.status === 'done' || recalc.status === 'slow') && <span className="text-slate-500 dark:text-slate-400"> · {recalc.status === 'slow' ? 'les scores se mettront à jour seuls' : lastUpdateText(calculatedAt, now)}</span>}
            </p>
            {canRecalculate && (
              <button type="button" onClick={onRecalculate} disabled={running} title="Recalcule tous les scores à partir des derniers résultats" className={`inline-flex h-9 items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-3 text-xs font-semibold text-slate-700 hover:bg-slate-50 disabled:opacity-60 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-200 dark:hover:bg-slate-800 ${FOCUS}`}>
                <RefreshCw size={13} aria-hidden className={running ? 'animate-spin motion-reduce:animate-none' : ''} />{running ? 'Recalcul…' : 'Recalculer'}
              </button>
            )}
          </div>
        </div>
        {canReport && <ReportButton period={period} groupId={groupId} />}
      </div>

      {recalc.status === 'error' && <p role="alert" className="flex w-full items-center gap-2 text-xs font-medium text-rose-700 dark:text-rose-300"><AlertCircle size={14} aria-hidden />Recalcul impossible : {recalc.message}</p>}
    </div>
  );
}
