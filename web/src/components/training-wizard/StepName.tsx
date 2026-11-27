"use client";

import { Field, inputClass } from '../campaign-wizard/ui';
import { NAME_EXAMPLES } from './training-model';

/**
 * Step 1 — the name. One question, one field: the name is what finds the programme again in the list and in its history. A few examples sit under it — one tap puts one in the
 * field, to be changed; none is imposed. The description is plainly optional, a note for the team.
 */
export function StepName({ name, onName, nameError, description, onDescription, onEnter }: {
  name: string;
  onName: (value: string) => void;
  nameError: string | undefined;
  description: string;
  onDescription: (value: string) => void;
  /** Enter in the name field goes to the next step, like a form would. */
  onEnter: () => void;
}) {
  return (
    <div className="space-y-6">
      <div>
        <Field label="Nom du programme" hint="Il apparaît dans la liste des programmes et dans l’historique de chaque cycle." error={nameError}>
          {({ id, describedBy, invalid }) => (
            <input id={id} aria-describedby={describedBy} aria-invalid={invalid} aria-required value={name} onChange={(e) => onName(e.target.value)} onKeyDown={(e) => { if (e.key === 'Enter') { e.preventDefault(); onEnter(); } }} maxLength={255} placeholder="Ex. Formation mensuelle équipe Finance" autoComplete="off" data-autofocus className={inputClass} />
          )}
        </Field>
        <div className="mt-3 flex flex-wrap items-center gap-2">
          <span className="text-sm text-slate-500 dark:text-slate-400">Quelques idées :</span>
          {NAME_EXAMPLES.map((example) => (
            <button key={example} type="button" onClick={() => onName(example)} className="inline-flex min-h-9 items-center rounded-full border border-slate-200 bg-white px-3.5 text-sm font-medium text-slate-700 outline-none transition-colors hover:border-violet-300 hover:bg-violet-50 hover:text-violet-800 focus-visible:ring-2 focus-visible:ring-violet-400 motion-reduce:transition-none dark:border-slate-700 dark:bg-slate-900 dark:text-slate-200 dark:hover:bg-violet-500/10">{example}</button>
          ))}
        </div>
      </div>

      <Field label="Description" optional hint="Une note pour votre équipe : à quoi sert ce programme, à qui il s’adresse.">
        {({ id, describedBy }) => <textarea id={id} aria-describedby={describedBy} value={description} onChange={(e) => onDescription(e.target.value)} rows={3} maxLength={2000} className={`${inputClass.replace('h-11', 'min-h-24')} py-2.5`} />}
      </Field>
    </div>
  );
}
