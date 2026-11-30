"use client";

import { CheckCircle2, Flag } from 'lucide-react';
import type { TeamChallengeView } from '../../lib/gamification-types';

const STATUS: Record<TeamChallengeView['status'], { label: string; tone: string }> = {
  NO_DATA: { label: 'Pas encore de mesure', tone: 'text-slate-500 dark:text-slate-400' },
  IN_PROGRESS: { label: 'En cours', tone: 'text-violet-700 dark:text-violet-300' },
  REACHED: { label: 'Objectif atteint', tone: 'text-emerald-700 dark:text-emerald-300' },
  MISSED: { label: 'Objectif non atteint', tone: 'text-slate-500 dark:text-slate-400' },
};

/** Team challenges: a shared monthly target on a team ratio. Collective only — no individual figure, no points at stake. */
export function TeamChallenges({ rows, intro, bare = false }: { rows: TeamChallengeView[]; intro?: string; /** Without its own heading: shown inside a section that has one. */ bare?: boolean }) {
  if (rows.length === 0) return null;
  return (
    <section aria-labelledby="league-team-challenges" className="space-y-3">
      {!bare && (
        <div>
          <h2 id="league-team-challenges" className="text-xl font-bold tracking-tight text-slate-950 dark:text-slate-100">Défis d’équipe</h2>
          <p className="mt-1 text-sm text-slate-600 dark:text-slate-400">{intro ?? 'Un objectif commun pour l’équipe ce mois-ci. Il se joue ensemble : personne ne gagne ni ne perd de points individuellement.'}</p>
        </div>
      )}
      <ul className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
        {rows.map((c) => {
          const s = STATUS[c.status];
          return (
            <li key={c.id} className="rounded-2xl border border-slate-200 bg-white p-5 dark:border-slate-800 dark:bg-slate-900">
              <p className="flex items-center gap-1.5 text-[11px] font-semibold uppercase tracking-wider text-slate-400 dark:text-slate-500"><Flag size={12} aria-hidden />{c.groupName} · {c.metricLabel}</p>
              <h3 className="mt-1 text-sm font-bold text-slate-900 dark:text-slate-100">{c.title}</h3>
              <p className="mt-1 text-xs leading-5 text-slate-500 dark:text-slate-400">{c.metricHelp}</p>
              <div className="mt-3 flex items-baseline justify-between gap-2">
                <span className={`flex items-center gap-1 text-xs font-semibold ${s.tone}`}>{c.status === 'REACHED' && <CheckCircle2 size={13} aria-hidden />}{s.label}</span>
                <span className="text-sm font-bold tabular-nums text-slate-900 dark:text-slate-100">{c.value === null ? '—' : `${c.value} %`}<span className="text-xs font-medium text-slate-400 dark:text-slate-500"> / {c.target} %</span></span>
              </div>
              <div className="mt-2 h-1.5 overflow-hidden rounded-full bg-slate-100 dark:bg-slate-800" role="progressbar" aria-valuemin={0} aria-valuemax={100} aria-valuenow={c.percent} aria-label={`Progression vers l’objectif : ${c.percent} %`}>
                <div className={`lx-bar h-full rounded-full ${c.status === 'REACHED' ? 'bg-emerald-500' : 'bg-violet-500'}`} style={{ width: `${c.percent}%` }} />
              </div>
            </li>
          );
        })}
      </ul>
    </section>
  );
}
