"use client";

import Link from 'next/link';
import { ArrowDownRight, ArrowRight, ArrowUpRight, ChevronRight, CircleDashed, Target, type LucideIcon } from 'lucide-react';
import type { ReactNode } from 'react';
import { BAND_META, type Evolution } from '../../../lib/risk';
import { coverageReading, evolutionLabel, extremeOfGroup, focusOf, gaugeLabel, reportingReading, SCALE_TICKS, type ComparableGroup, type GroupsSummary } from '../../../lib/risk-groups';
import { PANEL, ProportionBar } from '../risk-ui';
import { InfoTip } from './InfoTip';
import { MaturityGauge } from './MaturityGauge';

/** Shared by the column titles and the rows, so the two always line up. Below the container width they stack as cards. */
const COLUMNS = '@4xl:grid-cols-[minmax(0,1.1fr)_minmax(0,1.8fr)_minmax(0,0.95fr)_minmax(0,1.15fr)_minmax(0,0.95fr)_minmax(0,1fr)_1rem]';

const EVOLUTION_STYLE: Record<Evolution, { icon: LucideIcon; tone: string }> = {
  IMPROVING: { icon: ArrowUpRight, tone: 'font-semibold text-emerald-700 dark:text-emerald-300' },
  STEADY: { icon: ArrowRight, tone: 'font-semibold text-slate-700 dark:text-slate-200' },
  DECLINING: { icon: ArrowDownRight, tone: 'font-semibold text-orange-700 dark:text-orange-300' },
  // Not a finding: muted, dashed, so it can never be read as « stable ».
  INSUFFICIENT_DATA: { icon: CircleDashed, tone: 'text-slate-500 dark:text-slate-400' },
};

function Fact({ label, children }: { label: string; children: ReactNode }) {
  return (
    <div className="min-w-0">
      <p className="mb-1 text-[11px] font-semibold uppercase tracking-[0.08em] text-slate-500 @4xl:sr-only dark:text-slate-400">{label}</p>
      {children}
    </div>
  );
}

function EvolutionCell({ evolution }: { evolution: Evolution }) {
  const { icon: Icon, tone } = EVOLUTION_STYLE[evolution];
  return <p className={`flex items-start gap-1.5 text-[13px] leading-5 ${tone}`}><Icon size={15} aria-hidden className="mt-0.5 shrink-0" />{evolutionLabel(evolution)}</p>;
}

function FocusCell({ group }: { group: ComparableGroup }) {
  const focus = focusOf(group);
  if (focus.kind === 'none') return <p className="text-[13px] leading-5 text-slate-500 dark:text-slate-400">Aucun comportement mesuré</p>;
  if (focus.kind === 'solid') {
    return (
      <>
        <p className="text-[13px] leading-5 text-slate-700 dark:text-slate-200">Rien à renforcer</p>
        <p className="mt-0.5 text-[11px] leading-4 text-slate-500 dark:text-slate-400">Le moins avancé : {focus.label}</p>
      </>
    );
  }
  return <p className="flex items-start gap-1.5 text-[13px] font-semibold leading-5 text-violet-800 dark:text-violet-300"><Target size={14} aria-hidden className="mt-[3px] shrink-0" />{focus.label}</p>;
}

function ReportingCell({ rate }: { rate: number | null }) {
  const reading = reportingReading(rate);
  return (
    <>
      <p className={`text-lg font-semibold leading-6 tabular-nums ${reading.kind === 'none' ? 'text-slate-400 dark:text-slate-500' : 'text-slate-950 dark:text-slate-100'}`}>{reading.text}</p>
      <p className={`text-[11px] leading-4 ${reading.kind === 'zero' ? 'font-medium text-slate-700 dark:text-slate-200' : 'text-slate-500 dark:text-slate-400'}`}>{reading.caption}</p>
    </>
  );
}

function CoverageCell({ group }: { group: ComparableGroup }) {
  const reading = coverageReading(group);
  return (
    <>
      <p className="text-lg font-semibold leading-6 tabular-nums text-slate-950 dark:text-slate-100">{reading.text}</p>
      <div className="mt-1"><ProportionBar part={group.measured} total={group.users} label={`Couverture : ${reading.caption}`} /></div>
      <p className="mt-1 text-[11px] leading-4 text-slate-500 dark:text-slate-400">{reading.caption}</p>
    </>
  );
}

function GroupItem({ group, summary, organization }: { group: ComparableGroup; summary: GroupsSummary; organization: number | null }) {
  const band = BAND_META[group.band];
  const BandIcon = band.icon;
  const extreme = extremeOfGroup(group, summary);
  return (
    <li className="relative transition-colors hover:bg-slate-50 has-[:focus-visible]:bg-slate-50 has-[:focus-visible]:ring-2 has-[:focus-visible]:ring-inset has-[:focus-visible]:ring-violet-400 dark:hover:bg-slate-800/50 dark:has-[:focus-visible]:bg-slate-800/50">
      <div className={`grid grid-cols-2 gap-x-4 gap-y-4 px-5 py-5 sm:grid-cols-4 sm:px-6 ${COLUMNS} @4xl:items-center`}>
        <div className="col-span-full min-w-0 @4xl:col-span-1">
          <Link href={`/risk/groups/${group.groupId}`} aria-label={`${group.name} : ouvrir le détail du groupe`} className="group/link flex items-center gap-1 text-base font-bold leading-6 text-slate-950 outline-none after:absolute after:inset-0 dark:text-slate-100">
            <span className="min-w-0 [overflow-wrap:anywhere] group-hover/link:underline group-hover/link:decoration-slate-400 group-hover/link:underline-offset-4">{group.name}</span>
            <ChevronRight size={16} aria-hidden className="shrink-0 text-slate-400 transition-transform group-hover/link:translate-x-0.5 motion-reduce:transition-none @4xl:hidden dark:text-slate-500" />
          </Link>
          {extreme && <p className="mt-0.5 text-[11px] leading-4 text-slate-500 dark:text-slate-400">{extreme === 'lowest' ? 'Maturité la plus basse' : 'Maturité la plus haute'}</p>}
        </div>

        <div className="col-span-full min-w-0 @4xl:col-span-1">
          <div className="flex items-end justify-between gap-3">
            <p className="flex items-baseline gap-1"><span className="text-3xl font-bold leading-none tracking-tight tabular-nums text-slate-950 dark:text-white">{group.maturity}</span><span className="text-xs text-slate-500 dark:text-slate-400">/ 100</span></p>
            <span className={`inline-flex items-center gap-1 text-xs font-bold ${band.text}`}><BandIcon size={13} aria-hidden />{band.label}</span>
          </div>
          <div className="mt-3"><MaturityGauge value={group.maturity} band={group.band} organization={organization} label={gaugeLabel(group, organization)} /></div>
        </div>

        <Fact label="Évolution"><EvolutionCell evolution={group.evolution} /></Fact>
        <Fact label="À travailler"><FocusCell group={group} /></Fact>
        <Fact label="Signalements"><ReportingCell rate={group.reportingRate} /></Fact>
        <Fact label="Couverture"><CoverageCell group={group} /></Fact>
        <ChevronRight size={16} aria-hidden className="hidden text-slate-300 @4xl:block dark:text-slate-600" />
      </div>
    </li>
  );
}

const TITLE = 'text-xs font-semibold text-slate-600 dark:text-slate-300';

/** The main block: one row per comparable group, in the order chosen, on one shared scale. Titles only exist where the columns do. */
export function GroupComparison({ groups, summary, organization }: { groups: ComparableGroup[]; summary: GroupsSummary; organization: number | null }) {
  return (
    <div className={`${PANEL} @container`}>
      <div className={`hidden items-start gap-x-4 border-b border-slate-100 px-6 py-3 @4xl:grid ${COLUMNS} dark:border-slate-800`}>
        <span className={TITLE}>Groupe</span>
        <div>
          <span className={`${TITLE} inline-flex items-center gap-1`}>Maturité cyber humaine<InfoTip term="maturity" /></span>
          <div className="relative mt-1 h-4 text-[11px] tabular-nums text-slate-500 dark:text-slate-400" aria-hidden>
            <span className="absolute left-0">0</span>
            {SCALE_TICKS.map((t) => <span key={t} className="absolute -translate-x-1/2" style={{ left: `${t}%` }}>{t}</span>)}
            <span className="absolute right-0">100</span>
          </div>
        </div>
        <span className={`${TITLE} inline-flex items-center gap-1`}>Évolution<InfoTip term="evolution" /></span>
        <span className={`${TITLE} inline-flex items-center gap-1`}>À travailler<InfoTip term="focus" /></span>
        <span className={`${TITLE} inline-flex items-center gap-1`}>Signalements<InfoTip term="reporting" /></span>
        <span className={`${TITLE} inline-flex items-center gap-0.5`}>Couverture<InfoTip term="coverage" align="end" /></span>
        <span aria-hidden />
      </div>
      <ul aria-label="Groupes comparés" className="divide-y divide-slate-100 dark:divide-slate-800">
        {groups.map((g) => <GroupItem key={g.groupId} group={g} summary={summary} organization={organization} />)}
      </ul>
      <p className="flex flex-wrap items-center gap-x-5 gap-y-1 border-t border-slate-100 px-5 py-3 text-[11px] leading-4 text-slate-500 sm:px-6 dark:border-slate-800 dark:text-slate-400">
        {organization !== null && <span className="inline-flex items-center gap-1.5"><span aria-hidden className="h-3.5 w-[3px] rounded-full bg-slate-900 dark:bg-slate-100" />Repère : l’ensemble de l’organisation ({organization})</span>}
        <span className="inline-flex items-center gap-1.5"><span aria-hidden className="h-3.5 w-0.5 border-x border-slate-300 bg-white dark:border-slate-600 dark:bg-slate-900" />Seuils : {SCALE_TICKS.join(' et ')}</span>
        <span>La couverture et la maturité sont deux mesures distinctes : une couverture faible rend le score moins représentatif du groupe.</span>
      </p>
    </div>
  );
}
