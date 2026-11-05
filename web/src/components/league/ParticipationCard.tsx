"use client";

import { Trophy, UserCheck } from 'lucide-react';
import { ManagerVisibilityNote } from './ManagerVisibilityNote';

/**
 * Taking part in the rankings is the person's own choice (api: employees.league_opt_in, off by default). Not taking part:
 * their points, badges and history stay theirs, but they appear on no podium, ranking, palmarès or title. Leaving removes
 * them from all of it at once, past months included.
 */
export function ParticipationCard({ optedIn, busy, onChange, managerNames = false }: { optedIn: boolean; busy?: boolean; onChange: (optIn: boolean) => void; managerNames?: boolean }) {
  if (optedIn) {
    return (
      <section aria-label="Participation au classement" className="flex flex-col justify-between gap-3 rounded-2xl border border-emerald-200 bg-emerald-50/60 p-4 sm:flex-row sm:items-center dark:border-emerald-900 dark:bg-emerald-950/30">
        <div className="space-y-2">
          <p className="flex items-start gap-2 text-sm leading-6 text-emerald-900 dark:text-emerald-200"><UserCheck size={16} aria-hidden className="mt-1 shrink-0" />Vous participez au classement : vous pouvez apparaître sur le podium, dans le classement du mois et au palmarès.</p>
          <ManagerVisibilityNote managerNames={managerNames} />
        </div>
        <button type="button" disabled={busy} onClick={() => onChange(false)} className="min-h-10 shrink-0 rounded-xl border border-emerald-300 bg-white px-4 text-xs font-semibold text-emerald-900 outline-offset-2 hover:bg-emerald-50 focus-visible:outline-2 focus-visible:outline-emerald-600 disabled:opacity-50 dark:border-emerald-800 dark:bg-slate-900 dark:text-emerald-200">Ne plus participer</button>
      </section>
    );
  }
  return (
    <section aria-label="Participation au classement" className="flex flex-col justify-between gap-3 rounded-2xl border border-slate-200 bg-white p-4 sm:flex-row sm:items-center dark:border-slate-800 dark:bg-slate-900">
      <div className="max-w-2xl">
        <p className="flex items-center gap-2 text-sm font-bold text-slate-900 dark:text-slate-100"><Trophy size={15} aria-hidden className="text-amber-500" />Vous ne participez pas au classement</p>
        <p className="mt-1 text-xs leading-5 text-slate-600 dark:text-slate-400">Vous n’apparaissez dans aucun classement. Si vous participez, vous pourrez apparaître sur le podium, dans le classement du mois et au palmarès. Vous pourrez arrêter à tout moment : vous disparaîtrez alors aussi des mois passés.</p>
        <ManagerVisibilityNote managerNames={managerNames} className="mt-2" />
      </div>
      <button type="button" disabled={busy} onClick={() => onChange(true)} className="min-h-10 shrink-0 rounded-xl bg-slate-950 px-4 text-xs font-semibold text-white outline-offset-2 hover:bg-slate-800 focus-visible:outline-2 focus-visible:outline-violet-500 disabled:opacity-50 dark:bg-violet-600 dark:hover:bg-violet-500">Participer au classement</button>
    </section>
  );
}
