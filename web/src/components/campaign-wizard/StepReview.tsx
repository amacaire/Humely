"use client";

import { Pencil, Rocket } from 'lucide-react';
import type { ReactNode } from 'react';
import { useT } from '../../lib/i18n';
import { Field, inputClass, Problem } from './ui';
import type { StepKey } from './wizard-model';

export type ReviewRow = { label: string; value: string; detail?: string; step: StepKey };
export type ReviewProblem = { code: string; text: string; step: StepKey };

function Row({ row, onEdit }: { row: ReviewRow; onEdit: (step: StepKey) => void }) {
  const t = useT();
  return (
    <div className="flex items-start justify-between gap-4 px-4 py-3.5 sm:px-5">
      <div className="min-w-0">
        <dt className="text-sm text-slate-500 dark:text-slate-400">{row.label}</dt>
        <dd className="mt-0.5 break-words text-[15px] font-semibold text-slate-950 dark:text-slate-100">{row.value}</dd>
        {row.detail && <dd className="mt-0.5 break-words text-sm leading-5 text-slate-500 dark:text-slate-400">{row.detail}</dd>}
      </div>
      <button type="button" onClick={() => onEdit(row.step)} aria-label={t('Modifier : {label}', { label: row.label })} className="flex min-h-9 shrink-0 items-center gap-1.5 rounded-lg px-2.5 text-sm font-semibold text-violet-700 outline-none hover:bg-violet-50 focus-visible:ring-2 focus-visible:ring-violet-400 dark:text-violet-300 dark:hover:bg-violet-500/10"><Pencil size={13} aria-hidden />{t('Modifier')}</button>
    </div>
  );
}

/**
 * Step 4 — the last look. The name comes first (proposed, one click to change), then every choice in one list, each editable from here; what is still missing is listed with a way
 * to fix it, and what validating will do is said in words. Nothing here is disabled without a reason written next to it.
 */
export function StepReview({
  name, onName, nameError, rows, problems, onEdit, consequence, consequenceTone, problemsRef,
}: {
  name: string;
  onName: (value: string) => void;
  nameError: boolean;
  rows: ReviewRow[];
  problems: ReviewProblem[];
  onEdit: (step: StepKey) => void;
  consequence: ReactNode;
  consequenceTone: 'neutral' | 'warning';
  problemsRef: React.RefObject<HTMLDivElement | null>;
}) {
  const t = useT();
  return (
    <div className="space-y-6">
      <Field label={t('Nom de la campagne')} hint={t('Il apparaît dans la liste de vos campagnes et dans les rapports. Vous pouvez le modifier.')} error={nameError ? t('Donnez un nom à la campagne pour la valider.') : undefined}>
        {({ id, describedBy, invalid }) => <input id={id} aria-describedby={describedBy} aria-invalid={invalid} value={name} onChange={(e) => onName(e.target.value)} placeholder={t('Ex. Simulation de rentrée')} maxLength={255} className={inputClass} />}
      </Field>

      {problems.length > 0 && (
        <div ref={problemsRef} tabIndex={-1} role="alert" className="rounded-xl border border-rose-200 bg-rose-50 px-4 py-3.5 outline-none dark:border-rose-500/30 dark:bg-rose-950/30">
          <p className="text-sm font-semibold text-rose-800 dark:text-rose-200">{t('{count, plural, one {Une chose à corriger avant de valider} other {# choses à corriger avant de valider}}', { count: problems.length })}</p>
          <ul className="mt-2 space-y-1.5">
            {problems.map((p) => (
              <li key={p.code} className="flex flex-wrap items-baseline justify-between gap-x-3 text-sm text-rose-800 dark:text-rose-200">
                <span>{p.text}</span>
                <button type="button" onClick={() => onEdit(p.step)} className="min-h-8 rounded-md px-2 font-semibold underline underline-offset-2 outline-none focus-visible:ring-2 focus-visible:ring-rose-400">{t('Corriger')}</button>
              </li>
            ))}
          </ul>
        </div>
      )}

      <dl className="divide-y divide-slate-100 rounded-xl border border-slate-200 dark:divide-slate-800 dark:border-slate-800">
        {rows.map((row) => <Row key={row.label} row={row} onEdit={onEdit} />)}
      </dl>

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

export { Problem };
