"use client";

import { CheckCircle2, Circle } from 'lucide-react';
import type { EnabledHub, MePosition } from '../../lib/gamification-types';
import { plural } from '../../lib/league-format';

const FAMILIES = [
  { id: 'REFLEX', label: 'Réflexes', hint: 'signaler, ne pas cliquer sur une simulation' },
  { id: 'LEARNING', label: 'Formation', hint: 'terminer un cours ou un quiz' },
  { id: 'CHALLENGE', label: 'Défis', hint: 'relever un défi' },
] as const;
const REGULARITY_TARGET = 4;

/** Six months of points as thin bars (single hue, current month emphasised) with a table alternative for assistive tech. */
function History({ history }: { history: MePosition['history'] }) {
  const max = Math.max(1, ...history.map((h) => h.score));
  const summary = history.map((h) => `${h.label} : ${h.score} points`).join(', ');
  return (
    <figure>
      <div role="img" aria-label={`Points par mois. ${summary}`} className="flex h-36 items-end gap-2 sm:gap-3">
        {history.map((h, i) => {
          const current = i === history.length - 1;
          return (
            <div key={h.key} title={`${h.label} : ${h.score} pts`} className="flex h-full min-w-0 flex-1 flex-col items-center justify-end gap-1.5">
              <span className={`text-[11px] font-semibold tabular-nums ${current ? 'text-slate-900 dark:text-slate-100' : 'text-slate-500 dark:text-slate-400'}`}>{h.score}</span>
              <span className="flex w-full flex-1 items-end justify-center">
                <span className={`lx-bar-up w-4 rounded-t-md sm:w-5 ${current ? 'bg-violet-600 dark:bg-violet-400' : 'bg-violet-300 dark:bg-violet-800'}`} style={{ height: `${Math.max(3, (h.score / max) * 100)}%` }} />
              </span>
              <span className="w-full truncate text-center text-[11px] text-slate-500 dark:text-slate-400">{h.label.split(' ')[0].slice(0, 4)}{h.label.split(' ')[0].length > 4 ? '.' : ''}</span>
            </div>
          );
        })}
      </div>
      <table className="sr-only">
        <caption>Points par mois</caption>
        <thead><tr><th scope="col">Mois</th><th scope="col">Points</th></tr></thead>
        <tbody>{history.map((h) => <tr key={h.key}><th scope="row">{h.label}</th><td>{h.score}</td></tr>)}</tbody>
      </table>
    </figure>
  );
}

/** "Comment mon score se construit": the actual maths of the person's month, in plain words, and what would add to it. */
export function ProgressPanel({ me, hub }: { me: MePosition; hub: EnabledHub }) {
  const b = me.breakdown;
  const summary = hub.ruleSummary;
  const missing = FAMILIES.filter((f) => !b.families.includes(f.id));
  const varietyGain = b.families.length === 1 ? 10 : b.families.length === 2 ? summary.varietyMaxPercent - 10 : 0;
  const hasScore = me.score > 0;
  return (
    <section aria-labelledby="league-progress" className="rounded-3xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-5 sm:p-6">
      <h2 id="league-progress" className="text-lg font-bold text-slate-950 dark:text-slate-100">Ma progression</h2>
      <p className="mt-0.5 text-sm text-slate-500 dark:text-slate-400">Six derniers mois, et comment se construit votre score de {hub.season.label}.</p>
      <div className="mt-5 grid gap-6 lg:grid-cols-2">
        <History history={me.history} />
        <div>
          {!hasScore ? (
            <p className="rounded-2xl bg-slate-50 dark:bg-slate-800 p-4 text-sm leading-6 text-slate-600 dark:text-slate-400">Votre décomposition apparaît dès votre premier point du mois.</p>
          ) : (
            <dl className="space-y-2.5 text-sm">
              <div className="flex items-baseline justify-between gap-3"><dt className="text-slate-600 dark:text-slate-400">Points de base</dt><dd className="font-semibold tabular-nums text-slate-900 dark:text-slate-100">{b.base}</dd></div>
              {b.reduced > 0 && <div className="flex items-baseline justify-between gap-3"><dt className="text-slate-500 dark:text-slate-400">Au-delà de {summary.reducedValueActions} actions du même type par semaine <span className="text-xs">(plafond)</span></dt><dd className="tabular-nums text-slate-500 dark:text-slate-400">{b.reduced} pts non comptés</dd></div>}
              <div className="flex items-baseline justify-between gap-3"><dt className="text-slate-600 dark:text-slate-400">Bonus de régularité</dt><dd className="font-semibold tabular-nums text-slate-900 dark:text-slate-100">+{Math.round(b.regularityBonus * 100)} %</dd></div>
              <div className="flex items-baseline justify-between gap-3"><dt className="text-slate-600 dark:text-slate-400">Bonus de variété</dt><dd className="font-semibold tabular-nums text-slate-900 dark:text-slate-100">+{Math.round(b.varietyBonus * 100)} %</dd></div>
              <div className="flex items-baseline justify-between gap-3 border-t border-slate-100 dark:border-slate-800 pt-2.5"><dt className="font-semibold text-slate-900 dark:text-slate-100">Score de la saison</dt><dd className="text-lg font-bold tabular-nums text-violet-700 dark:text-violet-300">{me.score} pts</dd></div>
            </dl>
          )}
          <div className="mt-5 grid gap-4 sm:grid-cols-2">
            <div>
              <p className="text-xs font-semibold text-slate-500 dark:text-slate-400">Régularité</p>
              <p className="mt-1.5 flex items-center gap-1.5" aria-label={`${b.activeWeeks} semaines actives sur ${REGULARITY_TARGET}`}>
                {Array.from({ length: REGULARITY_TARGET }, (_, i) => (i < b.activeWeeks ? <CheckCircle2 key={i} size={20} className="text-violet-600 dark:text-violet-400" aria-hidden /> : <Circle key={i} size={20} className="text-slate-300 dark:text-slate-600" aria-hidden />))}
              </p>
              <p className="mt-1 text-xs text-slate-500 dark:text-slate-400">{plural(b.activeWeeks, 'semaine active', 'semaines actives')} · +{summary.regularityPerWeekPercent} % par semaine de plus, jusqu’à +{summary.regularityMaxPercent} %</p>
            </div>
            <div>
              <p className="text-xs font-semibold text-slate-500 dark:text-slate-400">Variété</p>
              <ul className="mt-1.5 flex flex-wrap gap-1.5">
                {FAMILIES.map((f) => {
                  const on = b.families.includes(f.id);
                  return <li key={f.id} className={`inline-flex items-center gap-1 rounded-full px-2.5 py-1 text-xs font-semibold ${on ? 'bg-violet-100 text-violet-800 dark:bg-violet-500/20 dark:text-violet-200' : 'bg-slate-100 dark:bg-slate-800 text-slate-500 dark:text-slate-400'}`}>{on ? <CheckCircle2 size={12} aria-hidden /> : <Circle size={12} aria-hidden />}{f.label}<span className="sr-only">{on ? ' : fait' : ' : à faire'}</span></li>;
                })}
              </ul>
              <p className="mt-1 text-xs text-slate-500 dark:text-slate-400">Jusqu’à +{summary.varietyMaxPercent} % en mêlant les trois familles.</p>
            </div>
          </div>
          {hasScore && (missing.length > 0 || b.activeWeeks < REGULARITY_TARGET) && (
            <p className="mt-4 rounded-xl bg-violet-50 px-3 py-2.5 text-xs leading-5 text-violet-900 dark:bg-violet-500/10 dark:text-violet-200">
              <span className="font-semibold">Pour aller plus loin : </span>
              {missing.length > 0 ? `${missing[0].hint} ajoute +${varietyGain} % à vos points` : ''}{missing.length > 0 && b.activeWeeks < REGULARITY_TARGET ? ' ; ' : ''}{b.activeWeeks < REGULARITY_TARGET ? `une action une autre semaine ajoute +${summary.regularityPerWeekPercent} %` : ''}.
            </p>
          )}
        </div>
      </div>
    </section>
  );
}
