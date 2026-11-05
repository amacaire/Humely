"use client";

import { CYBER_MONTH_TITLE, CyberMonthMedal } from './CyberMonthMedal';

/** The "Employé Cyber du Mois" title, presented like a top badge: what it is, how it is earned, and — when known — how many times. */
export function TitleCard({ holders, wins, minParticipants, minScore }: { holders?: number; wins?: { key: string; label: string }[]; minParticipants: number; minScore: number }) {
  const owned = wins && wins.length > 0;
  return (
    <article className="flex flex-col items-center gap-4 rounded-3xl border border-amber-200 bg-gradient-to-br from-amber-50 via-white to-indigo-50 p-6 dark:border-amber-900/60 dark:from-amber-950/30 dark:via-slate-900 dark:to-slate-900 text-center sm:flex-row sm:text-left">
      <CyberMonthMedal size="lg" count={wins?.length} />
      <div className="min-w-0">
        <p className="text-[11px] font-bold uppercase tracking-[0.16em] text-amber-700 dark:text-amber-300">Titre exclusif</p>
        <h3 className="mt-0.5 text-xl font-bold text-slate-950 dark:text-slate-100">{CYBER_MONTH_TITLE}</h3>
        <p className="mt-1 max-w-xl text-sm leading-6 text-slate-600 dark:text-slate-400">Décerné chaque mois à la personne n°1 de la Cyber League, à la clôture de la saison : au moins {minParticipants} participants et {minScore} points. Il n’y a qu’un lauréat par mois, et le titre peut se gagner plusieurs fois.</p>
        {owned && <p className="mt-2 text-sm font-semibold text-amber-800 dark:text-amber-300">Vos titres : {wins!.map((w) => w.label).join(', ')}</p>}
        {typeof holders === 'number' && <p className="mt-2 text-xs text-slate-500 dark:text-slate-400">{holders === 0 ? 'Pas encore décerné dans cette organisation.' : `${holders} lauréat${holders > 1 ? 's' : ''} dans cette organisation.`}</p>}
      </div>
    </article>
  );
}
