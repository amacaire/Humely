import type { ExposureStatus, PasswordHealthRecommendation, RecommendationPriority } from '../password-health.types';
import type { PasswordCharacteristic, PasswordStrengthLevel } from '../strength/password-strength.types';

const ORDER: Record<RecommendationPriority, number> = { CRITICAL: 0, HIGH: 1, MEDIUM: 2, LOW: 3 };
const WEAK: PasswordStrengthLevel[] = ['VERY_WEAK', 'WEAK'];
const PATTERNS: PasswordCharacteristic[] = ['REPEATED_PATTERN', 'SEQUENCE', 'COMMON_WORD', 'KEYBOARD_PATTERN', 'DATE_PATTERN', 'COMMON_PASSWORD'];

/**
 * Contextual advice. Length, uniqueness, a password manager and MFA — never "add a ! / 123 / a capital", which trains
 * predictable substitutions. Sorted by priority.
 */
export function getPasswordRecommendations(input: { strength: PasswordStrengthLevel; exposure: ExposureStatus; characteristics: PasswordCharacteristic[] }): PasswordHealthRecommendation[] {
  const out: PasswordHealthRecommendation[] = [];
  const add = (type: PasswordHealthRecommendation['type'], priority: RecommendationPriority) => out.push({ type, priority });
  const found = input.exposure === 'FOUND';

  if (found) {
    add('CHANGE_PASSWORD', 'CRITICAL');
    add('CHECK_REUSE', 'HIGH');
    add('ENABLE_MFA', 'HIGH');
    add('PASSWORD_MANAGER', 'HIGH');
  } else {
    if (input.exposure === 'UNAVAILABLE') add('RETRY_EXPOSURE_CHECK', 'MEDIUM');
    if (WEAK.includes(input.strength)) add('CHANGE_PASSWORD', 'HIGH');
    if (input.characteristics.includes('TOO_SHORT') || input.characteristics.includes('SHORT') || input.strength === 'FAIR') add('LONGER_PASSWORD', 'HIGH');
    add('PASSWORD_MANAGER', WEAK.includes(input.strength) ? 'HIGH' : 'MEDIUM');
    add('ENABLE_MFA', 'MEDIUM');
    add('KEEP_UNIQUE', 'LOW');
  }
  if (input.characteristics.some((c) => PATTERNS.includes(c))) add('AVOID_PATTERNS', found ? 'MEDIUM' : 'HIGH');
  if (found && !input.characteristics.includes('VERY_LONG') && !input.characteristics.includes('LONG_ENOUGH')) add('LONGER_PASSWORD', 'MEDIUM');
  return out.sort((a, b) => ORDER[a.priority] - ORDER[b.priority]);
}
