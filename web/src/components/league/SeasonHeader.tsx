"use client";

import { CalendarDays, CheckCircle2, Users } from 'lucide-react';
import type { ReactNode } from 'react';
import type { EnabledHub } from '../../lib/gamification-types';
import { plural } from '../../lib/league-format';

const capitalise = (s: string) => s.charAt(0).toUpperCase() + s.slice(1);

/** Season banner: which month, how long it lasts, who takes part, and the goal everybody contributes to — whatever their rank. */
export function SeasonHeader({ hub, onSeason, actions }: { hub: EnabledHub; onSeason: (key: string) => void; actions?: ReactNode }) {
  const { season, collective, participants } = hub;
  const missing = collective ? Math.max(0, Math.ceil((collective.target / 100) * collective.population) - collective.participants) : 0;
  return (
    <header className="relative overflow-hidden rounded-3xl border border-slate-200 bg-[linear-gradient(to_bottom_left,rgba(79,57,246,0.16),#ffffff_55%)] p-6 text-slate-900 shadow-sm dark:border-slate-800 dark:bg-[linear-gradient(to_bottom_left,rgba(79,57,246,0.24),#0f172a_60%)] dark:text-slate-100 sm:p-8">
      <div className="relative flex flex-wrap items-start justify-between gap-4">
        <div className="min-w-0">
          <p className="text-[11px] font-bold uppercase tracking-[0.18em] text-[#4F39F6] dark:text-[#a5a0ff]">Cyber League · Saison mensuelle</p>
          <h2 className="mt-1.5 text-3xl font-bold tracking-tight text-slate-900 dark:text-slate-100 sm:text-4xl">{capitalise(season.label)}</h2>
          <p className="mt-2 flex flex-wrap items-center gap-x-4 gap-y-1 text-sm text-slate-600 dark:text-slate-400">
            <span className="inline-flex items-center gap-1.5"><CalendarDays size={15} aria-hidden />{season.closed ? 'Saison clôturée' : season.daysLeft <= 1 ? 'Dernier jour de la saison' : `Il reste ${plural(season.daysLeft, 'jour', 'jours')}`}</span>
            <span className="inline-flex items-center gap-1.5"><Users size={15} aria-hidden />{plural(participants, 'participant', 'participants')} au classement</span>
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <label htmlFor="league-season" className="sr-only">Saison</label>
          <select id="league-season" value={season.key} onChange={(e) => onSeason(e.target.value)} className="min-h-10 rounded-xl border border-slate-200 bg-white px-3 text-sm font-semibold text-slate-800 shadow-sm outline-offset-2 focus-visible:outline-2 focus-visible:outline-[#4F39F6] dark:border-slate-700 dark:bg-slate-900 dark:text-slate-200">
            {season.available.map((s, i) => <option key={s.key} value={s.key}>{capitalise(s.label)}{i === 0 ? ' (en cours)' : ''}</option>)}
          </select>
          {actions}
        </div>
      </div>
      {collective && (
        <div className="relative mt-6">
          <div className="flex flex-wrap items-baseline justify-between gap-2 text-xs text-slate-600 dark:text-slate-400">
            <p className="font-semibold text-slate-900 dark:text-slate-100">Objectif collectif : {collective.target} % des collaborateurs signalent un message ou se forment ce mois-ci</p>
            <p className="tabular-nums">{collective.participants} sur {collective.population} · {collective.percent} %</p>
          </div>
          <div className="relative mt-2 h-2.5 rounded-full bg-[#4F39F6]/15" role="progressbar" aria-valuemin={0} aria-valuemax={100} aria-valuenow={collective.percent} aria-label="Objectif collectif de participation">
            <div className="lx-bar h-full rounded-full bg-[#4F39F6]" style={{ width: `${collective.percent}%` }} />
            <span aria-hidden className="absolute -top-1 w-0.5 rounded bg-slate-700/70 dark:bg-slate-300/80" style={{ left: `${collective.target}%`, height: '18px' }} />
          </div>
          <p className="mt-2 flex items-center gap-1.5 text-xs text-slate-600 dark:text-slate-400">
            {collective.reached ? <><CheckCircle2 size={14} aria-hidden className="text-emerald-600 dark:text-emerald-400" />Objectif atteint : chacun y a contribué.</> : season.closed ? 'Objectif non atteint ce mois-ci : le mois prochain repart de zéro.' : `Encore ${plural(missing, 'personne', 'personnes')} pour l’atteindre : un seul bon réflexe suffit.`}
          </p>
        </div>
      )}
    </header>
  );
}
