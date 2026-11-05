import type { ExposureStatus, Verdict } from '../password-health.types';
import type { PasswordStrengthLevel } from '../strength/password-strength.types';

/**
 * Compromise ALWAYS wins over strength: a long, "strong" password found in a breach must be replaced.
 *
 *  strength      | not found   | found
 *  VERY_WEAK     | IMPROVE     | CRITICAL
 *  WEAK          | REPLACE     | CRITICAL
 *  FAIR          | IMPROVE     | CRITICAL
 *  STRONG        | GOOD        | REPLACE_NOW
 *  VERY_STRONG   | VERY_GOOD   | REPLACE_NOW
 *
 * When the exposure is UNAVAILABLE / SKIPPED the "not found" column is used for the strength part only; the UI keeps
 * `exposureUnknown` so it never presents that as "safe".
 */
export function resolveVerdict(level: PasswordStrengthLevel, exposure: ExposureStatus): Verdict {
  if (exposure === 'FOUND') return level === 'STRONG' || level === 'VERY_STRONG' ? 'REPLACE_NOW' : 'CRITICAL';
  switch (level) {
    case 'VERY_WEAK': return 'IMPROVE';
    case 'WEAK': return 'REPLACE';
    case 'FAIR': return 'IMPROVE';
    case 'STRONG': return 'GOOD';
    default: return 'VERY_GOOD';
  }
}
