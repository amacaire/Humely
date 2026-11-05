import { HRM_V1 } from '../../risk/engine/config';
import { deriveRetests as hrmDeriveRetests } from '../../risk/engine/features';
import {
  BADGE_CATALOG, CHALLENGE_CATALOG, DEFAULT_GAMIFICATION_SETTINGS, GAMIFICATION_V1, buildFacts, buildTeamLeaderboard, computeStreak, dedupeAwards,
  currentPeriodKey, deriveAwards, deriveRetests, effectiveSettings, evaluateBadge, evaluateChallenge, isoWeekKey, levelForXp, levelProgress, maskName, newUnlocks, nextBestAction,
  personalBest, progression, reportXp, sanitizeGamificationSettings, type EmployeeFacts, type Exposure, type TrainingItem,
} from './index';

const day = (n: number) => new Date(Date.UTC(2026, 0, 1) + n * 86_400_000);
let seq = 0;
const expo = (over: Partial<Exposure> & { d: number }): Exposure => ({
  id: `e${++seq}`, campaignId: `c${seq}`, at: day(over.d), difficulty: 'MEDIUM', category: 'Identity', campaignCompleted: true, failed: false, reported: false, ...over,
});
const train = (over: Partial<TrainingItem> & { d: number }): TrainingItem => ({ id: `t${++seq}`, kind: 'TRAINING', key: 'm1', completedAt: day(over.d), score: null, ...over });
const emptyFacts = (over: Partial<EmployeeFacts> = {}): EmployeeFacts => ({
  reported: 0, reportedHard: 0, successes: 0, successesHard: 0, trainings: 0, learnings: 0, quizzesHigh: 0, comebacks: 0, retestSuccesses: 0, improving: 0,
  categorySuccesses: {}, distinctCategories: 0, streakCurrent: 0, streakBest: 0, activeDays: 0, level: 1, ...over,
});

describe('XP rules', () => {
  it('is difficulty-aware and halves a report that came after interaction', () => {
    expect(reportXp('EASY', false)).toBe(20);
    expect(reportXp('HARD', false)).toBe(40);
    expect(reportXp('EXPERT', false)).toBe(50);
    expect(reportXp('HARD', true)).toBe(20);
  });
  it('rewards a report, an avoided simulation, a comeback', () => {
    const a = expo({ d: 1, failed: true });
    const b = expo({ d: 20, reported: true });
    const awards = deriveAwards({ exposures: [a, b], trainings: [] });
    expect(awards.map((x) => x.eventType).sort()).toEqual(['COMEBACK', 'PHISHING_REPORTED']);
    expect(awards.find((x) => x.eventType === 'COMEBACK')!.xp).toBe(50);
  });
  it('gives nothing for a failed, unreported simulation and nothing while the campaign runs', () => {
    expect(deriveAwards({ exposures: [expo({ d: 1, failed: true })], trainings: [] })).toEqual([]);
    expect(deriveAwards({ exposures: [expo({ d: 1, campaignCompleted: false })], trainings: [] })).toEqual([]);
  });
  it('caps easy "avoided" rewards per ISO week', () => {
    const same = [1, 2, 3, 4, 5].map((n) => expo({ d: n - 1 })); // Thu..Mon spans two ISO weeks (Jan 1 2026 is a Thursday)
    const week1 = same.filter((e) => isoWeekKey(e.at) === isoWeekKey(day(0)));
    const awards = deriveAwards({ exposures: same, trainings: [] });
    const inWeek1 = awards.filter((a) => isoWeekKey(a.occurredAt) === isoWeekKey(day(0)));
    expect(week1.length).toBeGreaterThan(GAMIFICATION_V1.caps.avoidedPerWeek - 1);
    expect(inWeek1.length).toBeLessThanOrEqual(GAMIFICATION_V1.caps.avoidedPerWeek);
  });
  it('rewards training, learning and quiz once per repeat window (anti-farming)', () => {
    const t = [train({ d: 1, score: 80 }), train({ d: 5, score: 95 }), train({ d: 200, score: 60 })];
    const awards = deriveAwards({ exposures: [], trainings: t });
    expect(awards.filter((a) => a.eventType === 'TRAINING_COMPLETED')).toHaveLength(2);
    expect(awards.filter((a) => a.eventType === 'QUIZ_PASSED')).toHaveLength(1);
    const learning = deriveAwards({ exposures: [], trainings: [train({ d: 1, kind: 'LEARNING', key: 'learning:c1', score: 70 })] });
    expect(learning.map((a) => a.eventType).sort()).toEqual(['LEARNING_COMPLETED', 'QUIZ_PASSED']);
  });
  it('rewards applied learning when the retest is a success, not when it fails', () => {
    const t = train({ d: 10 });
    const ok = deriveAwards({ exposures: [expo({ d: 20, reported: true })], trainings: [t] });
    expect(ok.some((a) => a.eventType === 'APPLIED_LEARNING' && a.xp === 50)).toBe(true);
    const ko = deriveAwards({ exposures: [expo({ d: 20, failed: true })], trainings: [t] });
    expect(ko.some((a) => a.eventType === 'APPLIED_LEARNING')).toBe(false);
  });
  it('is deterministic and replay-safe: the same facts produce the same idempotency keys', () => {
    const input = { exposures: [expo({ d: 1, reported: true }), expo({ d: 9 })], trainings: [train({ d: 3, score: 88 })] };
    const keys = (xs: ReturnType<typeof deriveAwards>) => xs.map((a) => `${a.eventType}|${a.sourceType}|${a.sourceId}`).sort();
    expect(keys(deriveAwards(input))).toEqual(keys(deriveAwards(input)));
    const twice = dedupeAwards([...deriveAwards(input), ...deriveAwards(input)]);
    expect(twice).toHaveLength(deriveAwards(input).length);
  });
  it('never yields negative XP', () => {
    const all = deriveAwards({ exposures: [expo({ d: 1, failed: true }), expo({ d: 2, failed: true, reported: true })], trainings: [] });
    expect(all.every((a) => a.xp > 0)).toBe(true);
  });
});

describe('retest parity with the Human Risk engine', () => {
  it('derives exactly the same retests', () => {
    const exposures = [expo({ d: 5 }), expo({ d: 30, failed: true }), expo({ d: 60 }), expo({ d: 400 }), expo({ d: 401, failed: true })];
    const trainings = [train({ d: 4 }), train({ d: 10 }), train({ d: 50 }), train({ d: 300 })];
    const mine = deriveRetests(exposures, trainings).map((r) => `${r.exposureId}:${r.trainingId}:${r.success}`);
    const hrm = hrmDeriveRetests(
      exposures.map((e) => ({ id: e.id, at: e.at, failed: e.failed }) as never),
      trainings.map((t) => ({ id: t.id, assignedAt: t.completedAt, completedAt: t.completedAt, score: t.score })),
      HRM_V1,
    ).map((r) => `${r.exposureId}:${r.trainingId}:${r.success}`);
    expect(GAMIFICATION_V1.retest.windowDays).toBe(HRM_V1.retest.windowDays);
    expect(mine).toEqual(hrm);
    expect(mine.length).toBeGreaterThan(0);
  });
});

describe('levels', () => {
  it('maps XP to the seven levels and never goes below the first', () => {
    expect(levelForXp(-50).name).toBe('Initié');
    expect(levelForXp(99).level).toBe(1);
    expect(levelForXp(100).name).toBe('Vigilant');
    expect(levelForXp(2400).name).toBe('Cyber Guardian');
    expect(levelForXp(99999).level).toBe(7);
  });
  it('computes progress toward the next level', () => {
    const p = levelProgress(200);
    expect(p.current.level).toBe(2);
    expect(p.next!.level).toBe(3);
    expect(p.percent).toBe(50);
    expect(p.remaining).toBe(100);
    expect(levelProgress(5000)).toMatchObject({ next: null, percent: 100, remaining: 0 });
  });
});

describe('streak', () => {
  it('grows on good reactions, resets on interaction, keeps the best, ignores running campaigns', () => {
    const s = computeStreak([expo({ d: 1 }), expo({ d: 2, reported: true }), expo({ d: 3 }), expo({ d: 4, failed: true }), expo({ d: 5 }), expo({ d: 6, campaignCompleted: false })]);
    expect(s).toEqual({ current: 1, best: 3 });
  });
  it('is not punished by the absence of campaigns', () => {
    expect(computeStreak([])).toEqual({ current: 0, best: 0 });
    expect(computeStreak([expo({ d: 1 }), expo({ d: 2 })]).current).toBe(2);
  });
});

describe('badges', () => {
  it('evaluates tiers and progress', () => {
    const radar = BADGE_CATALOG.find((b) => b.slug === 'radar-active')!;
    expect(evaluateBadge(radar, emptyFacts({ reported: 4 }))).toMatchObject({ earned: [], target: 5, percent: 80, complete: false });
    expect(evaluateBadge(radar, emptyFacts({ reported: 16 })).earned).toEqual(['BRONZE', 'ARGENT']);
    expect(evaluateBadge(radar, emptyFacts({ reported: 60 }))).toMatchObject({ earned: ['BRONZE', 'ARGENT', 'OR', 'PLATINE'], complete: true });
  });
  it('requires ALL sub-criteria and category mastery', () => {
    const social = BADGE_CATALOG.find((b) => b.slug === 'expert-social-engineering')!;
    expect(evaluateBadge(social, emptyFacts({ distinctCategories: 6 })).complete).toBe(false);
    expect(evaluateBadge(social, emptyFacts({ distinctCategories: 6, successesHard: 1 })).complete).toBe(true);
    const fin = BADGE_CATALOG.find((b) => b.slug === 'finance-guardian')!;
    expect(evaluateBadge(fin, emptyFacts({ categorySuccesses: { Finance: 3 } })).complete).toBe(true);
    expect(evaluateBadge(fin, emptyFacts({ categorySuccesses: { Identity: 9 } })).complete).toBe(false);
  });
  it('unlocks are idempotent', () => {
    const facts = emptyFacts({ reported: 5 });
    const first = newUnlocks(BADGE_CATALOG, facts, new Set());
    expect(first.map((u) => `${u.slug}:${u.tier}`)).toEqual(expect.arrayContaining(['oeil-de-lynx:BASE', 'radar-active:BRONZE']));
    expect(newUnlocks(BADGE_CATALOG, facts, new Set(first.map((u) => `${u.slug}:${u.tier}`)))).toEqual([]);
  });
  it('has a healthy, unique catalogue with only positive criteria', () => {
    expect(BADGE_CATALOG.length).toBeGreaterThanOrEqual(24);
    expect(new Set(BADGE_CATALOG.map((b) => b.slug)).size).toBe(BADGE_CATALOG.length);
    expect(JSON.stringify(BADGE_CATALOG)).not.toMatch(/failed|clicked|erreur|cliqu/i);
  });
  it('builds facts from behaviour: harder reports and mastery need MEDIUM+ difficulty', () => {
    const exposures = [expo({ d: 1, difficulty: 'EASY', category: 'Finance', reported: true }), expo({ d: 2, difficulty: 'HARD', category: 'Finance', reported: true }), expo({ d: 3, difficulty: 'MEDIUM', category: 'Finance' })];
    const f = buildFacts({ exposures, trainings: [], totalXp: 120 });
    expect(f.reported).toBe(2);
    expect(f.reportedHard).toBe(1);
    expect(f.categorySuccesses.Finance).toBe(2);
    expect(f.level).toBe(2);
    expect(f.streakBest).toBe(3);
  });
});

describe('leaderboards and privacy', () => {
  it('masks names per mode', () => {
    expect(maskName('Camille', 'Durand', 'NAMES', 'X #1')).toBe('Camille D.');
    expect(maskName('Camille', 'Durand', 'INITIALS', 'X #1')).toBe('C.D.');
    expect(maskName('Camille', 'Durand', 'ANONYMOUS', 'Sentinelle #3')).toBe('Sentinelle #3');
    expect(maskName('', '', 'NAMES', 'Initié #1')).toBe('Initié #1');
  });
  it('normalises teams by ratios and hides groups under the privacy threshold', () => {
    const t = buildTeamLeaderboard([
      { groupId: '1', name: 'Grande équipe', members: 200, participants: 100, exposures: 200, reports: 40, trainingsAssigned: 50, trainingsCompleted: 25 },
      { groupId: '2', name: 'Petite équipe', members: 10, participants: 9, exposures: 10, reports: 5, trainingsAssigned: 0, trainingsCompleted: 0 },
      { groupId: '3', name: 'Trio', members: 3, participants: 3, exposures: 3, reports: 3, trainingsAssigned: 3, trainingsCompleted: 3 },
    ]);
    expect(t.hidden).toBe(1);
    expect(t.rows.map((r) => r.name)).toEqual(['Petite équipe', 'Grande équipe']);
    expect(t.rows[0].completion).toBeNull();
    expect(JSON.stringify(t)).not.toContain('Trio');
  });
});

describe('progression, personal best, missions, settings', () => {
  const now = new Date(Date.UTC(2026, 2, 18)); // Wednesday
  it('computes a period delta only when the base is meaningful', () => {
    const pts = [{ at: new Date(Date.UTC(2026, 2, 3)), xp: 50 }, { at: new Date(Date.UTC(2026, 2, 12)), xp: 30 }, { at: new Date(Date.UTC(2026, 2, 16)), xp: 45 }];
    expect(progression(pts, 'week', now)).toMatchObject({ current: 45, previous: 30, delta: 15, percent: 50 });
    expect(progression([{ at: new Date(Date.UTC(2026, 2, 16)), xp: 45 }, { at: new Date(Date.UTC(2026, 2, 10)), xp: 10 }], 'week', now).percent).toBeNull();
    expect(progression(pts, 'all-time', now).current).toBe(125);
  });
  it('detects a personal best only when there is a previous best to beat', () => {
    const pts = [{ at: new Date(Date.UTC(2026, 2, 3)), xp: 40 }, { at: new Date(Date.UTC(2026, 2, 16)), xp: 60 }];
    expect(personalBest(pts, now)).toMatchObject({ isBest: true, bestXp: 40, currentXp: 60 });
    expect(personalBest([{ at: new Date(Date.UTC(2026, 2, 16)), xp: 60 }], now).isBest).toBe(false);
  });
  it('proposes a positive next action and never mentions errors', () => {
    const start = nextBestAction(emptyFacts(), 0, BADGE_CATALOG);
    expect(start.kind).toBe('START');
    const a = nextBestAction(emptyFacts({ reported: 2, successes: 2 }), 60, BADGE_CATALOG);
    expect(a.title).toBeTruthy();
    expect(JSON.stringify(a)).not.toMatch(/erreur|cliqu|risque/i);
  });
  it('sanitises settings with prudent defaults and drops unknown or mistyped input', () => {
    expect(DEFAULT_GAMIFICATION_SETTINGS).toMatchObject({ leaderboardTeams: true, leaderboardIndividual: false, displayMode: 'ANONYMOUS' });
    expect(sanitizeGamificationSettings(null)).toEqual(DEFAULT_GAMIFICATION_SETTINGS);
    const s = sanitizeGamificationSettings({ leaderboardIndividual: 'yes', displayMode: 'EVIL', xp: false, extra: 1, enabledAt: 'nope' });
    expect(s).toEqual({ ...DEFAULT_GAMIFICATION_SETTINGS, xp: false });
    expect(sanitizeGamificationSettings({ displayMode: 'NAMES' }).displayMode).toBe('NAMES');
  });
  it('master switch disables everything in effect', () => {
    const e = effectiveSettings({ ...DEFAULT_GAMIFICATION_SETTINGS, enabled: false });
    expect(Object.values({ ...e, displayMode: 0, enabledAt: 0, cyberHealth: 0 }).filter((v) => v === true)).toHaveLength(0);
    expect(effectiveSettings({ ...DEFAULT_GAMIFICATION_SETTINGS, leaderboard: false }).leaderboardTeams).toBe(false);
    // "Mon Cyber Health" belongs to the Human Risk side: switching the gamification off does not switch it off.
    expect(e.cyberHealth).toBe(true);
  });
});

describe('challenges', () => {
  const now = new Date(Date.UTC(2026, 0, 14)); // Wednesday, ISO week 3
  it('counts weekly progress only inside the current ISO week', () => {
    const weekly = CHALLENGE_CATALOG.find((c) => c.kind === 'WEEKLY')!;
    const exposures = [expo({ d: 2, reported: true }), expo({ d: 12, reported: true })]; // Jan 3 (last week), Jan 13 (this week)
    const state = evaluateChallenge(weekly, { exposures, trainings: [] }, { now });
    expect(state).toMatchObject({ progress: 1, target: 2, complete: false });
    const done = evaluateChallenge(weekly, { exposures: [...exposures, expo({ d: 11, reported: true })], trainings: [] }, { now });
    expect(done.complete).toBe(true);
  });
  it('one-off challenges count only from the start date and honour the difficulty floor', () => {
    const hunter = CHALLENGE_CATALOG.find((c) => c.slug === 'phishing-hunter')!;
    const exposures = [expo({ d: 1, reported: true }), expo({ d: 10, reported: true, difficulty: 'EASY' }), expo({ d: 11, reported: true }), expo({ d: 12, reported: true })];
    expect(evaluateChallenge(hunter, { exposures, trainings: [] }, { now, since: day(5) })).toMatchObject({ progress: 2, complete: false });
    expect(evaluateChallenge(hunter, { exposures, trainings: [] }, { now, since: day(0) }).complete).toBe(true);
  });
  it('never exceeds the target and uses period keys', () => {
    const c = CHALLENGE_CATALOG[1];
    const many = Array.from({ length: 6 }, (_, i) => expo({ d: 20 + i, reported: true }));
    expect(evaluateChallenge(c, { exposures: many, trainings: [] }, { now, since: day(0) })).toMatchObject({ progress: 3, percent: 100 });
    expect(currentPeriodKey(CHALLENGE_CATALOG[0], now)).toBe(isoWeekKey(now));
    expect(currentPeriodKey(c, now)).toBe('ONCE');
  });
});
