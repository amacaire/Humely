import { HttpError } from './api';

/**
 * Whether a failed /auth/me ends the session. Only a refusal does: 401 (token expired, session revoked) at any time, and 403 (account
 * deactivated, membership removed) when the app opens. A server error or an unreachable API says nothing about the session: signing
 * everyone out during a ten-second outage would turn a blip into a forced login, while every request is still checked server-side.
 */
export function sessionEndedBy(cause: unknown, initial: boolean): boolean {
  if (!(cause instanceof HttpError)) return false;
  return cause.status === 401 || (initial && cause.status === 403);
}
