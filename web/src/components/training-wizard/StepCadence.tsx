"use client";

import { AlertTriangle, CalendarClock } from 'lucide-react';
import { Field, inputClass, RadioList } from '../campaign-wizard/ui';
import { FREQUENCIES, type Frequency, type IssueCode } from './training-model';

export function LockedNotice() {
  return (
    <p role="note" className="flex items-start gap-2.5 rounded-xl border border-amber-200 bg-amber-50 px-4 py-3 text-sm leading-5 text-amber-900 dark:border-amber-500/30 dark:bg-amber-950/40 dark:text-amber-200">
      <AlertTriangle size={16} aria-hidden className="mt-0.5 shrink-0" />
      <span>Ce programme est actif. Mettez-le en pause pour modifier sa cadence, son audience, ses formations ou ses règles.</span>
    </p>
  );
}

/**
 * Step 2 — the rhythm. One choice among four, then the date of the first cycle, read in the ORGANISATION's time zone (the server takes the recurring hour from it): the sentence under the
 * field says exactly when the first cycle will run and that the next ones follow at the same hour. No second date is promised — only the server computes those.
 * Editing a programme that exists hides the date: the next cycle is recalculated by the server, a date typed here would promise something it does not do.
 */
export function StepCadence({ frequency, onFrequency, locked, isEdit, startAt, onStartAt, minDate, zoneLabel, startHuman, issues }: {
  frequency: Frequency;
  onFrequency: (value: Frequency) => void;
  locked: boolean;
  isEdit: boolean;
  startAt: string;
  onStartAt: (value: string) => void;
  minDate: string;
  zoneLabel: string;
  startHuman: string | null;
  issues: IssueCode[];
}) {
  const every = FREQUENCIES.find((f) => f.value === frequency)?.every ?? '';
  const error = issues.includes('start-past') ? 'Cette date est déjà passée : choisissez un moment dans le futur.' : issues.includes('start-missing') ? 'Choisissez la date et l’heure du premier cycle pour continuer.' : undefined;
  return (
    <div className="space-y-7">
      {locked && <LockedNotice />}
      <div>
        <p aria-hidden className="mb-2 text-sm font-semibold text-slate-800 dark:text-slate-200">À quel rythme ?</p>
        <RadioList label="Fréquence des cycles" value={frequency} onChange={onFrequency} columns={2} disabled={locked} options={FREQUENCIES.map((f) => ({ value: f.value, title: f.label, text: f.text }))} />
      </div>
      {isEdit ? (
        <p className="text-sm leading-5 text-slate-500 dark:text-slate-400">Le prochain cycle est recalculé automatiquement, à la même heure que le précédent.</p>
      ) : (
        <div className="space-y-3">
          <Field label="Premier cycle" hint={`Heure de ${zoneLabel}, le fuseau de votre organisation.`} error={error}>
            {({ id, describedBy, invalid }) => <input id={id} aria-describedby={describedBy} aria-invalid={invalid} type="datetime-local" min={minDate} value={startAt} onChange={(e) => onStartAt(e.target.value)} className={`${inputClass} max-w-xs`} />}
          </Field>
          {startHuman && (
            <p aria-live="polite" className="flex items-start gap-3 rounded-xl bg-violet-50/70 px-4 py-3 text-sm leading-5 text-slate-700 dark:bg-violet-500/10 dark:text-slate-200">
              <CalendarClock size={17} aria-hidden className="mt-0.5 shrink-0 text-violet-700 dark:text-violet-300" />
              <span>Le premier cycle aura lieu le <span className="font-semibold text-slate-950 dark:text-slate-50">{startHuman}</span>, puis {every} à la même heure.</span>
            </p>
          )}
          <p className="text-sm leading-5 text-slate-500 dark:text-slate-400">Les envois partent pendant les heures d’envoi de l’organisation (Paramètres → Général) : un cycle prévu en dehors attend leur ouverture. Si vous activez le programme après cette date, il démarre au cycle suivant.</p>
        </div>
      )}
    </div>
  );
}
