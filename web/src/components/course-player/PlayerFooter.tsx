"use client";

import { ChevronLeft, ChevronRight, ListOrdered } from 'lucide-react';
import { useState } from 'react';
import { ITEM_TYPE_LABEL } from '../../lib/course-content';
import { Modal } from '../ui/Modal';
import { playerButton } from './PlayerShell';

export type ContentsEntry = { index: number; type: string; title: string; required: boolean; done: boolean };

/** The player's navigation, shared by the real course and the studio's preview so they can never disagree. In free navigation the counter
 * opens the table of contents (every content, what is still to do) and the end of the course is what stays gated, not each step.
 *
 * One row: back on the left, where the learner is in the middle, the forward action — the one coloured button — on the right. When "Suivant" is not available, a line above
 * says why in words (a tooltip does not exist on a phone). On a narrow screen "back" keeps only its arrow, and the forward button takes the room. */
export function PlayerFooter({
  index, total, canGoBack, free, onBack, onNext, nextDisabled, nextTitle, nextLabel, isLast, entries, remaining, onGo,
}: {
  index: number; total: number; canGoBack: boolean; free: boolean;
  onBack: () => void; onNext: () => void; nextDisabled: boolean; nextTitle?: string;
  /** The text of the forward button ("Suivant", "Terminer la formation", "Patientez 5s"…). */
  nextLabel: string; isLast: boolean;
  entries: ContentsEntry[]; remaining: number; onGo: (index: number) => void;
}) {
  const [open, setOpen] = useState(false);
  const counter = `${index + 1} sur ${total}`;
  return (
    <>
      {nextDisabled && nextTitle && <p role="status" className="lx-rise mb-2 text-center text-[13px] leading-5 text-slate-500 dark:text-slate-400">{nextTitle}</p>}
      <div className="flex items-center gap-2 sm:grid sm:grid-cols-[1fr_auto_1fr] sm:gap-3">
        {canGoBack
          ? <button type="button" onClick={onBack} disabled={index <= 0} aria-label="Contenu précédent" className={`${playerButton.back} max-sm:w-11 max-sm:justify-center max-sm:px-0 sm:justify-self-start`}><ChevronLeft size={18} aria-hidden /><span className="max-sm:sr-only">Précédent</span></button>
          : <span aria-hidden className="w-2" />}
        <div className="flex min-w-0 justify-center max-sm:flex-1">
          {total > 0 && (free
            ? <button type="button" onClick={() => setOpen(true)} aria-haspopup="dialog" aria-label={`Sommaire de la formation, contenu ${counter}`} className="inline-flex min-h-11 items-center gap-2 whitespace-nowrap rounded-xl px-3 text-sm font-medium tabular-nums text-slate-600 outline-none transition-colors hover:bg-slate-100 focus-visible:ring-2 focus-visible:ring-violet-400 motion-reduce:transition-none dark:text-slate-300 dark:hover:bg-slate-800"><ListOrdered size={16} aria-hidden />{counter}<span className="sr-only sm:not-sr-only text-slate-400 dark:text-slate-500">· Sommaire</span></button>
            : <span className="whitespace-nowrap text-sm font-medium tabular-nums text-slate-600 dark:text-slate-300"><span className="sr-only">Contenu </span>{counter}</span>)}
        </div>
        <button type="button" onClick={onNext} disabled={nextDisabled} title={nextTitle} className={`${playerButton.next} max-sm:min-w-0 max-sm:flex-1 max-sm:basis-1/2 sm:min-w-[9.5rem] sm:justify-self-end`}>{nextLabel}{isLast || nextLabel.startsWith('Patientez') ? null : <ChevronRight size={18} aria-hidden />}</button>
      </div>
      {free && (
        <Modal open={open} onClose={() => setOpen(false)} title="Sommaire de la formation" description={remaining > 0 ? `Il reste ${remaining} contenu${remaining > 1 ? 's' : ''} à terminer avant de valider la formation.` : 'Tous les contenus obligatoires sont terminés.'} width="md">
          <ol className="space-y-1.5">
            {entries.map((entry) => (
              <li key={entry.index}>
                <button type="button" onClick={() => { onGo(entry.index); setOpen(false); }} aria-current={entry.index === index ? 'step' : undefined}
                  className={`flex w-full items-center gap-3 rounded-xl border px-3 py-2.5 text-left text-sm outline-none transition-colors focus-visible:ring-2 focus-visible:ring-violet-400 ${entry.index === index ? 'border-violet-400 bg-violet-50 dark:border-violet-600 dark:bg-violet-500/10' : 'border-slate-200 hover:bg-slate-50 dark:border-slate-800 dark:hover:bg-slate-800'}`}>
                  <span className="flex h-6 w-6 shrink-0 items-center justify-center rounded-full bg-slate-100 text-[11px] font-bold tabular-nums text-slate-600 dark:bg-slate-800 dark:text-slate-300">{entry.index + 1}</span>
                  <span className="min-w-0 flex-1">
                    <span className="block truncate font-semibold text-slate-800 dark:text-slate-200">{entry.title || ITEM_TYPE_LABEL[entry.type as keyof typeof ITEM_TYPE_LABEL] || entry.type}</span>
                    <span className="block text-[11px] text-slate-500 dark:text-slate-400">{ITEM_TYPE_LABEL[entry.type as keyof typeof ITEM_TYPE_LABEL] ?? entry.type}</span>
                  </span>
                  {entry.required && (entry.done
                    ? <span className="shrink-0 rounded-full bg-emerald-50 px-2 py-0.5 text-[11px] font-semibold text-emerald-800 dark:bg-emerald-500/15 dark:text-emerald-300">Terminé</span>
                    : <span className="shrink-0 rounded-full bg-amber-50 px-2 py-0.5 text-[11px] font-semibold text-amber-800 dark:bg-amber-500/15 dark:text-amber-300">À faire</span>)}
                </button>
              </li>
            ))}
          </ol>
        </Modal>
      )}
    </>
  );
}
