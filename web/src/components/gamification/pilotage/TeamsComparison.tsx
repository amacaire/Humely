"use client";

import { Users } from 'lucide-react';
import { useState } from 'react';
import type { TeamsView } from '../../../lib/gamification-types';
import { leverLabel, sortTeams, teamLevers, type TeamSort } from '../../../lib/league-pilotage';
import { PANEL, PanelHeading } from './parts';

const SORTS: Array<[TeamSort, string]> = [['score', 'Score'], ['participation', 'Participation'], ['reports', 'Signalements'], ['training', 'Formations'], ['name', 'Nom']];

function Bar({ label, value, color }: { label: string; value: number | null; color: string }) {
  return (
    <div className="grid grid-cols-[6.5rem_1fr_2.75rem] items-center gap-2 text-xs">
      <dt className="text-slate-600 dark:text-slate-400">{label}</dt>
      <dd className="h-2 overflow-hidden rounded-full bg-slate-100 dark:bg-slate-800">{value !== null && <span className={`lx-bar block h-full rounded-full ${color}`} style={{ width: `${Math.max(value > 0 ? 2 : 0, value)}%` }} />}</dd>
      <dd className="text-right font-semibold tabular-nums text-slate-900 dark:text-slate-100">{value === null ? '—' : `${value} %`}</dd>
    </div>
  );
}

/**
 * Teams side by side on what is within their reach — participation, reports, training — never as a league table: no rank is attached, nobody is « last », and the order is the
 * viewer's own choice. Each team names its strongest and its most open lever, in neutral words. Teams under the confidentiality threshold are hidden, and the page says how many.
 */
export function TeamsComparison({ view }: { view: TeamsView }) {
  const [sort, setSort] = useState<TeamSort>('score');
  if (view.disabled) return <p className={`${PANEL} text-center text-sm text-slate-700 dark:text-slate-300`}>{view.disabled === 'GAMIFICATION_OFF' ? 'La Cyber League n’est pas activée.' : 'La comparaison par équipes est désactivée dans cette organisation.'}</p>;
  if (view.rows.length === 0) {
    return (
      <div className={`${PANEL} text-center`}>
        <Users size={22} aria-hidden className="mx-auto text-slate-400" />
        <p className="mt-2 text-sm font-semibold text-slate-900 dark:text-slate-100">Pas encore de comparaison par équipes</p>
        <p className="mx-auto mt-1 max-w-xl text-sm leading-6 text-slate-700 dark:text-slate-300">Une équipe apparaît dès qu’elle compte au moins {view.minTeamSize} personnes{view.hidden > 0 ? ` (${view.hidden} groupe${view.hidden > 1 ? 's' : ''} plus petit${view.hidden > 1 ? 's' : ''} masqué${view.hidden > 1 ? 's' : ''} pour protéger la confidentialité)` : ''}. Le seuil est celui de l’organisation.</p>
      </div>
    );
  }
  const rows = sortTeams(view.rows, sort);
  return (
    <section aria-labelledby="pilot-teams" className={PANEL}>
      <PanelHeading id="pilot-teams" title="Les équipes" description="Où l’engagement est le plus fort, et sur quoi chaque équipe peut s’appuyer ou progresser."
        aside={
          <div role="group" aria-label="Trier les équipes par" className="flex flex-wrap gap-1 rounded-xl bg-slate-100 p-1 dark:bg-slate-800">
            {SORTS.map(([id, label]) => <button key={id} type="button" aria-pressed={sort === id} onClick={() => setSort(id)} className={`min-h-9 rounded-lg px-3 text-xs font-semibold outline-offset-2 focus-visible:outline-2 focus-visible:outline-violet-500 ${sort === id ? 'bg-white text-slate-950 shadow-sm dark:bg-slate-900 dark:text-slate-100' : 'text-slate-700 hover:text-slate-950 dark:text-slate-300 dark:hover:text-slate-100'}`}>{label}</button>)}
          </div>
        } />
      <ul className="grid gap-3 lg:grid-cols-2" aria-label="Équipes">
        {rows.map((team) => {
          const levers = teamLevers(team);
          return (
            <li key={team.name} className="rounded-2xl border border-slate-200 p-4 dark:border-slate-700">
              <div className="flex items-baseline justify-between gap-3">
                <p className="min-w-0 truncate text-sm font-bold text-slate-950 dark:text-slate-100">{team.name}<span className="ml-2 text-xs font-normal text-slate-600 dark:text-slate-400">{team.members} personnes</span></p>
                <p className="shrink-0 text-lg font-bold tabular-nums text-slate-950 dark:text-slate-100">{team.score}<span className="text-xs font-medium text-slate-600 dark:text-slate-400"> /100</span></p>
              </div>
              <dl className="mt-3 space-y-1.5">
                <Bar label="Participation" value={team.participation} color="bg-[#4F39F6]" />
                <Bar label="Signalements" value={team.reportRate} color="bg-emerald-500" />
                <Bar label="Formations" value={team.completion} color="bg-sky-500" />
              </dl>
              {levers && <p className="mt-3 text-xs leading-5 text-slate-700 dark:text-slate-300">Point fort : <strong>{leverLabel(levers.strongest)}</strong> · Piste de progrès : <strong>{leverLabel(levers.open)}</strong></p>}
            </li>
          );
        })}
      </ul>
      <p className="mt-4 text-xs leading-5 text-slate-600 dark:text-slate-400">Score normalisé sur 100 : participation 40 %, signalements 40 %, formations 20 % (une part absente est repondérée). La taille de l’équipe n’avantage personne. Participation : part des membres qui ont signalé un message ou suivi une formation sur la période. Les groupes de moins de {view.minTeamSize} personnes sont masqués.</p>
    </section>
  );
}
