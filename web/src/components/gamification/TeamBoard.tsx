"use client";

import { Users } from 'lucide-react';
import type { TeamsView } from '../../lib/gamification-types';

/** Team ranking on ratios only (participation, reports per simulation, training completion). Small groups are hidden. */
export function TeamBoard({ view }: { view: TeamsView }) {
  if (view.disabled) return <p className="rounded-2xl border border-dashed border-slate-200 dark:border-slate-800 p-6 text-center text-sm text-slate-500 dark:text-slate-400">{view.disabled === 'GAMIFICATION_OFF' ? 'La Cyber League n’est pas activée.' : 'Le classement par équipes est désactivé dans cette organisation.'}</p>;
  if (view.rows.length === 0) {
    return (
      <div className="rounded-2xl border border-dashed border-slate-200 dark:border-slate-800 p-8 text-center">
        <Users size={22} aria-hidden className="mx-auto text-slate-300 dark:text-slate-600" />
        <p className="mt-2 text-sm font-semibold text-slate-700 dark:text-slate-300">Pas encore de classement par équipes</p>
        <p className="mt-1 text-sm text-slate-500 dark:text-slate-400">Une équipe apparaît dès qu’elle compte au moins {view.minTeamSize} personnes{view.hidden > 0 ? ` (${view.hidden} groupe${view.hidden > 1 ? 's' : ''} plus petit${view.hidden > 1 ? 's' : ''} masqué${view.hidden > 1 ? 's' : ''} pour protéger la confidentialité)` : ''}.</p>
      </div>
    );
  }
  return (
    <div>
      <ol className="space-y-2" aria-label="Classement des équipes">
        {view.rows.map((team) => (
          <li key={team.name} className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4">
            <div className="flex items-center gap-3">
              <span className="flex h-8 w-8 items-center justify-center rounded-full bg-slate-100 dark:bg-slate-800 text-sm font-bold text-slate-600 dark:text-slate-400">{team.rank}</span>
              <div className="min-w-0 flex-1"><p className="truncate text-sm font-semibold text-slate-900 dark:text-slate-100">{team.name}</p><p className="text-[11px] text-slate-500 dark:text-slate-400">{team.members} personnes</p></div>
              <p className="text-lg font-bold tabular-nums text-slate-900 dark:text-slate-100">{team.score}<span className="text-xs font-medium text-slate-400 dark:text-slate-500"> /100</span></p>
            </div>
            <div className="mt-3 h-1.5 overflow-hidden rounded-full bg-slate-100 dark:bg-slate-800"><div className="lx-bar h-full rounded-full bg-violet-500" style={{ width: `${team.score}%` }} /></div>
            <dl className="mt-3 grid grid-cols-3 gap-2 text-center text-[11px] text-slate-500 dark:text-slate-400">
              <div><dt title="Part des membres qui ont signalé un message ou suivi une formation sur la période">Participation</dt><dd className="text-sm font-semibold text-slate-800 dark:text-slate-200">{team.participation} %</dd></div>
              <div><dt>Signalements</dt><dd className="text-sm font-semibold text-slate-800 dark:text-slate-200">{team.reportRate === null ? '—' : `${team.reportRate} %`}</dd></div>
              <div><dt>Formations</dt><dd className="text-sm font-semibold text-slate-800 dark:text-slate-200">{team.completion === null ? '—' : `${team.completion} %`}</dd></div>
            </dl>
          </li>
        ))}
      </ol>
      <p className="mt-3 text-[11px] text-slate-400 dark:text-slate-500">Score normalisé par la taille de l’équipe. Participation : part des membres qui ont signalé un message ou suivi une formation sur la période (ne pas cliquer ne suffit pas). Groupes de moins de {view.minTeamSize} personnes masqués.</p>
    </div>
  );
}
