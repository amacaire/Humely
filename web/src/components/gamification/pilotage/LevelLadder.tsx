"use client";

import Link from 'next/link';
import { Info } from 'lucide-react';
import type { Overview } from '../../../lib/gamification-types';
import { ladderOf } from '../../../lib/league-pilotage';
import { BadgeIcon } from '../BadgeIcon';
import { PANEL, PanelHeading } from './parts';

type On = Extract<Overview, { enabled: true }>;

/**
 * Where people stand on the ladder of levels: seven steps from Initié to Cyber Guardian, as columns of the real counts. The level only reflects the XP earned since the
 * launch — it is a progression, never a security level; the page says so. Hidden below the organisation's confidentiality threshold.
 */
export function LevelLadder({ overview }: { overview: On }) {
  const levels = overview.levelDistribution;
  const ladder = levels ? ladderOf(levels) : null;
  const tallest = ladder ? Math.max(1, ...ladder.steps.map((s) => s.count)) : 1;
  return (
    <section aria-labelledby="pilot-levels" className={`${PANEL} flex flex-col`}>
      <PanelHeading id="pilot-levels" title="Où en sont les collaborateurs" description="La progression des profils sur les sept niveaux de la Cyber League." />
      {!ladder ? <p className="text-sm leading-6 text-slate-700 dark:text-slate-300">Affichée dès que {overview.minGroupSize ?? 5} personnes ont un profil (seuil de confidentialité de l’organisation).</p> : (
        <>
          <p className="text-sm leading-6 text-slate-700 dark:text-slate-300">
            {ladder.total === 0 ? 'Aucun profil pour l’instant.' : <>Le niveau le plus fréquent est <strong>{ladder.modal?.name}</strong> ({ladder.modal?.count} {ladder.modal && ladder.modal.count > 1 ? 'profils' : 'profil'}, {ladder.modal?.share} %). {ladder.beyondFirst > 0 ? <><strong>{ladder.beyondFirst} %</strong> des profils ont dépassé le premier niveau.</> : 'Personne n’a encore dépassé le premier niveau.'}</>}
          </p>
          <ol aria-label="Répartition des profils par niveau" className="mt-5 grid flex-1 grid-cols-7 items-end gap-2 sm:gap-3">
            {ladder.steps.map((s, i) => {
              const top = ladder.modal?.level === s.level && s.count > 0;
              return (
                <li key={s.level} className="flex h-full min-w-0 flex-col items-center justify-end gap-1.5 text-center">
                  <span className="text-xs font-bold tabular-nums text-slate-900 dark:text-slate-100">{s.count}</span>
                  <span className="flex h-28 w-full items-end justify-center"><span className={`lx-bar-up block w-full max-w-[2.75rem] rounded-t-lg ${top ? 'bg-[#4F39F6]' : 'bg-violet-300 dark:bg-violet-800'}`} style={{ height: `${Math.max(s.count > 0 ? 6 : 2, (s.count / tallest) * 100)}%`, animationDelay: `${i * 50}ms` }} /></span>
                  <span className="text-[11px] tabular-nums text-slate-600 dark:text-slate-400">{s.share} %</span>
                  <span className="w-full break-words text-[10px] font-semibold leading-tight text-slate-800 sm:text-[11px] dark:text-slate-200" title={`Niveau ${s.level} · ${s.name}`}><span className="block tabular-nums text-slate-500 dark:text-slate-400">{s.level}</span>{s.name}</span>
                </li>
              );
            })}
          </ol>
          <table className="sr-only"><caption>Profils par niveau</caption><thead><tr><th scope="col">Niveau</th><th scope="col">Profils</th><th scope="col">Part</th></tr></thead><tbody>{ladder.steps.map((s) => <tr key={s.level}><th scope="row">{s.level}. {s.name}</th><td>{s.count}</td><td>{s.share} %</td></tr>)}</tbody></table>
          <p className="mt-4 flex items-start gap-1.5 text-xs leading-5 text-slate-600 dark:text-slate-400"><Info size={13} aria-hidden className="mt-0.5 shrink-0" />Le niveau dépend des XP cumulés depuis le début, quelle que soit la période choisie. C’est une progression, pas un niveau de risque.</p>
        </>
      )}
      {overview.badgesUnlocked.length > 0 && (
        <div className="mt-5 border-t border-slate-100 pt-4 dark:border-slate-800">
          <p className="text-xs font-semibold text-slate-700 dark:text-slate-300">Badges les plus débloqués sur la période</p>
          <ul className="mt-2 flex flex-wrap gap-2">
            {overview.badgesUnlocked.slice(0, 4).map((b) => <li key={b.slug} className="inline-flex items-center gap-1.5 rounded-full bg-slate-100 px-2.5 py-1 text-xs font-semibold text-slate-800 dark:bg-slate-800 dark:text-slate-200"><BadgeIcon name={b.icon} size={13} />{b.name} <span className="tabular-nums text-slate-600 dark:text-slate-400">×{b.count}</span></li>)}
          </ul>
          <Link href="/gamification?vue=badges" className="mt-2 inline-block text-xs font-semibold text-violet-700 hover:underline dark:text-violet-300">Voir le catalogue des badges</Link>
        </div>
      )}
    </section>
  );
}
