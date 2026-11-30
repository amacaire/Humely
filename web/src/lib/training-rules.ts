// What the training rules mean for a collaborator, said from the values themselves — the rules are the API's (`engine/settings.ts`): a score under the bar sends the
// person back to the course with no limit of attempts; the reading delay is a floor that a longer delay set by the course's author overrides; reminders only concern
// courses assigned by hand, to people enrolled for 7 days or more. This file only words them and tells what changed.

import { tr } from './i18n';
import type { TrainingSettings } from './training-settings';

/** The minimum age of an enrolment before it is reminded of (fixed by the server, not a setting). */
export const REMINDER_MIN_AGE_DAYS = 7;
export const PASS_MARK_MIN = 1;
export const PASS_MARK_MAX = 100;
export const DWELL_MIN = 1;
export const DWELL_MAX = 600;
export const DWELL_PRESETS = [5, 10, 20, 30] as const;

export const clamp = (value: number, min: number, max: number): number => Math.min(max, Math.max(min, Math.round(value)));

/** What a given pass mark does. A score just under it is the example that makes the rule concrete. */
export function passMarkConsequence(mark: number, enabled: boolean): string {
  if (!enabled) return tr('Aucun minimum : quel que soit son score, la personne valide le cours.');
  if (mark >= PASS_MARK_MAX) return tr('Seul un score de 100 % valide le cours. En dessous, la personne le recommence, sans limite de tentatives.');
  return tr('Un score de {below} % ne valide pas le cours : la personne le recommence, sans limite de tentatives. À partir de {mark} %, il est validé.', { below: mark - 1, mark });
}

export function dwellConsequence(seconds: number, enabled: boolean): string {
  if (!enabled) return tr('Seuls les délais fixés par les auteurs des cours s’appliquent.');
  return tr('« Suivant » s’active au bout de {count, plural, one {# seconde} other {# secondes}} sur chaque diapositive. Une diapositive dont l’auteur a fixé un délai plus long garde ce délai.', { count: seconds });
}

export type RulesSummaryItem = { key: 'pass' | 'dwell' | 'reminders' | 'mandatory'; label: string; value: string; on: boolean; anchor: string };

/** The four rules in force (the saved ones), one short line each. */
export function rulesSummary(saved: TrainingSettings, mandatoryCount: number): RulesSummaryItem[] {
  return [
    { key: 'pass', label: tr('Réussite'), on: saved.minPassingScoreEnabled, value: saved.minPassingScoreEnabled ? tr('{mark} % minimum', { mark: saved.minPassingScore }) : tr('Pas de minimum'), anchor: 'training-pass-mark' },
    { key: 'dwell', label: tr('Lecture'), on: saved.minSlideDwellEnabled, value: saved.minSlideDwellEnabled ? tr('{seconds} s par diapositive', { seconds: saved.minSlideDwellSeconds }) : tr('Pas de plancher'), anchor: 'training-slide-delay' },
    { key: 'reminders', label: tr('Rappels'), on: saved.reminderEnabled, value: saved.reminderEnabled ? tr('{days, plural, one {Tous les # jour} other {Tous les # jours}}', { days: saved.reminderFrequencyDays }) : tr('Désactivés'), anchor: 'training-reminders' },
    { key: 'mandatory', label: tr('Cours obligatoires'), on: mandatoryCount > 0, value: mandatoryCount > 0 ? tr('{count, plural, one {# cours} other {# cours}}', { count: mandatoryCount }) : tr('Aucun'), anchor: 'training-mandatory' },
  ];
}

/** The parts of the page that differ from what is saved, for the save bar. */
export function changedRuleParts(saved: TrainingSettings, draft: TrainingSettings): string[] {
  const parts: string[] = [];
  if (saved.minPassingScoreEnabled !== draft.minPassingScoreEnabled || saved.minPassingScore !== draft.minPassingScore) parts.push(tr('Note de réussite'));
  if (saved.minSlideDwellEnabled !== draft.minSlideDwellEnabled || saved.minSlideDwellSeconds !== draft.minSlideDwellSeconds) parts.push(tr('Délai de lecture'));
  if (saved.reminderEnabled !== draft.reminderEnabled || saved.reminderFrequencyDays !== draft.reminderFrequencyDays) parts.push(tr('Rappels'));
  if (JSON.stringify(saved.mandatoryCourseIds) !== JSON.stringify(draft.mandatoryCourseIds)) parts.push(tr('Cours obligatoires'));
  return parts;
}

/**
 * Whether « Envoyer un rappel maintenant » may be used. The server sends it with the SAVED settings and refuses it while the automatic reminders are off: the button says so
 * rather than failing, and asks for a save first when the reminder settings on screen are not the saved ones.
 */
export function oneOffReminderState(saved: TrainingSettings, draft: TrainingSettings): { allowed: boolean; reason: string | null } {
  if (!saved.reminderEnabled) return { allowed: false, reason: tr('Disponible quand les rappels automatiques sont activés et enregistrés : l’envoi ponctuel les utilise.') };
  if (saved.reminderEnabled !== draft.reminderEnabled || saved.reminderFrequencyDays !== draft.reminderFrequencyDays) return { allowed: false, reason: tr('Enregistrez d’abord vos modifications de rappels : l’envoi utilise les réglages enregistrés.') };
  return { allowed: true, reason: null };
}
