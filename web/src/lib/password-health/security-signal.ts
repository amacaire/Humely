import type { PasswordHealthResult } from './password-health.types';

/**
 * Abstraction for a FUTURE Human Risk integration. It is NOT persisted or sent anywhere today, and it deliberately
 * carries no employee, no password, no hash: an exposure is a contextual signal, never a verdict about a person.
 */
export interface SecuritySignal {
  type: 'PASSWORD_EXPOSURE';
  severity: 'LOW' | 'MEDIUM' | 'HIGH';
  confidence: 'LOW' | 'MEDIUM' | 'HIGH';
  source: 'PASSWORD_HEALTH';
}

export function toSecuritySignal(result: PasswordHealthResult): SecuritySignal | null {
  if (result.exposure.status !== 'FOUND') return null;
  return { type: 'PASSWORD_EXPOSURE', severity: 'HIGH', confidence: 'HIGH', source: 'PASSWORD_HEALTH' };
}
