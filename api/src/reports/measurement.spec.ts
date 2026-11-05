import { isMeasured, measuredAt, splitByMeasurement, OBSERVATION_DAYS } from './measurement';

const now = new Date('2026-10-23T12:00:00.000Z');
const daysAgo = (n: number) => new Date(now.getTime() - n * 24 * 60 * 60 * 1000);
const campaign = (id: string, status: string, completedAt: Date | null = null) => ({ id, name: id, status, completedAt });

describe('measurement', () => {
  it('waits for the observation window after the last sending, like the campaign report e-mail', () => {
    expect(OBSERVATION_DAYS).toBe(7);
    expect(isMeasured(campaign('a', 'COMPLETED', daysAgo(8)), now)).toBe(true);
    expect(isMeasured(campaign('b', 'COMPLETED', daysAgo(7)), now)).toBe(true);
    // Sent an hour ago: every recipient would count as "ignored" (90 points) — not a result yet.
    expect(isMeasured(campaign('c', 'COMPLETED', new Date(now.getTime() - 3600_000)), now)).toBe(false);
    expect(measuredAt(campaign('c', 'COMPLETED', daysAgo(2)))?.toISOString()).toBe(new Date(daysAgo(2).getTime() + 7 * 86_400_000).toISOString());
  });

  it('never measures a campaign that is still sending, or one that will never complete', () => {
    for (const status of ['QUEUED', 'RUNNING', 'PAUSED', 'CANCELLED', 'FAILED', 'DRAFT', 'SCHEDULED']) {
      expect(isMeasured(campaign('x', status, daysAgo(30)), now)).toBe(false);
    }
  });

  it('lists the sent campaigns being measured, and ignores those that sent nothing or stopped', () => {
    const { measured, pending } = splitByMeasurement([
      campaign('old', 'COMPLETED', daysAgo(20)), campaign('fresh', 'COMPLETED', daysAgo(1)), campaign('running', 'RUNNING'),
      campaign('paused', 'PAUSED'), campaign('draft', 'DRAFT'), campaign('scheduled', 'SCHEDULED'), campaign('cancelled', 'CANCELLED'),
    ], now);
    expect(measured).toEqual(['old']);
    expect(pending.map((p) => p.campaignId)).toEqual(['fresh', 'running', 'paused']);
    expect(pending[0].measuredAt).toBe(new Date(daysAgo(1).getTime() + 7 * 86_400_000).toISOString());
    expect(pending[1].measuredAt).toBeNull();
  });
});

describe('a campaign with its own observation window', () => {
  const at = new Date('2026-10-01T10:00:00Z');
  const c = (observationDays: number | null) => ({ status: 'COMPLETED', completedAt: at, observationDays });
  it('becomes final at the end of that window; a campaign without one keeps the 7 days it was completed under', () => {
    expect(measuredAt(c(30))?.toISOString()).toBe('2026-10-31T10:00:00.000Z');
    expect(measuredAt(c(null))?.toISOString()).toBe('2026-10-08T10:00:00.000Z');
    expect(isMeasured(c(30), new Date('2026-10-20T10:00:00Z'))).toBe(false);
    expect(isMeasured(c(2), new Date('2026-10-20T10:00:00Z'))).toBe(true);
  });
});
