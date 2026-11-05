"use client";

import { LEVEL_META, RISK_LEVELS, type RiskLevel } from '../../lib/risk';

export function DistributionBars({
  counts,
  percent,
  onSelect,
  selected,
}: {
  counts: Record<RiskLevel | 'unmeasured', number>;
  percent: Record<RiskLevel, number>;
  onSelect?: (level: RiskLevel | 'UNMEASURED') => void;
  selected?: string | null;
}) {
  const rows = [...RISK_LEVELS].reverse();
  const Row = ({ level }: { level: RiskLevel }) => {
    const meta = LEVEL_META[level];
    const Icon = meta.icon;
    const content = (
      <>
        <span className="flex w-28 shrink-0 items-center gap-1.5 text-xs font-medium text-slate-600 dark:text-slate-400"><Icon size={13} className="text-slate-400 dark:text-slate-500" aria-hidden />{meta.label}</span>
        <span className="h-2.5 flex-1 overflow-hidden rounded-full bg-slate-100 dark:bg-slate-800"><span className={`block h-full rounded-full ${meta.bar}`} style={{ width: `${percent[level]}%` }} /></span>
        <span className="w-16 shrink-0 text-right text-xs tabular-nums text-slate-500 dark:text-slate-400">{percent[level]} % <span className="text-slate-400 dark:text-slate-500">({counts[level]})</span></span>
      </>
    );
    return onSelect ? (
      <button onClick={() => onSelect(level)} className={`flex w-full items-center gap-3 rounded-lg px-2 py-1.5 text-left transition hover:bg-slate-50 dark:hover:bg-slate-800 ${selected === level ? 'bg-violet-50 dark:bg-violet-500/10' : ''}`} aria-label={`Voir les employés au niveau ${meta.label}`}>{content}</button>
    ) : (
      <div className="flex items-center gap-3 px-2 py-1.5">{content}</div>
    );
  };
  return (
    <div className="space-y-0.5">
      {rows.map((level) => <Row key={level} level={level} />)}
      {counts.unmeasured > 0 && (
        <button
          onClick={() => onSelect?.('UNMEASURED')}
          disabled={!onSelect}
          className="mt-2 flex w-full items-center justify-between rounded-lg border border-dashed border-slate-200 dark:border-slate-800 px-3 py-2 text-left text-xs text-slate-500 dark:text-slate-400 enabled:hover:bg-slate-50 dark:enabled:hover:bg-slate-800"
        >
          <span>Non mesurés (aucune simulation reçue)</span>
          <span className="font-semibold tabular-nums">{counts.unmeasured}</span>
        </button>
      )}
    </div>
  );
}
