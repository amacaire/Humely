export type PasswordStrengthLevel = 'VERY_WEAK' | 'WEAK' | 'FAIR' | 'STRONG' | 'VERY_STRONG';
export const STRENGTH_ORDER: PasswordStrengthLevel[] = ['VERY_WEAK', 'WEAK', 'FAIR', 'STRONG', 'VERY_STRONG'];

/** Why a password is (or is not) weak. Codes only — the UI translates them; they never embed the password. */
export type PasswordCharacteristic =
  | 'TOO_SHORT'
  | 'SHORT'
  | 'LONG_ENOUGH'
  | 'VERY_LONG'
  | 'REPEATED_PATTERN'
  | 'SEQUENCE'
  | 'COMMON_WORD'
  | 'KEYBOARD_PATTERN'
  | 'DATE_PATTERN'
  | 'COMMON_PASSWORD';

export interface PasswordStrength {
  level: PasswordStrengthLevel;
  /** zxcvbn score 0–4 (internal; the UI shows the level, not a number). */
  score: 0 | 1 | 2 | 3 | 4;
  /** Slow-hash offline attack estimate, already formatted. Local only. */
  crackTimeDisplay: string;
  characteristics: PasswordCharacteristic[];
}
