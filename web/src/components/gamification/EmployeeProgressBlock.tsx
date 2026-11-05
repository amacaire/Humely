"use client";

import { useQuery } from '@tanstack/react-query';
import { Award, Flame } from 'lucide-react';
import { useAuth } from '../../lib/auth-context';
import { gamificationApi } from '../../lib/gamification-api';
import { CYBER_MONTH_TITLE, CyberMonthMedal } from '../league/CyberMonthMedal';
import { BadgeMedal } from './BadgeMedal';

/** Progression of one person, for the admin: level, XP, badges. Deliberately nothing negative. */
export function EmployeeProgressBlock({ employeeId }: { employeeId: string }) {
  const { hasPermission } = useAuth();
  const allowed = hasPermission('gamification.view');
  const { data } = useQuery({ queryKey: ['gamification', 'employee', employeeId], queryFn: () => gamificationApi.employee(employeeId), enabled: allowed });
  if (!allowed || !data || !data.enabled) return null;
  return (
    <div>
      <h4 className="flex items-center gap-1.5 text-[11px] font-bold uppercase tracking-wider text-slate-400 dark:text-slate-500"><Award size={12} aria-hidden />Progression</h4>
      <div className="mt-2 rounded-xl border border-slate-100 dark:border-slate-800 p-3">
        <div className="flex items-center justify-between text-xs"><span className="font-semibold text-slate-800 dark:text-slate-200">Niveau {data.level.level} · {data.level.name}</span><span className="tabular-nums text-slate-500 dark:text-slate-400">{data.totalXp} XP</span></div>
        <div role="progressbar" aria-valuemin={0} aria-valuemax={100} aria-valuenow={data.percent} aria-label="Progression vers le niveau suivant" className="mt-2 h-1.5 overflow-hidden rounded-full bg-slate-100 dark:bg-slate-800"><div className="h-full rounded-full bg-violet-500" style={{ width: `${data.percent}%` }} /></div>
        <p className="mt-1.5 text-[11px] text-slate-400 dark:text-slate-500">{data.nextLevel ? `Encore ${data.nextLevel.remaining} XP pour devenir ${data.nextLevel.name}` : 'Niveau maximal'}</p>
        {data.titles.length > 0 && <p className="mt-3 flex items-center gap-2.5 rounded-xl bg-amber-50 p-2.5 text-xs"><CyberMonthMedal size="sm" count={data.titles.length} /><span><span className="block font-semibold text-slate-900 dark:text-slate-100">{CYBER_MONTH_TITLE}</span><span className="text-slate-500 dark:text-slate-400">{data.titles.map((t) => t.label).join(', ')}</span></span></p>}
        {data.streak && data.streak.current > 0 && <p className="mt-2 flex items-center gap-1 text-[11px] font-semibold text-orange-700"><Flame size={12} aria-hidden />Série de {data.streak.current}</p>}
        {data.badges.length > 0 ? <ul className="mt-3 grid grid-cols-3 gap-2">{data.badges.map((b) => <li key={`${b.slug}-${b.tier}`} className="flex flex-col items-center gap-1 rounded-xl bg-slate-50 dark:bg-slate-800 p-2 text-center"><BadgeMedal icon={b.icon} rarity={b.rarity} tier={b.tier} size="md" /><span className="text-[11px] font-semibold leading-tight text-slate-700 dark:text-slate-300">{b.name}</span>{b.tierLabel && <span className="text-[10px] text-slate-400 dark:text-slate-500">{b.tierLabel}</span>}</li>)}</ul> : <p className="mt-2 text-[11px] text-slate-400 dark:text-slate-500">Aucun badge pour l’instant.</p>}
      </div>
    </div>
  );
}
