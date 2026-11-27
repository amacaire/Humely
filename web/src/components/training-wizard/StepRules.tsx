"use client";

import { Info } from 'lucide-react';
import { LockedNotice } from './StepCadence';
import { Segmented } from './Segmented';
import { CAPS, COOLDOWNS, DEADLINES, REMINDERS, capLabel, cooldownLabel, eligibilitySteps, reminderAllowed, rulesSentence } from './training-model';

function Rule({ title, hint, children }: { title: string; hint: string; children: React.ReactNode }) {
  return (
    <div>
      <p className="text-sm font-semibold text-slate-800 dark:text-slate-200">{title}</p>
      <p className="mb-2.5 mt-0.5 text-sm leading-5 text-slate-500 dark:text-slate-400">{hint}</p>
      {children}
    </div>
  );
}

/**
 * Step 5 — the limits. Four settings, each with the one sentence that says what it does to a person, and a choice of exact values in plain reach. The sentence under them reads the
 * choices back as they stand. How a course is chosen for each person — and why a targeted person may receive nothing — is one click away, in the order the engine applies it.
 */
export function StepRules({ cap, onCap, cooldown, onCooldown, deadline, onDeadline, reminder, onReminder, locked, reminderCleared }: {
  cap: number; onCap: (v: number) => void;
  cooldown: number; onCooldown: (v: number) => void;
  deadline: number; onDeadline: (v: number) => void;
  reminder: number; onReminder: (v: number) => void;
  locked: boolean;
  /** The reminder was removed because the new deadline came before it: said, never silent. */
  reminderCleared: boolean;
}) {
  return (
    <div className="space-y-7">
      {locked && <LockedNotice />}
      <fieldset disabled={locked} className={`min-w-0 space-y-7 border-0 p-0 ${locked ? 'opacity-60' : ''}`}>
        <Rule title="Maximum par semaine" hint="Le plafond de formations qu’une personne peut recevoir sur 7 jours, tous programmes confondus. Une personne qui l’a atteint ne reçoit rien ce cycle.">
          <Segmented label="Maximum de formations par semaine" value={cap} onChange={onCap} options={CAPS.map((n) => ({ value: n, label: capLabel(n) }))} disabled={locked} />
        </Rule>
        <Rule title="Reproposer une formation échouée après" hint="Seule une formation échouée (moins de 50 % au quiz) peut revenir, après ce délai, trois essais au plus.">
          <Segmented label="Délai avant de reproposer une formation échouée" value={cooldown} onChange={onCooldown} options={COOLDOWNS.map((d) => ({ value: d, label: cooldownLabel(d) }))} disabled={locked} />
        </Rule>
        <Rule title="Échéance" hint="Le délai donné à la personne pour terminer sa formation.">
          <Segmented label="Échéance" value={deadline} onChange={onDeadline} options={DEADLINES.map((d) => ({ value: d, label: d === 0 ? 'Aucune' : `${d} jours` }))} disabled={locked} />
        </Rule>
        <Rule title="Relance" hint={deadline > 0 ? `Un nouveau lien est envoyé une seule fois, avant l’échéance (${deadline} jours) : seuls les délais plus courts sont proposés.` : 'Un nouveau lien est envoyé une seule fois à la personne qui n’a pas terminé.'}>
          <Segmented label="Relance" value={reminder} onChange={onReminder} options={REMINDERS.map((d) => ({ value: d, label: d === 0 ? 'Aucune' : `Après ${d} jours`, disabled: !reminderAllowed(deadline, d) }))} disabled={locked} />
          {reminderCleared && <p role="status" className="mt-2.5 flex items-start gap-2 text-sm leading-5 text-amber-800 dark:text-amber-300"><Info size={15} aria-hidden className="mt-0.5 shrink-0" />La relance a été retirée : elle devait partir avant la nouvelle échéance. Choisissez-en une plus courte si vous la souhaitez.</p>}
        </Rule>
      </fieldset>

      <div aria-live="polite" className="rounded-xl bg-violet-50/70 px-4 py-3.5 text-sm leading-5 text-slate-700 dark:bg-violet-500/10 dark:text-slate-200">
        <p className="mb-1 text-xs font-semibold uppercase tracking-wide text-violet-800 dark:text-violet-300">En pratique</p>
        {rulesSentence(cap, cooldown, deadline, reminder)}
      </div>

      <details className="group rounded-xl border border-slate-200 dark:border-slate-800">
        <summary className="flex min-h-11 cursor-pointer list-none items-center justify-between gap-3 rounded-xl px-4 py-2.5 text-sm font-semibold text-slate-800 outline-none focus-visible:ring-2 focus-visible:ring-violet-400 dark:text-slate-200 [&::-webkit-details-marker]:hidden">
          Comment une formation est choisie pour chaque personne
          <span aria-hidden className="text-slate-400 transition-transform group-open:rotate-90 motion-reduce:transition-none">›</span>
        </summary>
        <ol className="space-y-3 border-t border-slate-100 px-4 py-4 dark:border-slate-800">
          {eligibilitySteps(cap, cooldown).map((s, i) => (
            <li key={s.title} className="flex gap-3">
              <span aria-hidden className="mt-0.5 flex size-6 shrink-0 items-center justify-center rounded-full bg-slate-100 text-xs font-semibold text-slate-600 dark:bg-slate-800 dark:text-slate-300">{i + 1}</span>
              <div className="min-w-0"><p className="text-sm font-semibold text-slate-900 dark:text-slate-100">{s.title}</p><p className="mt-0.5 text-sm leading-5 text-slate-600 dark:text-slate-300">{s.text}</p></div>
            </li>
          ))}
        </ol>
      </details>
    </div>
  );
}
