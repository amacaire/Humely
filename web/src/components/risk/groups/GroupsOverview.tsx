"use client";

import { BAND_META } from '../../../lib/risk';
import { evolutionSentence, headline, namesText, type Extreme, type GroupsSummary } from '../../../lib/risk-groups';
import type { BehaviorFocusEntry } from '../../../lib/risk-groups';
import { PANEL } from '../risk-ui';

function Figure({ label, children, detail }: { label: string; children: React.ReactNode; detail?: React.ReactNode }) {
  return (
    <div className="min-w-0 px-5 py-4 sm:px-6">
      <dt className="text-xs font-medium text-slate-500 dark:text-slate-400">{label}</dt>
      <dd className="mt-1.5">{children}{detail && <div className="mt-1 text-xs leading-5 text-slate-600 dark:text-slate-400">{detail}</div>}</dd>
    </div>
  );
}

function ExtremeFigure({ label, extreme }: { label: string; extreme: Extreme }) {
  const band = BAND_META[extreme.band];
  return (
    <Figure label={label} detail={<span className={`font-semibold ${band.text}`}>{band.label}</span>}>
      <p className="text-3xl font-bold leading-none tracking-tight tabular-nums text-slate-950 dark:text-white">{extreme.value}</p>
      <p className="mt-1.5 text-sm font-semibold leading-5 text-slate-900 [overflow-wrap:anywhere] dark:text-slate-100">{namesText(extreme.names)}</p>
    </Figure>
  );
}

/**
 * A — the situation in one sentence and four figures. Each figure exists only when the data allows it: nobody is « the lowest » among a single group, a behaviour is
 * « the most shared » only when a group names one. Nothing here is a score of its own: every number is one of the rows below.
 */
export function GroupsOverview({ summary, focus }: { summary: GroupsSummary; focus: BehaviorFocusEntry[] }) {
  const top = focus[0] ?? null;
  // « The most often » only when one behaviour clearly comes first: otherwise the page says there is none, rather than crowning the first of a tie.
  const leaders = top ? focus.filter((e) => e.groups.length === top.groups.length) : [];
  const dominant = leaders.length === 1 ? top : null;
  const evolving = summary.evolution.IMPROVING + summary.evolution.STEADY + summary.evolution.DECLINING;
  return (
    <section aria-label="Vue d’ensemble des groupes" className={PANEL}>
      <p className="px-5 pt-5 text-lg font-semibold leading-7 tracking-tight text-slate-950 sm:px-6 dark:text-slate-100">{headline(summary)}</p>
      <dl className="mt-3 grid divide-y divide-slate-100 border-t border-slate-100 sm:grid-cols-2 sm:divide-y-0 lg:grid-cols-4 lg:divide-x dark:divide-slate-800 dark:border-slate-800">
        <Figure label="Groupes comparés" detail={summary.withheld > 0 ? <>{summary.withheld} sans données suffisantes, <a href="#donnees-insuffisantes" className="font-semibold text-violet-700 underline-offset-2 hover:underline dark:text-violet-300">voir pourquoi</a></> : 'Tous les groupes sont analysables'}>
          <p className="flex items-baseline gap-1.5"><span className="text-3xl font-bold leading-none tracking-tight tabular-nums text-slate-950 dark:text-white">{summary.comparable}</span><span className="text-sm text-slate-500 dark:text-slate-400">sur {summary.comparable + summary.withheld}</span></p>
        </Figure>
        {summary.lowest ? <ExtremeFigure label="Maturité la plus basse" extreme={summary.lowest} /> : <Figure label="Maturité la plus basse"><p className="text-sm text-slate-600 dark:text-slate-400">{summary.comparable < 2 ? 'Il faut au moins deux groupes comparables.' : 'Tous les groupes sont au même niveau.'}</p></Figure>}
        {summary.highest ? <ExtremeFigure label="Maturité la plus haute" extreme={summary.highest} /> : <Figure label="Maturité la plus haute"><p className="text-sm text-slate-600 dark:text-slate-400">{summary.comparable < 2 ? 'Il faut au moins deux groupes comparables.' : 'Tous les groupes sont au même niveau.'}</p></Figure>}
        <Figure label="Le plus souvent à travailler" detail={dominant ? (dominant.groups.length === dominant.outOf ? `Dans les ${dominant.outOf} groupes comparés` : `Dans ${dominant.groups.length} groupe${dominant.groups.length > 1 ? 's' : ''} sur ${dominant.outOf}`) : top ? `${leaders.length} comportements à égalité : ${top.groups.length} groupe${top.groups.length > 1 ? 's' : ''} sur ${top.outOf} chacun` : undefined}>
          {dominant ? <p className="text-sm font-bold leading-5 text-violet-800 dark:text-violet-300">{dominant.label}</p> : top ? <p className="text-sm font-semibold leading-5 text-slate-900 dark:text-slate-100">Pas de comportement dominant</p> : <p className="text-sm text-slate-600 dark:text-slate-400">Aucun comportement à renforcer dans les groupes comparés.</p>}
        </Figure>
      </dl>
      {summary.comparable > 0 && (
        <p className="border-t border-slate-100 px-5 py-3 text-xs leading-5 text-slate-600 sm:px-6 dark:border-slate-800 dark:text-slate-400">
          {evolving === 0
            ? 'Évolution : aucun groupe n’est encore comparable dans le temps. Elle n’apparaît que lorsque deux mesures fiables permettent de comparer.'
            : `Évolution : ${evolutionSentence(summary)}.`}
        </p>
      )}
    </section>
  );
}
