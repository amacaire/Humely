"use client";

import { FileEdit, Pencil, Rocket, Sparkles } from 'lucide-react';
import type { ReactNode, RefObject } from 'react';
import { RadioList } from '../campaign-wizard/ui';
import type { StepKey } from './training-model';

export type RecapRow = { label: string; value: string; detail?: string; step: StepKey };
export type RecapProblem = { code: string; text: string; step: StepKey };

function Row({ row, onEdit }: { row: RecapRow; onEdit: (step: StepKey) => void }) {
  return (
    <li className="flex items-start justify-between gap-4 px-4 py-3.5 sm:px-5">
      <div className="min-w-0">
        <p className="text-sm text-slate-500 dark:text-slate-400">{row.label}</p>
        <p className="mt-0.5 break-words text-[15px] font-semibold text-slate-950 dark:text-slate-100">{row.value}</p>
        {row.detail && <p className="mt-0.5 break-words text-sm leading-5 text-slate-500 dark:text-slate-400">{row.detail}</p>}
      </div>
      <button type="button" onClick={() => onEdit(row.step)} aria-label={`Modifier : ${row.label}`} className="flex min-h-9 shrink-0 items-center gap-1.5 rounded-lg px-2.5 text-sm font-semibold text-violet-700 outline-none hover:bg-violet-50 focus-visible:ring-2 focus-visible:ring-violet-400 dark:text-violet-300 dark:hover:bg-violet-500/10"><Pencil size={13} aria-hidden />Modifier</button>
    </li>
  );
}

/**
 * Step 7 — the whole programme, read once. First in sentences (when, for whom, which courses, who decides), then the six settings each editable in a click. What still blocks creation is
 * listed first, with a way to fix it. Creating and activating are told apart: a draft to check first (its page shows the preview of the first cycle), or activation at once.
 * The preview of the first cycle itself needs the programme to exist: it is not faked here.
 */
export function StepRecap({ sentences, rows, problems, onEdit, problemsRef, activation, onActivation, canActivate, consequence, consequenceTone }: {
  sentences: string[];
  rows: RecapRow[];
  problems: RecapProblem[];
  onEdit: (step: StepKey) => void;
  problemsRef: RefObject<HTMLDivElement | null>;
  /** null when editing: there is no "after creation" to choose. */
  activation: 'DRAFT' | 'ACTIVATE' | null;
  onActivation: (value: 'DRAFT' | 'ACTIVATE') => void;
  canActivate: boolean;
  consequence: ReactNode;
  consequenceTone: 'neutral' | 'warning';
}) {
  return (
    <div className="space-y-6">
      {problems.length > 0 && (
        <div ref={problemsRef} tabIndex={-1} role="alert" className="rounded-xl border border-rose-200 bg-rose-50 px-4 py-3.5 outline-none dark:border-rose-500/30 dark:bg-rose-950/30">
          <p className="text-sm font-semibold text-rose-800 dark:text-rose-200">{problems.length > 1 ? `${problems.length} choses à corriger avant de valider` : 'Une chose à corriger avant de valider'}</p>
          <ul className="mt-2 space-y-1.5">
            {problems.map((p) => (
              <li key={p.code} className="flex flex-wrap items-baseline justify-between gap-x-3 text-sm text-rose-800 dark:text-rose-200">
                <span>{p.text}</span>
                <button type="button" onClick={() => onEdit(p.step)} className="min-h-8 rounded-md px-2 font-semibold underline underline-offset-2 outline-none focus-visible:ring-2 focus-visible:ring-rose-400">Corriger</button>
              </li>
            ))}
          </ul>
        </div>
      )}

      <section aria-label="Le programme en résumé" className="rounded-2xl bg-violet-50/70 px-5 py-4 dark:bg-violet-500/10">
        <p className="mb-1.5 flex items-center gap-1.5 text-xs font-semibold uppercase tracking-wide text-violet-800 dark:text-violet-300"><Sparkles size={13} aria-hidden />En résumé</p>
        <div className="space-y-1.5 text-[15px] leading-6 text-slate-800 dark:text-slate-100">{sentences.map((s) => <p key={s}>{s}</p>)}</div>
      </section>

      <ul aria-label="Les réglages du programme" className="divide-y divide-slate-100 rounded-xl border border-slate-200 dark:divide-slate-800 dark:border-slate-800">
        {rows.map((row) => <Row key={row.label} row={row} onEdit={onEdit} />)}
      </ul>

      {activation !== null && canActivate && (
        <div>
          <p aria-hidden className="mb-2 text-sm font-semibold text-slate-800 dark:text-slate-200">Après la création</p>
          <RadioList
            label="Après la création"
            value={activation}
            onChange={onActivation}
            options={[
              { value: 'DRAFT', title: 'Enregistrer en brouillon', text: 'Rien ne démarre. Vous vérifiez l’aperçu du premier cycle sur la page du programme, puis vous l’activez.', icon: <FileEdit size={16} aria-hidden className="text-slate-400" /> },
              { value: 'ACTIVATE', title: 'Créer et activer', text: 'Le programme démarre à la date choisie, sans autre étape.', icon: <Rocket size={16} aria-hidden className="text-slate-400" /> },
            ]}
          />
        </div>
      )}

      {consequenceTone === 'warning' ? (
        <p role="note" className="flex items-start gap-2.5 rounded-xl border border-amber-200 bg-amber-50 px-4 py-3.5 text-sm leading-5 text-amber-900 dark:border-amber-500/30 dark:bg-amber-950/40 dark:text-amber-200"><Rocket size={16} aria-hidden className="mt-0.5 shrink-0" /><span>{consequence}</span></p>
      ) : (
        <p className="text-sm leading-5 text-slate-600 dark:text-slate-300">{consequence}</p>
      )}
    </div>
  );
}
