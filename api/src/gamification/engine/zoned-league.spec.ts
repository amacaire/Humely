import { capAvoidedAgainstJournal, deriveAwards, isoWeekKey } from './awards';
import { evaluateChallenge, currentPeriodKey } from './challenges';
import { periodStart, previousPeriod } from './progress';
import { collectiveGoal, daysLeftInSeason, isSeasonClosed, parseSeasonKey, scoreSeason, seasonKeyOf, shiftSeasonKey, seasonLabel } from './season';
import { buildTeamLeaderboard } from './leaderboard';
import { ACTIVE_EVENTS, XP_LABELS } from './config';
import type { Exposure } from './types';

// F8: the Cyber League cuts days, weeks and months in the ORGANISATION's time zone (UTC when none is given).
const PARIS = 'Europe/Paris';

describe('Cyber League periods in the organisation time zone', () => {
  it('00:30 on 1 November in Paris is the November season, not October', () => {
    const at = new Date('2026-10-31T23:30:00Z');
    expect(seasonKeyOf(at, PARIS)).toBe('2026-11');
    expect(seasonKeyOf(at)).toBe('2026-10');
    expect(parseSeasonKey('2026-11', PARIS)).toEqual({ start: new Date('2026-10-31T23:00:00Z'), end: new Date('2026-11-30T23:00:00Z') });
    expect(scoreSeason([{ eventType: 'PHISHING_REPORTED', xp: 30, at, sourceId: 'r1' }], '2026-11', PARIS).score).toBe(30);
    expect(scoreSeason([{ eventType: 'PHISHING_REPORTED', xp: 30, at, sourceId: 'r1' }], '2026-10', PARIS).score).toBe(0);
  });

  it('a month closes at local midnight; its days left are counted to it', () => {
    expect(isSeasonClosed('2026-10', new Date('2026-10-31T23:30:00Z'), PARIS)).toBe(true);
    expect(isSeasonClosed('2026-10', new Date('2026-10-31T23:30:00Z'))).toBe(false);
    expect(daysLeftInSeason('2026-11', new Date('2026-11-30T12:00:00Z'), PARIS)).toBe(1);
  });

  it('season keys and labels are zone-free arithmetic', () => {
    expect(shiftSeasonKey('2026-01', -1)).toBe('2025-12');
    expect(shiftSeasonKey('2026-11', 2)).toBe('2027-01');
    expect(seasonLabel('2026-11')).toBe('novembre 2026');
  });

  it('Monday 00:30 in Paris starts the new ISO week (weekly cap, quota and challenge)', () => {
    const mondayEarly = new Date('2026-10-25T23:30:00Z'); // Monday 26 October, 00:30 in Paris (winter time)
    expect(isoWeekKey(mondayEarly, PARIS)).toBe('2026-W44');
    expect(isoWeekKey(mondayEarly)).toBe('2026-W43');
    expect(currentPeriodKey({ kind: 'WEEKLY' }, mondayEarly, PARIS)).toBe('2026-W44');
  });

  it('the weekly challenge counts the local week, Monday 00:00 to Monday 00:00 (a DST week is 169 hours)', () => {
    const exp = (id: string, iso: string): Exposure => ({ id, campaignId: id, at: new Date(iso), difficulty: 'MEDIUM', category: 'General', campaignCompleted: true, failed: false, reported: true });
    // Week of Monday 19 → Sunday 25 October 2026 in Paris; DST ends on the 25th.
    const sundayLate = exp('a', '2026-10-25T22:30:00Z'); // Sunday 23:30 in Paris: still this week
    const mondayEarly = exp('b', '2026-10-25T23:30:00Z'); // Monday 00:30 in Paris: next week
    const state = (now: string) => evaluateChallenge({ kind: 'WEEKLY', objective: { metric: 'reports', target: 1 } }, { exposures: [sundayLate, mondayEarly], trainings: [], timeZone: PARIS }, { now: new Date(now) });
    expect(state('2026-10-25T12:00:00Z').progress).toBe(1); // Sunday: only the Sunday report
    expect(state('2026-10-26T12:00:00Z').progress).toBe(1); // Monday: only the Monday report
  });

  it('the "simulation avoided" weekly cap follows the local week', () => {
    const avoided = (id: string, iso: string): Exposure => ({ id, campaignId: id, at: new Date(iso), difficulty: 'MEDIUM', category: 'General', campaignCompleted: true, failed: false, reported: false });
    // Three on Thursday–Saturday, a fourth on Monday 00:30 Paris (= Sunday 23:30 UTC): the fourth is in a NEW local week.
    const exposures = [avoided('a', '2026-10-22T09:00:00Z'), avoided('b', '2026-10-23T09:00:00Z'), avoided('c', '2026-10-24T09:00:00Z'), avoided('d', '2026-10-25T23:30:00Z')];
    const count = (timeZone?: string) => deriveAwards({ exposures, trainings: [], timeZone }).filter((a) => a.eventType === 'SIMULATION_AVOIDED').length;
    expect(count(PARIS)).toBe(4);
    expect(count()).toBe(3);
  });

  it('periods start at local midnight, and the previous week spans the DST change by calendar days', () => {
    const now = new Date('2026-10-28T10:00:00Z'); // Wednesday 28 October 2026
    expect(periodStart('week', now, PARIS)?.toISOString()).toBe('2026-10-25T23:00:00.000Z'); // Monday 26, 00:00 winter time
    expect(periodStart('month', now, PARIS)?.toISOString()).toBe('2026-09-30T22:00:00.000Z'); // 1 October, 00:00 summer time
    expect(periodStart('quarter', now, PARIS)?.toISOString()).toBe('2026-09-30T22:00:00.000Z');
    expect(previousPeriod('week', now, PARIS)).toEqual({ from: new Date('2026-10-18T22:00:00Z'), to: new Date('2026-10-25T23:00:00Z') });
    expect(periodStart('week', now)?.toISOString()).toBe('2026-10-26T00:00:00.000Z'); // UTC by default, as before
  });
});

describe("the organisation's confidentiality threshold (F5)", () => {
  const team = (name: string, members: number) => ({ groupId: name, name, members, participants: members, exposures: members, reports: 1, trainingsAssigned: 0, trainingsCompleted: 0 });
  it('teams follow the threshold given (default 5)', () => {
    const teams = [team('Ventes', 6), team('Support', 12)];
    expect(buildTeamLeaderboard(teams).rows).toHaveLength(2);
    const ten = buildTeamLeaderboard(teams, 10);
    expect(ten.rows.map((r) => r.name)).toEqual(['Support']);
    expect(ten.hidden).toBe(1);
  });
  it('the collective goal is hidden below the threshold', () => {
    expect(collectiveGoal(4, 6)).not.toBeNull();
    expect(collectiveGoal(4, 6, 10)).toBeNull();
    expect(collectiveGoal(8, 12, 10)?.population).toBe(12);
  });
});

describe('participation counts actions, not the absence of a click (F12)', () => {
  it('a simulation left unclicked — and badge/challenge bonuses — are never "participation"', () => {
    expect(ACTIVE_EVENTS).toEqual(expect.arrayContaining(['PHISHING_REPORTED', 'TRAINING_COMPLETED', 'LEARNING_COMPLETED', 'QUIZ_PASSED']));
    for (const passive of ['SIMULATION_AVOIDED', 'BADGE_UNLOCKED', 'CHALLENGE_COMPLETED', 'APPLIED_LEARNING']) expect(ACTIVE_EVENTS).not.toContain(passive);
    expect(XP_LABELS.SIMULATION_AVOIDED).toBe('Simulation sans clic');
  });
});

describe('weekly ceiling of "simulation sans clic" holds against the journal (F9)', () => {
  const avoided = (id: string, iso: string) => ({ eventType: 'SIMULATION_AVOIDED' as const, sourceType: 'RECIPIENT' as const, sourceId: id, xp: 5, occurredAt: new Date(iso), metadata: {} });
  const week = ['2026-10-06T09:00:00Z', '2026-10-07T09:00:00Z', '2026-10-08T09:00:00Z', '2026-10-05T09:00:00Z']; // one ISO week
  it('the audit scenario: a first sync credited x2, x3, x4; when x1 later becomes eligible, nothing is added (3 per week, not 4)', () => {
    const journal = [{ sourceId: 'x2', occurredAt: new Date(week[0]) }, { sourceId: 'x3', occurredAt: new Date(week[1]) }, { sourceId: 'x4', occurredAt: new Date(week[2]) }];
    const later = [avoided('x1', week[3]), avoided('x2', week[0]), avoided('x3', week[1])]; // the second derivation: x1, x2, x3
    const out = capAvoidedAgainstJournal(later, journal);
    expect(out.filter((a) => a.sourceId === 'x1')).toHaveLength(0);
    expect(out.map((a) => a.sourceId).sort()).toEqual(['x2', 'x3']); // already recorded: left to the idempotency key
  });
  it('fills only the room left, earliest exposure first, and ignores other kinds of reward', () => {
    const journal = [{ sourceId: 'x2', occurredAt: new Date(week[0]) }];
    const candidates = [avoided('x4', week[2]), avoided('x1', week[3]), avoided('x3', week[1]), { ...avoided('r1', week[0]), eventType: 'PHISHING_REPORTED' as const, xp: 30 }];
    const out = capAvoidedAgainstJournal(candidates, journal);
    expect(out.filter((a) => a.eventType === 'SIMULATION_AVOIDED').map((a) => a.sourceId)).toEqual(['x1', 'x3']); // 1 recorded + 2 = 3
    expect(out.some((a) => a.eventType === 'PHISHING_REPORTED')).toBe(true);
  });
  it('another week is untouched, and the week is the organisation\'s local one', () => {
    const journal = [1, 2, 3].map((n) => ({ sourceId: `old${n}`, occurredAt: new Date(`2026-10-0${n + 4}T09:00:00Z`) }));
    expect(capAvoidedAgainstJournal([avoided('next', '2026-10-12T09:00:00Z')], journal)).toHaveLength(1);
    // Sunday 25 Oct 23:30 UTC is Monday 00:30 in Paris: a NEW local week, so it still has room there, not in UTC.
    const sunday = avoided('late', '2026-10-25T23:30:00Z');
    const full = [19, 20, 21].map((d) => ({ sourceId: `w${d}`, occurredAt: new Date(`2026-10-${d + 2}T09:00:00Z`) }));
    expect(capAvoidedAgainstJournal([sunday], full, 'Europe/Paris')).toHaveLength(1);
    expect(capAvoidedAgainstJournal([sunday], full)).toHaveLength(0);
  });
});
