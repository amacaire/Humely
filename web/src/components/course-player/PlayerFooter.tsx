"use client";

import { ChevronLeft, ChevronRight, ListOrdered } from 'lucide-react';
import { useState } from 'react';
import { ITEM_TYPE_LABEL } from '../../lib/course-content';
import { Modal } from '../ui/Modal';
import { playerButton } from './PlayerShell';

export type ContentsEntry = { index: number; type: string; title: string; required: boolean; done: boolean };

/** The player's navigation, shared by the real course and the studio's preview so they can never disagree. In free navigation the counter
 * opens the table of contents (every content, what is still to do) and the end of the course is what stays gated, not each step. */
export function PlayerFooter({
  index, total, canGoBack, free, onBack, onNext, nextDisabled, nextTitle, nextLabel, isLast, entries, remaining, onGo,
}: {
  index: number; total: number; canGoBack: boolean; free: boolean;
  onBack: () => void; onNext: () => void; nextDisabled: boolean; nextTitle?: string;
  /** The text of the forward button ("Suivant", "Terminer", "Patientez 5s"…). */
  nextLabel: string; isLast: boolean;
  entries: ContentsEntry[]; remaining: number; onGo: (index: number) => void;
}) {
  const [open, setOpen] = useState(false);
  return (
    <>
      {canGoBack ? <button type="button" onClick={onBack} disabled={index <= 0} className={playerButton.back}><ChevronLeft size={16} aria-hidden />{free ? <><span className="sm:hidden">Retour</span><span className="hidden sm:inline">Retourner en arrière</span></> : 'Retourner en arrière'}</button> : <span aria-hidden className="w-2" />}
      {total > 0 && (free
        ? <button type="button" onClick={() => setOpen(true)} aria-haspopup="dialog" aria-label={`Sommaire de la formation, contenu ${index + 1} sur ${total}`} className="inline-flex min-h-9 items-center gap-1.5 whitespace-nowrap rounded-full px-3 text-xs font-semibold text-slate-500 dark:text-slate-400 outline-none transition-colors hover:bg-slate-100 dark:hover:bg-slate-800 focus-visible:ring-2 focus-visible:ring-violet-400"><ListOrdered size={14} aria-hidden /><span className="sr-only sm:not-sr-only">Sommaire · </span>{index + 1} / {total}</button>
        : <span className="whitespace-nowrap text-xs font-medium text-slate-400 dark:text-slate-500">{index + 1} / {total}</span>)}
      <button type="button" onClick={onNext} disabled={nextDisabled} title={nextTitle} className={playerButton.next}>{nextLabel}{isLast || nextLabel.startsWith('Patientez') ? null : <ChevronRight size={16} aria-hidden />}</button>
      {free && (
        <Modal open={open} onClose={() => setOpen(false)} title="Sommaire de la formation" description={remaining > 0 ? `Il reste ${remaining} contenu${remaining > 1 ? 's' : ''} à terminer avant de valider la formation.` : 'Tous les contenus obligatoires sont terminés.'} width="md">
          <ol className="space-y-1.5">
            {entries.map((entry) => (
              <li key={entry.index}>
                <button type="button" onClick={() => { onGo(entry.index); setOpen(false); }} aria-current={entry.index === index ? 'step' : undefined}
                  className={`flex w-full items-center gap-3 rounded-xl border px-3 py-2.5 text-left text-sm outline-none transition-colors focus-visible:ring-2 focus-visible:ring-violet-400 ${entry.index === index ? 'border-violet-300 bg-violet-50 dark:border-violet-700 dark:bg-violet-500/10' : 'border-slate-200 dark:border-slate-800 hover:bg-slate-50 dark:hover:bg-slate-800'}`}>
                  <span className="flex h-6 w-6 shrink-0 items-center justify-center rounded-full bg-slate-100 dark:bg-slate-800 text-[11px] font-bold tabular-nums text-slate-500 dark:text-slate-400">{entry.index + 1}</span>
                  <span className="min-w-0 flex-1">
                    <span className="block truncate font-semibold text-slate-800 dark:text-slate-200">{entry.title || ITEM_TYPE_LABEL[entry.type as keyof typeof ITEM_TYPE_LABEL] || entry.type}</span>
                    <span className="block text-[11px] text-slate-400 dark:text-slate-500">{ITEM_TYPE_LABEL[entry.type as keyof typeof ITEM_TYPE_LABEL] ?? entry.type}</span>
                  </span>
                  {entry.required && (entry.done
                    ? <span className="shrink-0 rounded-full bg-emerald-50 px-2 py-0.5 text-[11px] font-semibold text-emerald-700">Terminé</span>
                    : <span className="shrink-0 rounded-full bg-amber-50 px-2 py-0.5 text-[11px] font-semibold text-amber-800">À faire</span>)}
                </button>
              </li>
            ))}
          </ol>
        </Modal>
      )}
    </>
  );
}
