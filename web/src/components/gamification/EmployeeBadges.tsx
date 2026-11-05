"use client";

import type { EmployeeBadgeSummary } from '../../lib/gamification-types';
import { CyberMonthMedal } from '../league/CyberMonthMedal';
import { BadgeMedal } from './BadgeMedal';

/** Compact recognition cell for the Employees table: the level and up to four best badges (+N). Nothing negative. */
export function EmployeeBadges({ summary, max = 4 }: { summary?: EmployeeBadgeSummary; max?: number }) {
  if (!summary || (summary.badges.length === 0 && summary.totalXp === 0 && !summary.titles)) return <span className="text-[11px] text-slate-300 dark:text-slate-600">—</span>;
  const shown = summary.badges.slice(0, max);
  const extra = summary.badges.length - shown.length;
  return (
    <div className="flex items-center gap-2">
      <span className="rounded-full bg-violet-50 px-2 py-0.5 text-[10px] font-bold text-violet-700" title={`${summary.totalXp} XP`}>Niv. {summary.level.level}</span>
      {summary.titles > 0 && <CyberMonthMedal size="xs" count={summary.titles} />}
      <ul className="flex items-center -space-x-1" aria-label={`${summary.badges.length} badge${summary.badges.length > 1 ? 's' : ''}`}>
        {shown.map((b) => <li key={`${b.slug}-${b.tier}`} title={`${b.name}${b.tierLabel ? ` · ${b.tierLabel}` : ''}`}><BadgeMedal icon={b.icon} rarity={b.rarity} tier={b.tier} size="xs" /><span className="sr-only">{b.name}</span></li>)}
      </ul>
      {extra > 0 && <span className="text-[11px] font-semibold text-slate-400 dark:text-slate-500">+{extra}</span>}
    </div>
  );
}
