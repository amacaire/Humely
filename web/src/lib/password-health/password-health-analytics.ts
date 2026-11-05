import type { ExposureStatus } from './password-health.types';
import type { PasswordStrengthLevel } from './strength/password-strength.types';

export type PasswordHealthEvent =
  | { type: 'password_health_opened' }
  | { type: 'password_health_analysis_started' }
  | { type: 'password_health_analysis_completed'; strengthLevel: PasswordStrengthLevel; exposure: ExposureStatus }
  | { type: 'password_health_analysis_failed' }
  | { type: 'password_health_recommendation_clicked' };

/**
 * The ONLY shape that can leave the browser for usage analytics: an event name and, for a completed analysis, two coarse
 * buckets. Built field by field from a closed vocabulary — an object with extra keys (a password, a hash, a length…) is
 * flattened to these fields, so it cannot leak by accident. No user id: the server stores it anonymously.
 */
export function buildEventPayload(event: PasswordHealthEvent): Record<string, string> {
  if (event.type === 'password_health_analysis_completed') return { type: event.type, strengthLevel: event.strengthLevel, exposure: event.exposure };
  return { type: event.type };
}

export type EventSender = (path: string, body: Record<string, string>) => Promise<unknown>;

/** Fire-and-forget: an analytics failure never affects the analysis. */
export function trackPasswordHealth(event: PasswordHealthEvent, send: EventSender): void {
  void send('/password-health/events', buildEventPayload(event)).catch(() => undefined);
}
