// RECONSTRUCTED: this file carried only type declarations, so — unlike every other file in this directory — it left
// no trace in any compiled JS bundle and could not be recovered byte-for-byte after an accidental deletion. Every
// shape below is derived unambiguously from how the surviving files (recovered intact) import and use it: the
// discriminated union below is exactly what password-health.service.ts's `buildResult` constructs, `PhDict`'s own
// `Record<Verdict, …>` / `Record<RecommendationType, …>` keys in i18n.ts enumerate the two closed vocabularies
// exhaustively, and `PasswordHealthStatus` is exactly the set of states use-password-health.ts's state machine sets.
import type { HibpErrorCode } from './hibp/hibp-password.types';
import type { PasswordCharacteristic, PasswordStrengthLevel } from './strength/password-strength.types';

export type PasswordHealthStatus = 'idle' | 'analyzing' | 'checking' | 'success' | 'hibp_unavailable' | 'error';

export type ExposureStatus = 'FOUND' | 'NOT_FOUND' | 'UNAVAILABLE' | 'SKIPPED';

/** What the exposure check found — a discriminated union so only `FOUND` ever carries a count, only `UNAVAILABLE` an error code. */
export type PasswordHealthExposure =
  | { status: 'FOUND'; occurrenceCount: number }
  | { status: 'NOT_FOUND' }
  | { status: 'UNAVAILABLE'; errorCode: HibpErrorCode }
  | { status: 'SKIPPED' };

/** Compromise always outranks strength — see recommendations/verdict.ts's own doc comment for the full table. */
export type Verdict = 'CRITICAL' | 'REPLACE_NOW' | 'REPLACE' | 'IMPROVE' | 'GOOD' | 'VERY_GOOD';

export type RecommendationPriority = 'CRITICAL' | 'HIGH' | 'MEDIUM' | 'LOW';

export type RecommendationType =
  | 'CHANGE_PASSWORD'
  | 'CHECK_REUSE'
  | 'ENABLE_MFA'
  | 'PASSWORD_MANAGER'
  | 'LONGER_PASSWORD'
  | 'AVOID_PATTERNS'
  | 'RETRY_EXPOSURE_CHECK'
  | 'KEEP_UNIQUE';

export interface PasswordHealthRecommendation {
  type: RecommendationType;
  priority: RecommendationPriority;
}

/** The complete, password-free result of one analysis. */
export interface PasswordHealthResult {
  strength: { level: PasswordStrengthLevel; score: 0 | 1 | 2 | 3 | 4; crackTimeDisplay: string; characteristics: PasswordCharacteristic[] };
  exposure: PasswordHealthExposure;
  verdict: Verdict;
  /** True when the exposure check could not run or was skipped — the UI must never read that as "safe". */
  exposureUnknown: boolean;
  recommendations: PasswordHealthRecommendation[];
}
