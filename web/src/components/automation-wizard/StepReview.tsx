"use client";

import { FileEdit, Pencil, Rocket } from 'lucide-react';
import type { ReactNode, RefObject } from 'react';
import { Field, inputClass, RadioList } from '../campaign-wizard/ui';
import type { StepKey } from './automation-model';

export type ReviewRow = { label: string; value: string; detail?: string; step: StepKey };
export type ReviewProblem = { code: string; text: string; step: StepKey };

function Row({ row, onEdit }: { row: ReviewRow; onEdit: (step: StepKey) => void }) {
  return (
    <div className="flex items-start justify-between gap-4 px-4 py-3.5 sm:px-5">
      <div className="min-w-0">
        <dt className="text-sm text-slate-500 dark:text-slate-400">{row.label}</dt>
        <dd className="mt-0.5 break-words text-[15px] font-semibold text-slate-950 dark:text-slate-100">{row.value}</dd>
        {row.detail && <dd className="mt-0.5 break-words text-sm leading-5 text-slate-500 dark:text-slate-400">{row.detail}</dd>}
      </div>
      <button type="button" onClick={() => onEdit(row.step)} aria-label={`Modifier : ${row.label}`} className="flex min-h-9 shrink-0 items-center gap-1.5 rounded-lg px-2.5 text-sm font-semibold text-violet-700 outline-none hover:bg-violet-50 focus-visible:ring-2 focus-visible:ring-violet-400 dark:text-violet-300 dark:hover:bg-violet-500/10"><Pencil size={13} aria-hidden />Modifier</button>
    </div>
  );
}

/**
 * Step 4 — the last look. The name is proposed and one click from being changed, the optional description sits right under it, then every choice in one list (each editable from here).
 * What is still missing is listed with a way to fix it. When creating, the person decides what happens next — a draft to check first, or straight activation — and the consequence is said in words.
 */
export function StepReview({
  name, onName, nameError, description, onDescription, rows, problems, onEdit, problemsRef, activation, onActivation, canActivate, consequence, consequenceTone,
}: {
  name: string;
  onName: (value: string) => void;
  nameError: string | undefined;
  description: string;
  onDescription: (value: string) => void;
  rows: ReviewRow[];
  problems: ReviewProblem[];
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
      <Field label="Nom de l’automatisation" hint="Il apparaît dans la liste des automatisations et dans les campagnes qu’elle génère. Vous pouvez le modifier." error={nameError}>
        {({ id, describedBy, invalid }) => <input id={id} aria-describedby={describedBy} aria-invalid={invalid} value={name} onChange={(e) => onName(e.target.value)} placeholder="Ex. Simulation mensuelle" maxLength={255} className={inputClass} />}
      </Field>

      <Field label="Description" optional hint="Une note pour votre équipe : à quoi sert cette automatisation.">
        {({ id, describedBy }) => <textarea id={id} aria-describedby={describedBy} value={description} onChange={(e) => onDescription(e.target.value)} rows={2} maxLength={2000} className={`${inputClass.replace('h-11', 'min-h-[5rem] py-2.5')} resize-y`} />}
      </Field>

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

      <dl className="divide-y divide-slate-100 rounded-xl border border-slate-200 dark:divide-slate-800 dark:border-slate-800">
        {rows.map((row) => <Row key={row.label} row={row} onEdit={onEdit} />)}
      </dl>

      {activation !== null && canActivate && (
        <div>
          <p aria-hidden className="mb-2 text-sm font-semibold text-slate-800 dark:text-slate-200">Après la création</p>
          <RadioList
            label="Après la création"
            value={activation}
            onChange={onActivation}
            options={[
              { value: 'DRAFT', title: 'Enregistrer en brouillon', text: 'Rien ne démarre. Vous vérifiez l’aperçu de la première campagne, puis vous l’activez.', icon: <FileEdit size={16} aria-hidden className="text-slate-400" /> },
              { value: 'ACTIVATE', title: 'Créer et activer', text: 'Les campagnes démarrent à la date choisie, sans autre étape.', icon: <Rocket size={16} aria-hidden className="text-slate-400" /> },
            ]}
          />
        </div>
      )}

      {consequenceTone === 'warning' ? (
        <p role="note" className="flex items-start gap-2.5 rounded-xl border border-amber-200 bg-amber-50 px-4 py-3.5 text-sm leading-5 text-amber-900 dark:border-amber-500/30 dark:bg-amber-950/40 dark:text-amber-200">
          <Rocket size={16} aria-hidden className="mt-0.5 shrink-0" /><span>{consequence}</span>
        </p>
      ) : (
        <p className="text-sm leading-5 text-slate-600 dark:text-slate-300">{consequence}</p>
      )}
    </div>
  );
}
