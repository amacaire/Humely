// Org-level training settings — same whitelist/clamp/drop-unknown-keys discipline as
// gamification/engine/settings.ts and learning/engine/settings.ts. Two independent shapes stored in
// two JSONB columns on `organizations` (see db/schema.ts): TrainingSettings (toggles + thresholds +
// mandatory courses) and CourseEmailSettings (free-text invitation/reminder e-mail customization) —
// kept apart because they have different validation concerns and different admin pages.

import { MAX_MIN_READ_SECONDS } from '../course-content';

export type TrainingSettings = {
  minPassingScoreEnabled: boolean;
  minPassingScore: number;
  minSlideDwellEnabled: boolean;
  minSlideDwellSeconds: number;
  reminderEnabled: boolean;
  reminderFrequencyDays: number;
  /** Published course ids assigned instantly to every new employee — see EmployeesService.create/importCsv. */
  mandatoryCourseIds: string[];
};

export const DEFAULT_TRAINING_SETTINGS: TrainingSettings = {
  minPassingScoreEnabled: false,
  minPassingScore: 80,
  minSlideDwellEnabled: false,
  minSlideDwellSeconds: 5,
  reminderEnabled: false,
  reminderFrequencyDays: 7,
  mandatoryCourseIds: [],
};

export const REMINDER_FREQUENCY_DAYS = [1, 3, 7, 14, 30] as const;
const MAX_MANDATORY_COURSES = 50;

function isPlainObject(v: unknown): v is Record<string, unknown> {
  return typeof v === 'object' && v !== null && !Array.isArray(v);
}

/** Never trusts input: unknown keys are dropped, a wrong type for a field keeps that field's default
 * rather than failing the whole write — mirrors sanitizeGamificationSettings. */
export function sanitizeTrainingSettings(raw: unknown): { settings: TrainingSettings; errors: string[] } {
  const src = isPlainObject(raw) ? raw : {};
  const errors: string[] = [];
  const settings: TrainingSettings = { ...DEFAULT_TRAINING_SETTINGS };

  if (typeof src.minPassingScoreEnabled === 'boolean') settings.minPassingScoreEnabled = src.minPassingScoreEnabled;
  if (src.minPassingScore !== undefined) {
    if (typeof src.minPassingScore === 'number' && Number.isFinite(src.minPassingScore)) settings.minPassingScore = Math.min(100, Math.max(1, Math.round(src.minPassingScore)));
    else errors.push('Note de réussite minimale invalide (1 à 100).');
  }

  if (typeof src.minSlideDwellEnabled === 'boolean') settings.minSlideDwellEnabled = src.minSlideDwellEnabled;
  if (src.minSlideDwellSeconds !== undefined) {
    if (typeof src.minSlideDwellSeconds === 'number' && Number.isFinite(src.minSlideDwellSeconds)) settings.minSlideDwellSeconds = Math.min(MAX_MIN_READ_SECONDS, Math.max(1, Math.round(src.minSlideDwellSeconds)));
    else errors.push('Délai minimal par diapositive invalide.');
  }

  if (typeof src.reminderEnabled === 'boolean') settings.reminderEnabled = src.reminderEnabled;
  if (src.reminderFrequencyDays !== undefined) {
    if (typeof src.reminderFrequencyDays === 'number' && (REMINDER_FREQUENCY_DAYS as readonly number[]).includes(src.reminderFrequencyDays)) settings.reminderFrequencyDays = src.reminderFrequencyDays;
    else errors.push('Fréquence de rappel invalide.');
  }

  if (src.mandatoryCourseIds !== undefined) {
    if (Array.isArray(src.mandatoryCourseIds) && src.mandatoryCourseIds.every((v) => typeof v === 'string')) {
      settings.mandatoryCourseIds = [...new Set(src.mandatoryCourseIds as string[])].slice(0, MAX_MANDATORY_COURSES);
    } else errors.push('Liste de cours obligatoires invalide.');
  }

  return { settings, errors };
}

/** True when the score meets the organization's bar, or the bar is off, or there is no score to judge yet. */
export function isPassingScore(score: number | null, settings: TrainingSettings): boolean {
  if (!settings.minPassingScoreEnabled || score === null) return true;
  return score >= settings.minPassingScore;
}

/** A floor, never a per-slide override: the author's own `minReadSeconds` always wins if it's already higher. */
export function effectiveMinReadSeconds(perSlide: number | undefined, settings: TrainingSettings): number {
  const floor = settings.minSlideDwellEnabled ? settings.minSlideDwellSeconds : 0;
  return Math.max(perSlide ?? 0, floor);
}

// --- course e-mail customization -------------------------------------------------------------------------------------------

export type CourseEmailSettings = {
  /** true (default) = Humely's own copy and layout, unchanged. false = the fields below are used instead. */
  useDefaultTheme: boolean;
  senderName: string | null;
  senderEmail: string | null;
  invitationSubject: string | null;
  /** Stored for parity with the competitor UI this was ported from, but unused today: no Humely flow e-mails a
   * course invitation triggered by a simulation outcome (training.service.ts's own assign() never sends mail). */
  invitationViaSimulationSubject: string | null;
  reminderSubject: string | null;
  invitationBody: string | null;
  reminderBody: string | null;
};

export const DEFAULT_COURSE_EMAIL_SETTINGS: CourseEmailSettings = {
  useDefaultTheme: true,
  senderName: null,
  senderEmail: null,
  invitationSubject: null,
  invitationViaSimulationSubject: null,
  reminderSubject: null,
  invitationBody: null,
  reminderBody: null,
};

const MAX_SUBJECT_LENGTH = 150;
const MAX_BODY_LENGTH = 4000;
const MAX_SENDER_NAME_LENGTH = 100;
const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

const TEXT_FIELDS: { key: keyof CourseEmailSettings; max: number; label: string }[] = [
  { key: 'senderName', max: MAX_SENDER_NAME_LENGTH, label: 'Nom de l’expéditeur' },
  { key: 'invitationSubject', max: MAX_SUBJECT_LENGTH, label: 'Objet de l’invitation' },
  { key: 'invitationViaSimulationSubject', max: MAX_SUBJECT_LENGTH, label: 'Objet de l’invitation (via simulation)' },
  { key: 'reminderSubject', max: MAX_SUBJECT_LENGTH, label: 'Objet du rappel' },
  { key: 'invitationBody', max: MAX_BODY_LENGTH, label: 'Texte d’invitation' },
  { key: 'reminderBody', max: MAX_BODY_LENGTH, label: 'Texte de rappel' },
];

export function sanitizeCourseEmailSettings(raw: unknown): { settings: CourseEmailSettings; errors: string[] } {
  const src = isPlainObject(raw) ? raw : {};
  const errors: string[] = [];
  const settings: CourseEmailSettings = { ...DEFAULT_COURSE_EMAIL_SETTINGS };

  if (typeof src.useDefaultTheme === 'boolean') settings.useDefaultTheme = src.useDefaultTheme;

  const textSettings = settings as unknown as Record<string, string | null>;
  for (const field of TEXT_FIELDS) {
    const value = src[field.key];
    if (value === undefined) continue;
    if (value === null) { textSettings[field.key] = null; continue; }
    if (typeof value !== 'string' || value.length > field.max) { errors.push(`${field.label} : texte invalide (${field.max} caractères maximum).`); continue; }
    textSettings[field.key] = value.trim() === '' ? null : value;
  }

  if (src.senderEmail !== undefined && src.senderEmail !== null) {
    if (typeof src.senderEmail !== 'string' || (src.senderEmail.trim() !== '' && !EMAIL_RE.test(src.senderEmail.trim()))) errors.push('Adresse e-mail de l’expéditeur invalide.');
    else settings.senderEmail = src.senderEmail.trim() === '' ? null : src.senderEmail.trim();
  }

  return { settings, errors };
}

/** `{{first_name}}` / `{{company_name}}` / `{{course_name}}` only — a tiny, locally-scoped substitution
 * deliberately separate from common/template-renderer.ts (campaign e-mail tokens are a different, larger
 * vocabulary; reusing that engine here risks either leaking campaign-only tokens into course e-mails or vice versa). */
export function substituteCourseEmailTokens(template: string, vars: { firstName: string; companyName: string; courseName: string }): string {
  return template
    .replace(/\{\{\s*first_name\s*\}\}/gi, vars.firstName)
    .replace(/\{\{\s*company_name\s*\}\}/gi, vars.companyName)
    .replace(/\{\{\s*course_name\s*\}\}/gi, vars.courseName);
}
