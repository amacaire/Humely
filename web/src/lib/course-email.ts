// Rules of the course e-mails (invitation and reminder), mirrored from what the API really does — nothing here decides on its own:
// the variables are the three the server substitutes (`substituteCourseEmailTokens`), the limits are the ones it enforces (`sanitizeCourseEmailSettings`), and an empty
// field means « use Humely's text ». The screen only helps people write within those rules and shows what will really be sent.

import { tr, tx } from './i18n';
import type { CourseEmailSettings } from './training-settings';

export const SUBJECT_MAX = 150;
export const BODY_MAX = 4000;
export const SENDER_NAME_MAX = 100;
const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

export type EmailToken = { token: string; name: string; label: string; example: string };

/** The only variables the server replaces, and the example the preview fills each with. */
export const EMAIL_TOKENS: EmailToken[] = [
  { token: '{{first_name}}', name: 'first_name', label: tx('Prénom'), example: 'Camille' },
  { token: '{{company_name}}', name: 'company_name', label: tx('Organisation'), example: '' },
  { token: '{{course_name}}', name: 'course_name', label: tx('Formation'), example: 'Exemple de formation' },
];

const KNOWN = new Set(EMAIL_TOKENS.map((t) => t.name));

/** The `{{name}}` markers of a text that the server does not know: they would reach the collaborator as written. */
export function unknownTokens(text: string): string[] {
  const found: string[] = [];
  for (const match of text.matchAll(/\{\{\s*([^{}]*?)\s*\}\}/g)) {
    const raw = match[0];
    if (!KNOWN.has(match[1].toLowerCase()) && !found.includes(raw)) found.push(raw);
  }
  return found;
}

/** Inserts a variable where the caret is (or replaces the selection) and says where the caret goes next. Returns null if the result would exceed `max`. */
export function insertAtCaret(value: string, start: number, end: number, token: string, max: number): { value: string; caret: number } | null {
  const from = Math.max(0, Math.min(start, value.length));
  const to = Math.max(from, Math.min(end, value.length));
  const next = `${value.slice(0, from)}${token}${value.slice(to)}`;
  return next.length > max ? null : { value: next, caret: from + token.length };
}

export function isValidEmail(value: string): boolean {
  return EMAIL_RE.test(value.trim());
}

export type EmailFieldKey = 'senderName' | 'senderEmail' | 'invitationSubject' | 'invitationBody' | 'reminderSubject' | 'reminderBody';

/** What the API would refuse, said before saving, per field. Only fields that are in use (custom texts) are checked, like the server does for what is sent. */
export function emailErrors(settings: CourseEmailSettings): Partial<Record<EmailFieldKey, string>> {
  const errors: Partial<Record<EmailFieldKey, string>> = {};
  if ((settings.senderName ?? '').length > SENDER_NAME_MAX) errors.senderName = tr('{max} caractères au plus.', { max: SENDER_NAME_MAX });
  const sender = (settings.senderEmail ?? '').trim();
  if (sender !== '' && !isValidEmail(sender)) errors.senderEmail = tr('Cette adresse e-mail n’est pas valide, par exemple formation@votre-domaine.fr.');
  for (const [key, max] of [['invitationSubject', SUBJECT_MAX], ['reminderSubject', SUBJECT_MAX], ['invitationBody', BODY_MAX], ['reminderBody', BODY_MAX]] as const) {
    if ((settings[key] ?? '').length > max) errors[key] = tr('{max} caractères au plus.', { max });
  }
  return errors;
}

export type ServerSender = { fromName: string | null; fromEmail: string | null } | null;

/**
 * The sender a collaborator will see. The name and the address saved here are used by the server whether the default theme is on or off (it is the texts and subjects that
 * the default theme replaces), so they win over the sending server's own identity whenever they are filled in.
 */
export function effectiveSender(settings: CourseEmailSettings, server: ServerSender): { name: string | null; email: string | null; nameFrom: 'custom' | 'server' | 'unknown'; emailFrom: 'custom' | 'server' | 'unknown' } {
  const customName = (settings.senderName ?? '').trim();
  const customEmail = (settings.senderEmail ?? '').trim();
  const name = customName || server?.fromName?.trim() || null;
  const email = customEmail || server?.fromEmail?.trim() || null;
  return { name, email, nameFrom: customName ? 'custom' : name ? 'server' : 'unknown', emailFrom: customEmail ? 'custom' : email ? 'server' : 'unknown' };
}

/** True when the default theme is on but a sender is still saved: it keeps being used, though the fields are locked. */
export function senderKeptUnderDefaultTheme(settings: CourseEmailSettings): boolean {
  return settings.useDefaultTheme && Boolean((settings.senderName ?? '').trim() || (settings.senderEmail ?? '').trim());
}

/** Which of the e-mails differ from what is saved. */
export function changedEmailParts(saved: CourseEmailSettings, draft: CourseEmailSettings): string[] {
  const parts: string[] = [];
  if (saved.useDefaultTheme !== draft.useDefaultTheme) parts.push(tr('Thème par défaut'));
  if (saved.senderName !== draft.senderName || saved.senderEmail !== draft.senderEmail) parts.push(tr('Expéditeur'));
  if (saved.invitationSubject !== draft.invitationSubject || saved.invitationBody !== draft.invitationBody) parts.push(tr('Invitation'));
  if (saved.reminderSubject !== draft.reminderSubject || saved.reminderBody !== draft.reminderBody) parts.push(tr('Rappel'));
  return parts;
}

export type TestFailure = 'invalid-address' | 'no-server' | 'other';

/** The kind of failure of a test send, read from the API's own sentence (it is French and stable); anything else is shown as received. */
export function testFailureKind(message: string): TestFailure {
  if (/adresse e-mail de test invalide/i.test(message)) return 'invalid-address';
  if (/aucun serveur d.envoi/i.test(message)) return 'no-server';
  return 'other';
}
