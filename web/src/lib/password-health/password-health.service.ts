import { checkPasswordExposure } from './hibp/hibp-password.service';
import { HibpError, type HibpCheckOptions } from './hibp/hibp-password.types';
import type { ExposureStatus, PasswordHealthResult } from './password-health.types';
import { getPasswordRecommendations } from './recommendations/recommendation-engine';
import { resolveVerdict } from './recommendations/verdict';
import { analyzeStrength } from './strength/password-strength.service';
import type { PasswordStrength } from './strength/password-strength.types';

export interface AnalyzeOptions extends HibpCheckOptions {
  /** false = local analysis only: no network request at all. */
  checkExposure: boolean;
  onPhase?: (phase: 'analyzing' | 'checking') => void;
}

/** Local-only part (also used live while typing): strength + characteristics. No I/O. */
export async function analyzeLocal(password: string): Promise<PasswordStrength> {
  return analyzeStrength(password);
}

/** Builds the (password-free) result from a strength analysis and an exposure outcome. */
export function buildResult(strength: PasswordStrength, exposure: PasswordHealthResult['exposure']): PasswordHealthResult {
  const status: ExposureStatus = exposure.status;
  return {
    strength: { level: strength.level, score: strength.score, crackTimeDisplay: strength.crackTimeDisplay, characteristics: strength.characteristics },
    exposure,
    verdict: resolveVerdict(strength.level, status),
    exposureUnknown: status === 'UNAVAILABLE' || status === 'SKIPPED',
    recommendations: getPasswordRecommendations({ strength: strength.level, exposure: status, characteristics: strength.characteristics }),
  };
}

/**
 * Full analysis. The password is a parameter only: it is not put in state, in the result, in an error, in a log or in
 * any analytics payload. Errors from the exposure check are converted to `UNAVAILABLE` (never to "not found").
 * An ABORTED error is re-thrown so a cancelled run shows nothing.
 */
export async function analyzePassword(password: string, options: AnalyzeOptions): Promise<PasswordHealthResult> {
  options.onPhase?.('analyzing');
  const strength = await analyzeLocal(password);
  if (!options.checkExposure) return buildResult(strength, { status: 'SKIPPED' });

  options.onPhase?.('checking');
  try {
    const check = await checkPasswordExposure(password, options);
    return buildResult(strength, check.compromised ? { status: 'FOUND', occurrenceCount: check.occurrenceCount } : { status: 'NOT_FOUND' });
  } catch (error) {
    if (error instanceof HibpError && error.code === 'ABORTED') throw error;
    return buildResult(strength, { status: 'UNAVAILABLE', errorCode: error instanceof HibpError ? error.code : 'NETWORK_ERROR' });
  }
}
