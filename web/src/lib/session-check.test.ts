import { describe, expect, it } from 'vitest';
import { HttpError } from './api';
import { sessionEndedBy } from './session-check';

describe('sessionEndedBy', () => {
  it('ends the session on a refusal', () => {
    expect(sessionEndedBy(new HttpError('expired', 401), false)).toBe(true);
    expect(sessionEndedBy(new HttpError('revoked', 401, 'SESSION_REVOKED'), true)).toBe(true);
    expect(sessionEndedBy(new HttpError('Ce compte est désactivé.', 403), true)).toBe(true);
  });
  it('keeps it through an outage: server error, unreachable API, or a later 403', () => {
    expect(sessionEndedBy(new HttpError('Une erreur inattendue est survenue.', 500, 'INTERNAL_ERROR'), true)).toBe(false);
    expect(sessionEndedBy(new HttpError('Bad gateway', 502), true)).toBe(false);
    expect(sessionEndedBy(new TypeError('Failed to fetch'), true)).toBe(false);
    expect(sessionEndedBy(new HttpError('forbidden', 403), false)).toBe(false);
  });
});
