import { apiFetch, apiFetchKeepSession, HttpError } from './api';
import { tx } from './i18n';
import type { PasswordCharacteristic } from './password-health/strength/password-strength.types';

/**
 * The rules and the answers of the personal « Sécurité » page, kept apart from the screens so that they can be tested.
 * The page adds NO rule of its own about what a password must contain: the one rule is the server's (api/src/auth/dto.ts#ChangePasswordDto,
 * 8 characters). The 12 characters are a recommendation, never a condition.
 */

/** Mirrors ChangePasswordDto.newPassword (@MinLength(8)). */
export const MIN_PASSWORD_LENGTH = 8;
/** Advice only. */
export const RECOMMENDED_PASSWORD_LENGTH = 12;

export type PasswordForm = { current: string; next: string; confirm: string };
export type PasswordField = keyof PasswordForm;
export type PasswordErrors = Partial<Record<PasswordField, string>>;

/** What can be known before asking the server: an empty field, a new password under the server's minimum, a confirmation that differs. */
export function validatePasswordForm({ current, next, confirm }: PasswordForm): PasswordErrors {
  const errors: PasswordErrors = {};
  if (!current) errors.current = tx('Saisissez votre mot de passe actuel.');
  if (!next) errors.next = tx('Choisissez un nouveau mot de passe.');
  else if (next.length < MIN_PASSWORD_LENGTH) errors.next = tx('Le nouveau mot de passe doit compter au moins 8 caractères.');
  if (!confirm) errors.confirm = tx('Saisissez à nouveau le nouveau mot de passe.');
  else if (confirm !== next) errors.confirm = tx('Les deux mots de passe doivent être identiques.');
  return errors;
}

/** The first field to look at, in the order of the form. */
export function firstInvalid(errors: PasswordErrors): PasswordField | null {
  return (['current', 'next', 'confirm'] as const).find((field) => errors[field] !== undefined) ?? null;
}

export type LengthState = 'empty' | 'short' | 'valid' | 'recommended';

export function lengthState(length: number): LengthState {
  if (length === 0) return 'empty';
  if (length < MIN_PASSWORD_LENGTH) return 'short';
  return length < RECOMMENDED_PASSWORD_LENGTH ? 'valid' : 'recommended';
}

/** The line under the new password: how far it is from what the server accepts, then from what is advised. */
export function lengthHint(length: number): string {
  switch (lengthState(length)) {
    case 'empty': return tx('8 caractères au minimum. 12 ou plus, c’est mieux.');
    case 'short': return length === MIN_PASSWORD_LENGTH - 1 ? tx('Encore 1 caractère pour atteindre le minimum.') : tx('Encore {n} caractères pour atteindre le minimum.');
    case 'valid': return tx('Accepté. 12 caractères ou plus, c’est mieux.');
    case 'recommended': return tx('Longueur recommandée atteinte.');
  }
}

/** Shown only once the person has left the field or typed as many characters as the first one: a mismatch while typing is not an error yet. */
export type ConfirmState = 'idle' | 'match' | 'mismatch';
export function confirmState(next: string, confirm: string, left: boolean): ConfirmState {
  if (!confirm) return 'idle';
  if (confirm === next) return 'match';
  return left || confirm.length >= next.length ? 'mismatch' : 'idle';
}

const WARNINGS: Array<[PasswordCharacteristic, string]> = [
  ['COMMON_PASSWORD', tx('Ce mot de passe figure parmi les plus utilisés.')],
  ['KEYBOARD_PATTERN', tx('Il suit une suite de touches du clavier.')],
  ['SEQUENCE', tx('Il contient une suite facile à deviner, comme 123 ou abc.')],
  ['DATE_PATTERN', tx('Il contient une date facile à deviner.')],
  ['COMMON_WORD', tx('Il contient un mot ou un nom courant.')],
  ['REPEATED_PATTERN', tx('Il contient un motif qui se répète.')],
];

/** The one thing most worth knowing about a password the estimate found weak, in a sentence; null when nothing in particular. */
export function strengthWarning(characteristics: readonly PasswordCharacteristic[]): string | null {
  return WARNINGS.find(([code]) => characteristics.includes(code))?.[1] ?? null;
}

/* ─── What the server answered ───────────────────────────────────────────────────────────────────────────────────────── */

export type SecurityAction = 'password' | 'mfa-confirm' | 'mfa-disable' | 'mfa-regenerate';
export type Problem =
  | { kind: 'wrong-password'; text: string }
  | { kind: 'wrong-code'; text: string }
  | { kind: 'rate-limited' | 'blocked' | 'network' | 'expired' | 'expired-setup' | 'other'; text: string };

/**
 * The server's answers, in words that say what to do and nothing about how it works. A 401 here is almost always the person's own wrong answer
 * (the sensitive calls ask for the password again), told apart by the server's sentence; whether the SESSION ended is checked separately
 * (`askAgain`). The text of a refusal that names the organizations requiring the second factor (409) is the server's own, and is shown as is.
 */
export function classifyProblem(cause: unknown, action: SecurityAction): Problem {
  if (cause instanceof SessionEnded) return { kind: 'expired', text: tx('Votre session a expiré. Reconnectez-vous pour continuer.') };
  if (cause instanceof HttpError) {
    if (cause.status === 429) return { kind: 'rate-limited', text: tx('Trop de tentatives. Patientez une minute, puis réessayez.') };
    if (cause.status === 401) {
      const says = cause.message.toLowerCase();
      if (says.includes('mot de passe')) {
        return { kind: 'wrong-password', text: action === 'password' ? tx('Ce n’est pas votre mot de passe actuel.') : tx('Ce mot de passe n’est pas le bon.') };
      }
      return { kind: 'wrong-code', text: action === 'mfa-confirm' ? tx('Ce code n’est pas valide. Saisissez celui qui s’affiche en ce moment dans l’application.') : tx('Ce code n’est pas valide. Saisissez le code actuel de l’application, ou un code de secours.') };
    }
    if (cause.status === 409) {
      if (action === 'mfa-confirm') return { kind: 'expired-setup', text: tx('La configuration n’est plus en cours. Recommencez depuis le début.') };
      return { kind: 'blocked', text: cause.message };
    }
    if (cause.status >= 500) return { kind: 'other', text: tx('Le service rencontre un problème. Réessayez dans un instant.') };
    return { kind: 'other', text: cause.message || tx('L’opération n’a pas abouti. Réessayez.') };
  }
  // fetch() itself failing: no connection, server unreachable.
  if (cause instanceof TypeError) return { kind: 'network', text: tx('Impossible de joindre le serveur. Vérifiez votre connexion, puis réessayez.') };
  return { kind: 'other', text: tx('L’opération n’a pas abouti. Réessayez.') };
}

/** Thrown when the answer to a sensitive call was 401 AND the session itself turned out to be over. */
export class SessionEnded extends Error {
  constructor() { super('session-ended'); this.name = 'SessionEnded'; }
}

/**
 * A sensitive POST whose 401 is usually the person's own wrong password or code, not an expired session: `apiFetch` would clear the session on any 401
 * and eject them from the page. This keeps the session, and only when the call answered 401 asks the server whether the session still holds
 * (GET /auth/me, which does clear it and send the person to sign in when it has really ended).
 */
export async function askAgain<T>(path: string, body: Record<string, unknown>): Promise<T> {
  try {
    return await apiFetchKeepSession<T>(path, { method: 'POST', body: JSON.stringify(body) });
  } catch (cause) {
    if (cause instanceof HttpError && cause.status === 401) {
      try {
        await apiFetch('/auth/me');
      } catch (check) {
        if (check instanceof HttpError && check.status === 401) throw new SessionEnded();
      }
    }
    throw cause;
  }
}

/** Splits a secret in groups of four to read it aloud or type it: « JBSW Y3DP … ». */
export function groupKey(secret: string): string {
  return secret.replace(/\s+/g, '').replace(/(.{4})/g, '$1 ').trim();
}
