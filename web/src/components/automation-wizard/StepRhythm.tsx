"use client";

import { AlertTriangle } from 'lucide-react';
import { Field, inputClass, RadioList } from '../campaign-wizard/ui';
import { FREQUENCIES, type Frequency, type IssueCode } from './automation-model';

export function LockedNotice() {
  return (
    <p role="note" className="flex items-start gap-2.5 rounded-xl border border-amber-200 bg-amber-50 px-4 py-3 text-sm leading-5 text-amber-900 dark:border-amber-500/30 dark:bg-amber-950/40 dark:text-amber-200">
      <AlertTriangle size={16} aria-hidden className="mt-0.5 shrink-0" />
      <span>Cette automatisation est active. Mettez-la en pause pour modifier sa cadence, son audience ou sa formation après simulation.</span>
    </p>
  );
}

/**
 * Step 1 — when. The frequency is one plain choice among four; the first campaign is a date confirmed in a sentence (the organisation's time zone included, then "à la même heure").
 * Editing an automation that already exists hides the date: the next campaign is recalculated by the server, a date typed here would promise something it does not do.
 */
export function StepRhythm({
  frequency, onFrequency, locked, isEdit, startAt, onStartAt, minDate, zoneLabel, startHuman, issues,
}: {
  frequency: Frequency;
  onFrequency: (value: Frequency) => void;
  locked: boolean;
  isEdit: boolean;
  startAt: string;
  onStartAt: (value: string) => void;
  minDate: string;
  zoneLabel: string;
  /** The first campaign in words, null until a valid future one is typed. */
  startHuman: string | null;
  issues: IssueCode[];
}) {
  const every = FREQUENCIES.find((f) => f.value === frequency)?.every ?? '';
  const error = issues.includes('start-past') ? 'Cette date est déjà passée : choisissez un moment dans le futur.' : issues.includes('start-missing') ? 'Choisissez la date et l’heure de la première campagne pour continuer.' : undefined;
  return (
    <div className="space-y-7">
      {locked && <LockedNotice />}
      <div>
        <p aria-hidden className="mb-2 text-sm font-semibold text-slate-800 dark:text-slate-200">Fréquence des campagnes</p>
        <RadioList label="Fréquence des campagnes" value={frequency} onChange={onFrequency} columns={2} disabled={locked} options={FREQUENCIES.map((f) => ({ value: f.value, title: f.label }))} />
      </div>
      {isEdit ? (
        <p className="text-sm leading-5 text-slate-500 dark:text-slate-400">La prochaine campagne est recalculée automatiquement, à la même heure que la précédente.</p>
      ) : (
        <Field
          label="Première campagne"
          hint={startHuman ? <>Elle partira le <span className="font-medium text-slate-700 dark:text-slate-200">{startHuman}</span>, puis {every} à la même heure.</> : `Heure de ${zoneLabel}, le fuseau de votre organisation. Les campagnes suivantes partent à la même heure.`}
          error={error}
        >
          {({ id, describedBy, invalid }) => (
            <input id={id} aria-describedby={describedBy} aria-invalid={invalid} type="datetime-local" min={minDate} value={startAt} onChange={(e) => onStartAt(e.target.value)} className={`${inputClass} max-w-xs`} />
          )}
        </Field>
      )}
    </div>
  );
}
