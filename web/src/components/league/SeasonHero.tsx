"use client";

import { BookOpen, CalendarDays, CheckCircle2, Flag, Users } from 'lucide-react';
import type { ReactNode } from 'react';
import type { EnabledHub } from '../../lib/gamification-types';
import { plural } from '../../lib/league-format';
import { goalNumbers, seasonProgress } from '../../lib/league-season';
import { Eyebrow, Stat, SURFACE } from './league-ui';

const capitalise = (s: string) => s.charAt(0).toUpperCase() + s.slice(1);

/**
 * The season, at a glance: which month, how far into it we are, who takes part — and, on the right, the goal everybody contributes to whatever their rank.
 * The goal is told in people (« 6 ont agi · 39 nécessaires · 33 de plus »), on a bar drawn on the real 0–100 % scale with the target marked.
 */
export function SeasonHero({ hub, onSeason, onRules, actions }: { hub: EnabledHub; onSeason: (key: string) => void; onRules?: () => void; actions?: ReactNode }) {
  const { season, collective, participants } = hub;
  const progress = seasonProgress(season);
  const goal = collective ? goalNumbers(collective) : null;
  const status = season.closed ? 'Clôturée' : 'En cours';
  const remaining = season.closed ? 'Saison terminée' : season.daysLeft <= 1 ? 'Dernier jour' : `${plural(season.daysLeft, 'jour', 'jours')} restants`;

  return (
    <header className={`${SURFACE} overflow-hidden`}>
      <div className="h-1 bg-[#4F39F6]" aria-hidden />
      <div className="grid gap-8 p-6 sm:p-8 lg:grid-cols-[minmax(0,1fr)_minmax(0,1.1fr)] lg:gap-12">
        <div className="min-w-0">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <Eyebrow>Cyber League · Saison mensuelle</Eyebrow>
            <div className="flex flex-wrap items-center gap-2">
              <label htmlFor="league-season" className="sr-only">Saison</label>
              <select id="league-season" value={season.key} onChange={(e) => onSeason(e.target.value)} className="min-h-10 rounded-xl border border-slate-200 bg-white px-3 text-sm font-semibold text-slate-800 outline-offset-2 hover:border-violet-300 focus-visible:outline-2 focus-visible:outline-[#4F39F6] dark:border-slate-700 dark:bg-slate-900 dark:text-slate-200">
                {season.available.map((s, i) => <option key={s.key} value={s.key}>{capitalise(s.label)}{i === 0 ? ' (en cours)' : ''}</option>)}
              </select>
              {actions}
            </div>
          </div>
          <h2 className="mt-3 flex flex-wrap items-center gap-x-4 gap-y-2 text-4xl font-bold tracking-tight text-slate-950 sm:text-5xl dark:text-slate-50">
            {capitalise(season.label)}
            <span className={`inline-flex items-center rounded-full px-3 py-1 text-xs font-bold uppercase tracking-wide ${season.closed ? 'bg-slate-100 text-slate-700 dark:bg-slate-800 dark:text-slate-300' : 'bg-emerald-50 text-emerald-800 dark:bg-emerald-500/15 dark:text-emerald-300'}`}>{status}</span>
          </h2>

          <div className="mt-6">
            <div className="flex flex-wrap items-baseline justify-between gap-2 text-sm">
              <p className="inline-flex items-center gap-1.5 font-semibold text-slate-900 dark:text-slate-100"><CalendarDays size={15} aria-hidden className="text-slate-500" />{remaining}</p>
              <p className="tabular-nums text-xs text-slate-600 dark:text-slate-400">{season.closed ? `${progress.totalDays} jours` : `Jour ${Math.min(progress.totalDays, progress.elapsedDays + 1)} sur ${progress.totalDays}`}</p>
            </div>
            <div className="mt-2 h-1.5 overflow-hidden rounded-full bg-slate-100 dark:bg-slate-800" role="progressbar" aria-valuemin={0} aria-valuemax={100} aria-valuenow={progress.elapsedPercent} aria-label="Avancement de la saison dans le mois">
              <div className="lx-bar h-full rounded-full bg-slate-500 dark:bg-slate-400" style={{ width: `${progress.elapsedPercent}%` }} />
            </div>
          </div>

          <dl className="mt-6 grid grid-cols-2 gap-6 border-t border-slate-100 pt-6 dark:border-slate-800">
            <Stat value={participants} label={`${participants > 1 ? 'participants' : 'participant'} au classement`} />
            <Stat value={collective?.participants ?? 0} label={(collective?.participants ?? 0) > 1 ? 'personnes ont gagné des points' : 'personne a gagné des points'} />
          </dl>
          {onRules && (
            <button type="button" onClick={onRules} className="mt-6 inline-flex min-h-10 items-center gap-2 rounded-xl border border-slate-200 px-3.5 text-sm font-semibold text-slate-800 outline-offset-2 hover:border-violet-300 hover:text-violet-700 focus-visible:outline-2 focus-visible:outline-violet-500 dark:border-slate-700 dark:text-slate-200 dark:hover:border-violet-500 dark:hover:text-violet-300"><BookOpen size={15} aria-hidden />Règles du jeu</button>
          )}
        </div>

        {collective && goal && (
          <section aria-labelledby="league-goal" className="min-w-0 border-t border-slate-100 pt-8 lg:border-l lg:border-t-0 lg:pl-12 lg:pt-0 dark:border-slate-800">
            <p className="flex items-center gap-2 text-sm font-bold text-slate-950 dark:text-slate-100"><Flag size={15} aria-hidden className="text-[#4F39F6] dark:text-[#a5a0ff]" /><span id="league-goal">Objectif collectif</span></p>
            <p className="mt-1.5 text-[15px] leading-6 text-slate-700 dark:text-slate-300">{collective.target} % des collaborateurs signalent un message ou se forment ce mois-ci.</p>

            <p className="mt-6 flex items-baseline gap-2">
              <span className="text-6xl font-bold tabular-nums leading-none tracking-tight text-slate-950 dark:text-slate-50">{collective.percent}<span className="text-3xl">&nbsp;%</span></span>
              <span className="text-sm text-slate-600 dark:text-slate-400">de l’organisation a agi</span>
            </p>

            <div className="relative mt-5 pt-5">
              <div className="h-3 overflow-hidden rounded-full bg-[#4F39F6]/12 dark:bg-[#4F39F6]/25" role="progressbar" aria-valuemin={0} aria-valuemax={100} aria-valuenow={collective.percent} aria-valuetext={`${collective.percent} % sur un objectif de ${collective.target} %`} aria-label="Objectif collectif de participation">
                <div className={`lx-bar h-full rounded-full ${collective.reached ? 'bg-emerald-600' : 'bg-[#4F39F6]'}`} style={{ width: `${Math.max(collective.participants > 0 ? 1.5 : 0, Math.min(100, collective.percent))}%` }} />
              </div>
              <span aria-hidden className="absolute top-0 flex -translate-x-1/2 flex-col items-center" style={{ left: `${collective.target}%` }}>
                <span className="rounded bg-slate-900 px-1.5 py-0.5 text-[10px] font-bold text-white dark:bg-slate-100 dark:text-slate-900">{collective.target} %</span>
                <span className="h-5 w-px bg-slate-900 dark:bg-slate-100" />
              </span>
            </div>

            <dl className="mt-5 grid grid-cols-3 gap-4">
              <Stat value={goal.contributed} label={goal.contributed > 1 ? 'ont agi' : 'a agi'} tone="accent" />
              <Stat value={goal.needed} label="nécessaires" />
              <Stat value={goal.missing} label={goal.missing > 1 ? 'de plus' : 'de plus'} tone={goal.missing === 0 ? 'good' : 'default'} />
            </dl>
            <p className="mt-4 flex items-start gap-2 text-sm leading-6 text-slate-700 dark:text-slate-300">
              {collective.reached
                ? <><CheckCircle2 size={16} aria-hidden className="mt-1 shrink-0 text-emerald-600 dark:text-emerald-400" /><span className="font-semibold text-emerald-800 dark:text-emerald-300">Objectif atteint : chacun y a contribué.</span></>
                : season.closed
                  ? <><Users size={16} aria-hidden className="mt-1 shrink-0 text-slate-400" />Objectif non atteint ce mois-ci : le mois prochain repart de zéro.</>
                  : <><Users size={16} aria-hidden className="mt-1 shrink-0 text-slate-400" />Encore {plural(goal.missing, 'personne', 'personnes')} pour l’atteindre : un seul bon réflexe suffit.</>}
            </p>
          </section>
        )}
      </div>
    </header>
  );
}
