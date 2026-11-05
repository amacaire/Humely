"use client";

import { ArrowDownRight, ArrowUpRight, GraduationCap, type LucideIcon, Minus, ShieldCheck, Sparkles, Users } from 'lucide-react';
import type { Overview } from '../../lib/gamification-types';

type On = Extract<Overview, { enabled: true }>;

const TONES = {
  violet: 'bg-violet-50 text-violet-600 dark:bg-violet-500/15 dark:text-violet-300',
  emerald: 'bg-emerald-50 text-emerald-600 dark:bg-emerald-500/15 dark:text-emerald-300',
  blue: 'bg-blue-50 text-blue-600 dark:bg-blue-500/15 dark:text-blue-300',
  amber: 'bg-amber-50 text-amber-600 dark:bg-amber-500/15 dark:text-amber-300',
} as const;

function Kpi({ label, value, sub, icon: Icon, tone, percent, trend }: { label: string; value: string; sub: string; icon: LucideIcon; tone: keyof typeof TONES; percent?: number | null; trend?: number | null }) {
  return (
    <div className="flex flex-col rounded-2xl border border-slate-200 bg-white p-4 dark:border-slate-800 dark:bg-slate-900">
      <div className="flex items-center justify-between gap-2">
        <span className={`flex h-8 w-8 items-center justify-center rounded-lg ${TONES[tone]}`}><Icon size={16} aria-hidden /></span>
        {typeof trend === 'number' && (
          <span className={`inline-flex items-center gap-0.5 text-[11px] font-semibold ${trend > 0 ? 'text-emerald-700 dark:text-emerald-400' : 'text-slate-500 dark:text-slate-400'}`}>
            {trend > 0 ? <ArrowUpRight size={12} aria-hidden /> : trend < 0 ? <ArrowDownRight size={12} aria-hidden /> : <Minus size={12} aria-hidden />}
            {trend > 0 ? '+' : trend < 0 ? '−' : ''}{Math.abs(trend)} %<span className="sr-only"> par rapport à la période précédente</span>
          </span>
        )}
      </div>
      <p className="mt-3 text-2xl font-bold tabular-nums text-slate-950 dark:text-slate-100">{value}</p>
      <p className="text-xs font-semibold text-slate-700 dark:text-slate-300">{label}</p>
      {typeof percent === 'number' && <span aria-hidden className="mt-2 h-1.5 overflow-hidden rounded-full bg-slate-100 dark:bg-slate-800"><span className="lx-bar block h-full rounded-full bg-violet-500 dark:bg-violet-400" style={{ width: `${Math.min(100, percent)}%` }} /></span>}
      <p className="mt-1.5 text-[11px] leading-4 text-slate-500 dark:text-slate-400">{sub}</p>
    </div>
  );
}

/** Engagement aggregates only — participation, positive reporting, training completion, XP. Never a per-person error figure. */
export function CultureKpis({ data }: { data: On }) {
  const { participation, reportRate, trainingCompletion, xp } = data.kpis;
  const pct = (v: number | null) => (v === null ? '—' : `${v} %`);
  return (
    <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
      <Kpi icon={Users} tone="violet" label="Participation" value={pct(participation.value)} percent={participation.value} sub={`${participation.participants} sur ${participation.population} collaborateurs ont signalé un message ou se sont formés (cours, quiz)`} />
      <Kpi icon={ShieldCheck} tone="emerald" label="Taux de signalement" value={pct(reportRate.value)} percent={reportRate.value} sub={reportRate.value === null ? 'Aucune simulation envoyée sur la période' : 'Signalements rapportés aux simulations envoyées'} />
      <Kpi icon={GraduationCap} tone="blue" label="Formations terminées" value={pct(trainingCompletion.value)} percent={trainingCompletion.value} sub={trainingCompletion.assigned === 0 ? 'Aucune formation assignée sur la période' : `${trainingCompletion.completed} sur ${trainingCompletion.assigned} formations assignées sur la période`} />
      <Kpi icon={Sparkles} tone="amber" label="XP gagnés" value={xp.total.toLocaleString('fr-FR')} trend={xp.growthPercent} sub={data.period === 'all-time' ? 'Depuis le lancement de la Cyber League' : xp.growthPercent === null ? 'Pas de comparaison : trop peu d’XP sur la période précédente' : 'Par rapport à la période précédente'} />
    </div>
  );
}
