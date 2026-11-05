import { DEFAULT_GAMIFICATION_SETTINGS, effectiveSettings, sanitizeGamificationSettings, withPlan } from './settings';
import {
  SEASON_V1, collectiveGoal, daysLeftInSeason, gapToNext, gapToPodium, isSeasonClosed, parseSeasonKey, percentBand, previousSeasonKey, rankSeason, recentSeasonKeys, risingStar,
  scoreSeason, scoringRules, seasonHistory, seasonKeyOf, seasonLabel, seasonOutcome, shiftSeasonKey, type SeasonEvent,
} from './season';

const KEY = '2026-06';
// 2026-06-01 is a Monday: weeks W23 (1–7), W24 (8–14), W25 (15–21), W26 (22–28), W27 (29–30 + July).
const at = (day: number, hour = 9) => new Date(Date.UTC(2026, 5, day, hour));
let n = 0;
const ev = (eventType: string, xp: number, day: number, hour = 9): SeasonEvent => ({ eventType, xp, at: at(day, hour), sourceId: `s${++n}` });

describe('season keys', () => {
  it('formats, parses and navigates calendar months (UTC)', () => {
    expect(seasonKeyOf(new Date(Date.UTC(2026, 0, 31, 23, 59)))).toBe('2026-01');
    expect(parseSeasonKey('2026-06')).toEqual({ start: new Date(Date.UTC(2026, 5, 1)), end: new Date(Date.UTC(2026, 6, 1)) });
    expect(previousSeasonKey('2026-01')).toBe('2025-12');
    expect(shiftSeasonKey('2025-12', 1)).toBe('2026-01');
    expect(seasonLabel('2026-06')).toBe('juin 2026');
    expect(recentSeasonKeys('2026-02', 3)).toEqual(['2025-12', '2026-01', '2026-02']);
  });

  it('rejects anything that is not a real month', () => {
    for (const bad of ['', '2026-13', '2026-00', '26-06', '2026-6', '1999-12', '2101-01', '2026-06-01', 'abc']) expect(parseSeasonKey(bad)).toBeNull();
  });

  it('knows when a season is closed and how many days are left', () => {
    expect(isSeasonClosed('2026-06', new Date(Date.UTC(2026, 5, 30, 23)))).toBe(false);
    expect(isSeasonClosed('2026-06', new Date(Date.UTC(2026, 6, 1)))).toBe(true);
    expect(daysLeftInSeason('2026-06', new Date(Date.UTC(2026, 5, 29, 12)))).toBe(2);
    expect(daysLeftInSeason('2026-06', new Date(Date.UTC(2026, 5, 30, 23)))).toBe(1);
    expect(daysLeftInSeason('2026-06', new Date(Date.UTC(2026, 6, 2)))).toBe(0);
  });
});

describe('scoreSeason', () => {
  it('is zero without events, and ignores events outside the month', () => {
    expect(scoreSeason([], KEY).score).toBe(0);
    expect(scoreSeason([{ eventType: 'PHISHING_REPORTED', xp: 30, at: new Date(Date.UTC(2026, 4, 31, 23)), sourceId: 'x' }, { eventType: 'PHISHING_REPORTED', xp: 30, at: new Date(Date.UTC(2026, 6, 1)), sourceId: 'y' }], KEY).score).toBe(0);
  });

  it('never counts badge bonuses (recognition, not performance) nor unknown or non-positive events', () => {
    const s = scoreSeason([ev('BADGE_UNLOCKED', 250, 3), ev('SOMETHING_ELSE', 999, 3), ev('PHISHING_REPORTED', 0, 3), ev('PHISHING_REPORTED', 30, 3)], KEY);
    expect(s.score).toBe(30);
    expect(s.eventCount).toBe(1);
  });

  it('pays the first three actions of a kind per week in full, the next three at half, then nothing', () => {
    const week = Array.from({ length: 8 }, (_, i) => ev('PHISHING_REPORTED', 40, 2, 9 + i)); // 8 reports on the same week
    const s = scoreSeason(week, KEY);
    // 3 × 40 + 3 × 20, the last two are over the weekly ceiling
    expect(s.base).toBe(180);
    expect(s.rawBase).toBe(320);
    expect(s.reduced).toBe(140);
    expect(s.score).toBe(180); // one week, one family: no bonus
  });

  it('applies the quota per week: a new week starts again at full value', () => {
    const s = scoreSeason([...Array.from({ length: 4 }, (_, i) => ev('PHISHING_REPORTED', 40, 2, 9 + i)), ...Array.from({ length: 4 }, (_, i) => ev('PHISHING_REPORTED', 40, 9, 9 + i))], KEY);
    expect(s.base).toBe(2 * (3 * 40 + 20)); // the 4th of each week is at half value
  });

  it('applies the quota per kind of action: reports do not eat the learning quota', () => {
    const s = scoreSeason([...Array.from({ length: 3 }, (_, i) => ev('PHISHING_REPORTED', 30, 2, 9 + i)), ...Array.from({ length: 3 }, (_, i) => ev('TRAINING_COMPLETED', 10, 2, 9 + i))], KEY);
    expect(s.base).toBe(120);
  });

  it('does not diminish rare, gated outcomes (comeback, applied learning, challenges)', () => {
    const s = scoreSeason(Array.from({ length: 5 }, (_, i) => ev('APPLIED_LEARNING', 50, 2, 9 + i)), KEY);
    expect(s.base).toBe(250);
  });

  it('rewards regularity: +5 % per additional active week, capped at +15 %', () => {
    const weeks = (count: number) => Array.from({ length: count }, (_, i) => ev('PHISHING_REPORTED', 100, 2 + 7 * i));
    expect(scoreSeason(weeks(1), KEY).regularityBonus).toBe(0);
    expect(scoreSeason(weeks(2), KEY).regularityBonus).toBeCloseTo(0.05);
    expect(scoreSeason(weeks(3), KEY).score).toBe(Math.round(300 * 1.1));
    const four = scoreSeason(weeks(4), KEY);
    expect(four.regularityBonus).toBeCloseTo(0.15);
    expect(four.activeWeeks).toBe(4);
    expect(scoreSeason(weeks(5), KEY).regularityBonus).toBeCloseTo(0.15); // capped
  });

  it('rewards variety: +10 % for two families, +20 % for three', () => {
    expect(scoreSeason([ev('PHISHING_REPORTED', 100, 2), ev('TRAINING_COMPLETED', 100, 2)], KEY).score).toBe(220);
    expect(scoreSeason([ev('PHISHING_REPORTED', 100, 2), ev('TRAINING_COMPLETED', 100, 2), ev('CHALLENGE_COMPLETED', 100, 2)], KEY).score).toBe(360);
  });

  it('caps the combined multiplier at x1.35', () => {
    const events = [ev('PHISHING_REPORTED', 100, 2), ev('TRAINING_COMPLETED', 100, 9), ev('CHALLENGE_COMPLETED', 100, 16), ev('PHISHING_REPORTED', 100, 23)];
    const s = scoreSeason(events, KEY);
    expect(s.varietyBonus + s.regularityBonus).toBeCloseTo(0.35);
    expect(s.multiplier).toBe(1.35);
    expect(SEASON_V1.maxMultiplier).toBe(1.35);
    expect(s.score).toBe(Math.round(400 * 1.35));
  });

  it('cannot be farmed by volume: 100 reports in a week are worth far less than a regular month', () => {
    const spam = scoreSeason(Array.from({ length: 100 }, (_, i) => ev('PHISHING_REPORTED', 30, 2, i % 24)), KEY);
    const regular = scoreSeason([2, 9, 16, 23].flatMap((d) => [ev('PHISHING_REPORTED', 30, d), ev('TRAINING_COMPLETED', 10, d + 1), ev('PHISHING_REPORTED', 30, d + 2)]), KEY);
    expect(spam.score).toBe(3 * 30 + 3 * 15); // 135, whatever the volume
    expect(regular.score).toBeGreaterThan(spam.score);
    expect(scoreSeason(Array.from({ length: 5000 }, (_, i) => ev('PHISHING_REPORTED', 30, 2, i % 24)), KEY).score).toBe(spam.score);
  });

  it('is deterministic and independent of the input order', () => {
    const events = [ev('PHISHING_REPORTED', 30, 2, 10), ev('PHISHING_REPORTED', 30, 2, 8), ev('TRAINING_COMPLETED', 10, 9), ev('PHISHING_REPORTED', 50, 2, 12), ev('PHISHING_REPORTED', 20, 2, 9)];
    expect(scoreSeason([...events].reverse(), KEY)).toEqual(scoreSeason(events, KEY));
  });

  it('gives a personal monthly history', () => {
    const history = seasonHistory([ev('PHISHING_REPORTED', 30, 2), { eventType: 'PHISHING_REPORTED', xp: 50, at: new Date(Date.UTC(2026, 4, 12)), sourceId: 'm' }], recentSeasonKeys(KEY, 3));
    expect(history.map((h) => [h.key, h.score])).toEqual([['2026-04', 0], ['2026-05', 50], ['2026-06', 30]]);
  });
});

describe('ranking', () => {
  const cand = (employeeId: string, score: number, activeWeeks = 1, lastDay = 5) => ({ employeeId, score: { ...scoreSeason([], KEY), score, activeWeeks, lastEventAt: at(lastDay) } });

  it('orders by points, then regularity, then who got there first, then a stable id', () => {
    const ranked = rankSeason([cand('d', 100, 2, 9), cand('c', 100, 3, 20), cand('b', 100, 2, 4), cand('a', 100, 2, 4), cand('z', 250)]);
    expect(ranked.map((r) => r.employeeId)).toEqual(['z', 'c', 'a', 'b', 'd']);
    expect(ranked.map((r) => r.rank)).toEqual([1, 2, 3, 4, 5]);
  });

  it('is stable whatever the input order', () => {
    const list = [cand('d', 100), cand('c', 100), cand('b', 100), cand('a', 100)];
    expect(rankSeason([...list].reverse()).map((r) => r.employeeId)).toEqual(rankSeason(list).map((r) => r.employeeId));
  });

  it('flags ties, does not rank people without points (except the viewer) and handles an empty field', () => {
    const ranked = rankSeason([cand('a', 100), cand('b', 100), cand('c', 40), cand('nobody', 0)], 'nobody');
    expect(ranked.map((r) => [r.employeeId, r.tied])).toEqual([['a', true], ['b', true], ['c', false], ['nobody', false]]);
    expect(rankSeason([cand('nobody', 0)])).toEqual([]);
    expect(rankSeason([])).toEqual([]);
  });

  it('only awards a title with enough people and a real month of activity', () => {
    const three = rankSeason([cand('a', 90), cand('b', 50), cand('c', 10)]);
    expect(seasonOutcome(three).titleEligible).toBe(true);
    expect(seasonOutcome(three).podium.map((p) => p.employeeId)).toEqual(['a', 'b', 'c']);
    expect(seasonOutcome(rankSeason([cand('a', 90), cand('b', 50)])).titleEligible).toBe(false); // 2 participants
    expect(seasonOutcome(rankSeason([cand('a', 59), cand('b', 50), cand('c', 10)])).titleEligible).toBe(false); // winner under the minimum
    const one = seasonOutcome(rankSeason([cand('a', 90)]));
    expect(one.podium).toHaveLength(1);
    expect(one.participants).toBe(1);
    const none = seasonOutcome(rankSeason([]));
    expect(none).toEqual({ podium: [], participants: 0, titleEligible: false });
  });

  it('computes the gap to the person above and to the podium', () => {
    const ranked = rankSeason([cand('a', 300), cand('b', 200), cand('c', 150), cand('d', 120), cand('e', 100)]);
    expect(gapToNext(ranked, 'e')).toEqual({ points: 21, toRank: 4 });
    expect(gapToPodium(ranked, 'e')).toEqual({ points: 51, toRank: 3 });
    expect(gapToNext(ranked, 'a')).toBeNull();
    expect(gapToPodium(ranked, 'b')).toBeNull();
    expect(gapToNext(ranked, 'unknown')).toBeNull();
    // a tie: one point is enough to be ahead unconditionally
    expect(gapToNext(rankSeason([cand('a', 100, 3), cand('b', 100, 1)]), 'b')).toEqual({ points: 1, toRank: 1 });
  });

  it('never shows a low band', () => {
    expect(percentBand(1, 20)).toBe(10);
    expect(percentBand(5, 20)).toBe(25);
    expect(percentBand(10, 20)).toBe(50);
    expect(percentBand(11, 20)).toBeNull();
    expect(percentBand(1, 4)).toBeNull(); // too small a field for a percentage
    expect(percentBand(0, 20)).toBeNull();
  });

  it('elects the most improved person outside the podium, with a base on both months', () => {
    const c = (id: string, score: number, previousScore: number) => ({ ...cand(id, score), previousScore });
    const ranked = rankSeason([c('p1', 500, 490), c('p2', 400, 100), c('p3', 300, 290), c('x', 120, 40), c('y', 100, 90), c('new', 200, 0), c('tiny', 25, 1)]);
    // p2 progressed most but is on the podium; "new" had no base; "tiny" is under the minimum; "x" gained +80, "y" +10
    expect(risingStar(ranked)?.employeeId).toBe('x');
    expect(risingStar(rankSeason([c('a', 100, 100), c('b', 90, 90), c('c', 80, 80), c('d', 50, 60)]))).toBeNull();
    expect(risingStar([])).toBeNull();
  });
});

describe('collective goal, rules, settings', () => {
  it('reports the share of people who scored, and hides tiny populations', () => {
    expect(collectiveGoal(6, 10)).toEqual({ participants: 6, population: 10, percent: 60, target: 50, reached: true });
    expect(collectiveGoal(2, 10)?.reached).toBe(false);
    expect(collectiveGoal(3, 3)).toBeNull();
    expect(collectiveGoal(50, 10)?.percent).toBe(100);
  });

  it('generates the scoring rules from the configuration', () => {
    const rules = scoringRules();
    expect(rules.find((r) => r.label === 'Phishing signalé')?.points).toBe('20 à 50');
    expect(rules.every((r) => ['REFLEX', 'LEARNING', 'CHALLENGE'].includes(r.family))).toBe(true);
  });

  it('adds the recognition switch: on by default, dependent on the ranking master switch', () => {
    expect(DEFAULT_GAMIFICATION_SETTINGS.recognition).toBe(true);
    expect(sanitizeGamificationSettings({ recognition: false }).recognition).toBe(false);
    expect(sanitizeGamificationSettings({ recognition: 'no' }).recognition).toBe(true);
    expect(effectiveSettings({ ...DEFAULT_GAMIFICATION_SETTINGS, leaderboard: false }).recognition).toBe(false);
    expect(effectiveSettings({ ...DEFAULT_GAMIFICATION_SETTINGS, enabled: false }).recognition).toBe(false);
    expect(effectiveSettings({ ...DEFAULT_GAMIFICATION_SETTINGS, leaderboardIndividual: false }).recognition).toBe(true);
  });
});

describe("managers' named view (managerNames)", () => {
  it('is off by default, only an explicit true switches it on, and it never outlives the master switch', () => {
    expect(DEFAULT_GAMIFICATION_SETTINGS.managerNames).toBe(false);
    expect(sanitizeGamificationSettings({}).managerNames).toBe(false);
    expect(sanitizeGamificationSettings({ managerNames: 'yes' }).managerNames).toBe(false);
    expect(sanitizeGamificationSettings({ managerNames: true }).managerNames).toBe(true);
    expect(effectiveSettings(sanitizeGamificationSettings({ managerNames: true, enabled: false })).managerNames).toBe(false);
  });
});

describe('withPlan (Cyber League reserved to Pro)', () => {
  it('without the league, no ranking survives — XP, badges, challenges and the managers\' setting do', () => {
    const stored = sanitizeGamificationSettings({ leaderboardIndividual: true, managerNames: true });
    const s = effectiveSettings(withPlan(stored, false));
    expect([s.leaderboard, s.leaderboardIndividual, s.leaderboardTeams, s.recognition]).toEqual([false, false, false, false]);
    expect([s.enabled, s.xp, s.badges, s.challenges, s.managerNames]).toEqual([true, true, true, true, true]);
    expect(withPlan(stored, true)).toBe(stored);
  });
});

describe('tie-break on the last point that counted (F7)', () => {
  const ev = (t: string, xp: number, iso: string, id: string) => ({ eventType: t, xp, at: new Date(iso), sourceId: id });
  const days = ['05', '06', '07', '08', '09', '10']; // Mon 5 → Sat 10 October 2026: one ISO week
  const a = days.map((d, i) => ev('PHISHING_REPORTED', 30, `2026-10-${d}T09:00:00Z`, `A${i}`));
  const b6 = days.map((d, i) => ev('PHISHING_REPORTED', 30, `2026-10-${d}T08:00:00Z`, `B${i}`)); // always an hour earlier than A
  const b7 = [...b6, ev('PHISHING_REPORTED', 30, '2026-10-11T18:00:00Z', 'B7')]; // a 7th report that week: past the ceiling, worth 0
  it('an action past the weekly ceiling earns nothing and does not move the tie-break date', () => {
    const sb = scoreSeason(b7, '2026-10');
    expect(sb.score).toBe(scoreSeason(b6, '2026-10').score);
    expect(sb.lastEventAt?.toISOString()).toBe('2026-10-10T08:00:00.000Z');
  });
  it('so one more good action can never cost a tie: B stays ahead of A with or without the 7th report', () => {
    const rank = (b: typeof b6) => rankSeason([{ employeeId: 'a', score: scoreSeason(a, '2026-10') }, { employeeId: 'b', score: scoreSeason(b, '2026-10') }]).map((r) => r.employeeId).join();
    expect(rank(b6)).toBe('b,a');
    expect(rank(b7)).toBe('b,a');
  });
  it('a half-value action (4th–6th of the week) still counts as a point earned', () => {
    expect(scoreSeason(a.slice(0, 4), '2026-10').lastEventAt?.toISOString()).toBe('2026-10-08T09:00:00.000Z');
  });
});
