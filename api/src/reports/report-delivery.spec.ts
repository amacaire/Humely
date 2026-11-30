import { deliveryErrorText, isRetryable, MAX_ATTEMPTS, nextGeneration, recipientsToRetry, recipientStates, RETRY_AFTER_MS, scheduleState, STALE_PENDING_MS, summarizeDelivery, type DeliveryRow } from './report-delivery';

const T = (iso: string) => new Date(iso);

describe('scheduleState', () => {
  it('is active only when switched on AND someone is to receive it', () => {
    expect(scheduleState({ enabled: false, recipients: ['a@example.com'] })).toBe('off');
    expect(scheduleState({ enabled: true, recipients: [] })).toBe('no-recipients');
    expect(scheduleState({ enabled: true, recipients: ['a@example.com'] })).toBe('active');
  });
});

describe('nextGeneration', () => {
  it('monthly: the 1st of next month, covering the month that just ended', () => {
    const n = nextGeneration('MONTHLY', T('2026-11-28T12:00:00Z'), 'Europe/Paris');
    expect(n.periodType).toBe('MONTH');
    expect(n.at.toISOString()).toBe('2026-11-30T23:00:00.000Z'); // 1 December 00:00 in Paris
    expect(n.covers).toBe('novembre 2026');
  });

  it('keeps today when it is the 1st and the cron has not run yet, then moves on', () => {
    expect(nextGeneration('MONTHLY', T('2026-12-01T01:00:00Z'), 'Europe/Paris').at.toISOString()).toBe('2026-11-30T23:00:00.000Z'); // 02:00 in Paris: before 04:00
    expect(nextGeneration('MONTHLY', T('2026-12-01T10:00:00Z'), 'Europe/Paris').at.toISOString()).toBe('2026-12-31T23:00:00.000Z'); // 11:00: today is done
  });

  it('quarterly: the next January/April/July/October, covering the finished quarter', () => {
    const n = nextGeneration('QUARTERLY', T('2026-11-28T12:00:00Z'), 'Europe/Paris');
    expect(n.periodType).toBe('QUARTER');
    expect(n.covers).toBe('T4 2026');
    expect(n.at.toISOString()).toBe('2026-12-31T23:00:00.000Z');
    expect(nextGeneration('QUARTERLY', T('2026-03-15T12:00:00Z'), 'UTC').covers).toBe('T1 2026');
    expect(nextGeneration('QUARTERLY', T('2026-04-01T09:00:00Z'), 'UTC').covers).toBe('T2 2026');
  });

  it('crosses the year', () => {
    const n = nextGeneration('MONTHLY', T('2026-12-15T12:00:00Z'), 'UTC');
    expect(n.at.toISOString()).toBe('2027-01-01T00:00:00.000Z');
    expect(n.covers).toBe('décembre 2026');
  });

  it('follows the organisation’s zone, not the server’s', () => {
    // 31 Dec 23:30 in Paris is still December there; in New York it is the afternoon of the 31st: both wait for the 1st of THEIR zone.
    expect(nextGeneration('MONTHLY', T('2026-12-31T22:30:00Z'), 'Europe/Paris').at.toISOString()).toBe('2026-12-31T23:00:00.000Z');
    expect(nextGeneration('MONTHLY', T('2026-12-31T22:30:00Z'), 'America/New_York').at.toISOString()).toBe('2027-01-01T05:00:00.000Z');
  });
});

describe('recipientStates / summarizeDelivery', () => {
  const now = T('2026-12-01T12:00:00Z');
  const row = (recipient: string, status: DeliveryRow['status'], at: string, error?: string): DeliveryRow => ({ recipient, status, attemptedAt: T(at), error });

  it('reads « none » for a recipient nobody tried, whatever the others did', () => {
    const states = recipientStates(['a@example.com', 'b@example.com'], [row('a@example.com', 'SENT', '2026-12-01T05:00:00Z')], now);
    expect(states.map((s) => s.state)).toEqual(['sent', 'none']);
    expect(summarizeDelivery(states)).toBe('partial');
  });

  it('a delivery stays a delivery even if a later manual attempt failed', () => {
    const states = recipientStates(['a@example.com'], [row('a@example.com', 'SENT', '2026-12-01T05:00:00Z'), row('a@example.com', 'FAILED', '2026-12-01T09:00:00Z', 'x')], now);
    expect(states[0].state).toBe('sent');
  });

  it('matches addresses regardless of case, and ignores people no longer on the list', () => {
    const states = recipientStates(['A@Example.com'], [row('a@example.com', 'SENT', '2026-12-01T05:00:00Z'), row('gone@example.com', 'FAILED', '2026-12-01T05:00:00Z')], now);
    expect(states).toHaveLength(1);
    expect(states[0].state).toBe('sent');
  });

  it('reads a claim that never completed as a failure, not as « in progress » forever', () => {
    const fresh = recipientStates(['a@example.com'], [row('a@example.com', 'PENDING', new Date(now.getTime() - 60_000).toISOString())], now);
    expect(fresh[0].state).toBe('pending');
    const stale = recipientStates(['a@example.com'], [row('a@example.com', 'PENDING', new Date(now.getTime() - STALE_PENDING_MS - 1000).toISOString())], now);
    expect(stale[0]).toMatchObject({ state: 'failed', lastError: 'Envoi interrompu avant sa fin.' });
  });

  it('summarises: nobody tried, all failed, everyone, in progress', () => {
    expect(summarizeDelivery(recipientStates(['a@example.com'], [], now))).toBe('not-sent');
    expect(summarizeDelivery(recipientStates(['a@example.com'], [row('a@example.com', 'FAILED', '2026-12-01T05:00:00Z', 'e')], now))).toBe('failed');
    expect(summarizeDelivery(recipientStates(['a@example.com'], [row('a@example.com', 'SENT', '2026-12-01T05:00:00Z')], now))).toBe('sent');
    expect(summarizeDelivery(recipientStates(['a@example.com'], [row('a@example.com', 'PENDING', new Date(now.getTime() - 1000).toISOString())], now))).toBe('pending');
    expect(summarizeDelivery([])).toBe('not-sent');
    // No recipient configured any more: what was delivered stays delivered.
    expect(summarizeDelivery([], 3)).toBe('sent');
    expect(summarizeDelivery(recipientStates(['new@example.com'], [], now), 2)).toBe('sent');
  });
});

describe('recipientsToRetry', () => {
  const now = T('2026-12-01T12:00:00Z');
  const state = (over: Partial<Parameters<typeof recipientsToRetry>[0][number]>) => ({ recipient: 'a@example.com', state: 'failed' as const, attempts: 1, lastAttemptAt: new Date(now.getTime() - RETRY_AFTER_MS - 1), lastError: null, ...over });

  it('retries a failure after the backoff, and a recipient nobody tried', () => {
    expect(recipientsToRetry([state({})], now)).toEqual(['a@example.com']);
    expect(recipientsToRetry([state({ state: 'none', attempts: 0, lastAttemptAt: null })], now)).toEqual(['a@example.com']);
  });

  it('waits for the backoff, stops at the attempt limit, and leaves delivered or in-progress ones alone', () => {
    expect(recipientsToRetry([state({ lastAttemptAt: new Date(now.getTime() - 60_000) })], now)).toEqual([]);
    expect(recipientsToRetry([state({ attempts: MAX_ATTEMPTS })], now)).toEqual([]);
    expect(recipientsToRetry([state({ state: 'sent' }), state({ state: 'pending' })], now)).toEqual([]);
  });
});

describe('isRetryable', () => {
  const now = T('2026-12-03T12:00:00Z');
  it('retries recent cron-generated reports only', () => {
    expect(isRetryable({ createdAt: T('2026-12-01T05:00:00Z'), generatedBy: null }, now)).toBe(true);
    expect(isRetryable({ createdAt: T('2026-12-01T05:00:00Z'), generatedBy: 'user' }, now)).toBe(false);
    expect(isRetryable({ createdAt: T('2026-11-20T05:00:00Z'), generatedBy: null }, now)).toBe(false);
  });
});

describe('deliveryErrorText', () => {
  it('gives a short French reason and never repeats the server’s own message', () => {
    expect(deliveryErrorText(new Error('connect ECONNREFUSED 10.0.0.1:587'))).toBe('Le serveur d’envoi est injoignable.');
    expect(deliveryErrorText(new Error('550 5.1.1 user unknown <ceo@acme.com>'))).toBe('Le serveur de messagerie a refusé cette adresse.');
    expect(deliveryErrorText(new Error('boom'))).toBe('L’envoi a échoué.');
    expect(deliveryErrorText(new Error('NO_TRANSPORT'))).toBe('Aucun serveur d’envoi n’est configuré pour l’organisation.');
  });
});
