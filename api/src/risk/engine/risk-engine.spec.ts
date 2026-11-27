import { modelWithMinGroupSize } from '../../common/privacy-settings';
import {
  HRM_V1,
  aggregateRisk,
  computeEmployeeRisk,
  computeMomentum,
  computePriority,
  contextFromAggregate,
  contextFromEmployee,
  decayFactor,
  evaluateAt,
  explainModel,
  buildExecutiveSummary,
  generateRecommendations,
  levelForScore,
  normalizeSimulationEvents,
  normalizeTrainingAssignments,
  priorOverall,
  type BehavioralSignal,
  type CoreRiskResult,
  type EmployeeRiskResult,
  type RawSimulationEvent,
  type RawTrainingAssignment,
} from './index';

const DAY = 86_400_000;
const NOW = new Date('2026-09-19T10:00:00Z');
const daysAgo = (n: number) => new Date(NOW.getTime() - n * DAY);
const ORG = 'org-1';

let seq = 0;
const id = (prefix: string) => `${prefix}-${++seq}`;

interface ExposureOpts {
  ago: number;
  employee?: string;
  campaign?: string;
  difficulty?: string | null;
  landing?: boolean;
  opened?: boolean;
  clicked?: boolean;
  visited?: boolean;
  submitted?: boolean;
  reported?: boolean;
  duplicates?: number;
}

/** One simulation exposure = one recipient + its raw campaign_events rows. */
function exposure(o: ExposureOpts): RawSimulationEvent[] {
  const recipientId = id('rcp');
  const base = {
    organizationId: ORG,
    employeeId: o.employee ?? 'emp-1',
    recipientId,
    campaignId: o.campaign ?? id('cmp'),
    scenarioDifficulty: o.difficulty === undefined ? 'MEDIUM' : o.difficulty,
    hasLandingPage: o.landing ?? false,
  };
  const at = (offsetMinutes: number) => new Date(daysAgo(o.ago).getTime() + offsetMinutes * 60_000);
  const rows: RawSimulationEvent[] = [{ ...base, eventId: id('evt'), eventType: 'SENT', occurredAt: at(0) }];
  const push = (eventType: string, minutes: number) => {
    for (let i = 0; i <= (o.duplicates ?? 0); i += 1) rows.push({ ...base, eventId: id('evt'), eventType, occurredAt: at(minutes + i) });
  };
  if (o.opened || o.clicked || o.submitted) push('OPENED', 5);
  if (o.clicked || o.submitted) push('CLICKED', 10);
  if (o.visited || o.submitted) push('VISITED', 11);
  if (o.submitted) push('FORM_SUBMITTED', 12);
  if (o.reported) push('REPORTED', 20);
  return rows;
}

const signalsOf = (...groups: RawSimulationEvent[][]): BehavioralSignal[] => normalizeSimulationEvents(groups.flat(), HRM_V1).signals;

const training = (over: Partial<RawTrainingAssignment> & { createdAgo: number; completedAgo?: number }): RawTrainingAssignment => ({
  id: id('trn'),
  organizationId: ORG,
  employeeId: 'emp-1',
  status: over.completedAgo === undefined ? 'ASSIGNED' : 'COMPLETED',
  score: over.completedAgo === undefined ? null : 90,
  createdAt: daysAgo(over.createdAgo),
  completedAt: over.completedAgo === undefined ? null : daysAgo(over.completedAgo),
});

const withTraining = (raw: BehavioralSignal[], ...items: RawTrainingAssignment[]) => [...raw, ...normalizeTrainingAssignments(items, HRM_V1).signals];

describe('HRM_V1 — configuration', () => {
  it('maps scores to the five documented levels', () => {
    expect(levelForScore(0, HRM_V1)).toBe('VERY_LOW');
    expect(levelForScore(19, HRM_V1)).toBe('VERY_LOW');
    expect(levelForScore(20, HRM_V1)).toBe('LOW');
    expect(levelForScore(39, HRM_V1)).toBe('LOW');
    expect(levelForScore(40, HRM_V1)).toBe('MODERATE');
    expect(levelForScore(60, HRM_V1)).toBe('HIGH');
    expect(levelForScore(79, HRM_V1)).toBe('HIGH');
    expect(levelForScore(80, HRM_V1)).toBe('VERY_HIGH');
    expect(levelForScore(100, HRM_V1)).toBe('VERY_HIGH');
  });

  it('applies the documented temporal decay bands', () => {
    expect(decayFactor(0, HRM_V1)).toBe(1);
    expect(decayFactor(30, HRM_V1)).toBe(1);
    expect(decayFactor(31, HRM_V1)).toBe(0.75);
    expect(decayFactor(120, HRM_V1)).toBe(0.5);
    expect(decayFactor(300, HRM_V1)).toBe(0.25);
    expect(decayFactor(1000, HRM_V1)).toBeLessThan(0.1);
  });

  it('is versioned', () => {
    expect(HRM_V1.version).toBe('HRM_V1');
    expect(evaluateAt([], NOW).version).toBe('HRM_V1');
  });
});

describe('signal normalisation', () => {
  it('never turns delivery plumbing or unknown events into behaviour', () => {
    const rows = exposure({ ago: 5 });
    rows.push({ ...rows[0], eventId: 'x1', eventType: 'QUEUED' }, { ...rows[0], eventId: 'x2', eventType: 'FAILED' }, { ...rows[0], eventId: 'x3', eventType: 'SOMETHING_NEW' });
    const { signals } = normalizeSimulationEvents(rows, HRM_V1);
    expect(signals.map((s) => s.eventType)).toEqual(['EXPOSED']);
  });

  it('collapses replayed / duplicated events into one signal (anti-inflation)', () => {
    const once = signalsOf(exposure({ ago: 5, clicked: true }));
    const replayed = signalsOf(exposure({ ago: 5, clicked: true, duplicates: 49 }));
    expect(replayed).toHaveLength(once.length);
    expect(evaluateAt(replayed, NOW).score).toBe(evaluateAt(once, NOW).score);
  });

  it('keeps the earliest occurrence of a duplicated event', () => {
    const rows = exposure({ ago: 5, clicked: true });
    const click = rows.find((r) => r.eventType === 'CLICKED')!;
    rows.push({ ...click, eventId: 'late', occurredAt: new Date(new Date(click.occurredAt).getTime() + DAY) });
    const kept = normalizeSimulationEvents(rows, HRM_V1).signals.find((s) => s.eventType === 'CLICKED')!;
    expect(kept.eventId).toBe(click.eventId);
  });

  it('drops malformed rows instead of throwing or poisoning the score', () => {
    const rows = [
      ...exposure({ ago: 3, clicked: true }),
      { eventId: 'bad-date', organizationId: ORG, employeeId: 'emp-1', recipientId: 'r', campaignId: 'c', eventType: 'CLICKED', occurredAt: 'not-a-date' },
      { eventId: 7, organizationId: ORG } as unknown as RawSimulationEvent,
      null as unknown as RawSimulationEvent,
    ];
    const { signals, skipped } = normalizeSimulationEvents(rows, HRM_V1);
    expect(skipped).toBe(3);
    expect(() => evaluateAt(signals, NOW)).not.toThrow();
  });

  it('keeps metadata to flat primitives and never keeps anything that looks like a secret payload', () => {
    const rows = exposure({ ago: 1 });
    rows[0].metadata = { ok: 'yes', nested: { password: 'hunter2' }, list: [1, 2], long: 'x'.repeat(500), n: 3 };
    const meta = normalizeSimulationEvents(rows, HRM_V1).signals[0].metadata!;
    expect(meta).toEqual({ ok: 'yes', n: 3 });
    expect(JSON.stringify(meta)).not.toContain('hunter2');
  });

  it('maps unknown difficulty to the neutral level and EASY/MEDIUM/HARD to 2/3/4', () => {
    const level = (difficulty: string | null) => normalizeSimulationEvents(exposure({ ago: 1, difficulty }), HRM_V1).signals[0].difficulty;
    expect(level('EASY')).toBe(2);
    expect(level('MEDIUM')).toBe(3);
    expect(level('HARD')).toBe(4);
    expect(level(null)).toBe(3);
    expect(level('WEIRD')).toBe(3);
  });
});

describe('individual risk — basics', () => {
  it('0 events → NO_DATA, no score (never a reassuring 0)', () => {
    const result = evaluateAt([], NOW);
    expect(result.dataState).toBe('NO_DATA');
    expect(result.score).toBeNull();
    expect(result.riskLevel).toBeNull();
    expect(result.confidence).toBe(0);
    expect(result.factors).toEqual([]);
  });

  it('training alone is not behavioural data', () => {
    const result = evaluateAt(withTraining([], training({ createdAgo: 30, completedAgo: 20 })), NOW);
    expect(result.score).toBeNull();
    expect(result.dataState).toBe('NO_DATA');
  });

  it('opening an email alone is not a risk signal', () => {
    const opened = evaluateAt(signalsOf(exposure({ ago: 5, opened: true })), NOW);
    const ignored = evaluateAt(signalsOf(exposure({ ago: 5 })), NOW);
    expect(opened.score).toBe(ignored.score);
  });

  it('1 click on 1 simulation is a moderate signal, not "very high risk"', () => {
    const result = evaluateAt(signalsOf(exposure({ ago: 5, clicked: true })), NOW);
    expect(result.score).not.toBeNull();
    expect(result.score!).toBeLessThan(60);
    expect(result.riskLevel).not.toBe('VERY_HIGH');
    expect(result.riskLevel).not.toBe('HIGH');
  });

  it('small sample: 1/1 is never 100 and never high confidence', () => {
    const result = evaluateAt(signalsOf(exposure({ ago: 2, clicked: true })), NOW);
    expect(result.dimensions.phishing!).toBeLessThan(60);
    expect(result.confidence).toBeLessThan(40);
    expect(result.dataState).toBe('LOW_CONFIDENCE');
  });

  it('is deterministic: same input, same output', () => {
    const signals = signalsOf(exposure({ ago: 10, clicked: true }), exposure({ ago: 40, reported: true }));
    expect(computeEmployeeRisk('emp-1', signals, NOW)).toEqual(computeEmployeeRisk('emp-1', signals, NOW));
  });

  it('outputs integers only (no false precision)', () => {
    const r = evaluateAt(signalsOf(exposure({ ago: 10, clicked: true }), exposure({ ago: 20 }), exposure({ ago: 50, reported: true })), NOW);
    expect(Number.isInteger(r.score)).toBe(true);
    for (const value of Object.values(r.dimensions)) if (value !== null) expect(Number.isInteger(value)).toBe(true);
  });

  it('ignores anything that happens after the evaluation date (replayable at any past date)', () => {
    const signals = signalsOf(exposure({ ago: 100, reported: true }), exposure({ ago: 2, clicked: true }));
    const past = evaluateAt(signals, daysAgo(50));
    expect(past.exposureCount).toBe(1);
    expect(past.features.exposures90).toBe(1);
  });
});

describe('individual risk — behaviour', () => {
  it('repeated clicks raise the risk well above an isolated click, and surface a repetition factor', () => {
    const single = evaluateAt(signalsOf(exposure({ ago: 10, clicked: true }), exposure({ ago: 20 }), exposure({ ago: 30 }), exposure({ ago: 40 }), exposure({ ago: 50 })), NOW);
    const repeated = evaluateAt(signalsOf(...[10, 20, 30, 40, 50].map((ago) => exposure({ ago, clicked: true }))), NOW);
    expect(repeated.score!).toBeGreaterThan(single.score! + 10);
    expect(repeated.factors.some((f) => f.type === 'REPEATED_PHISHING_INTERACTIONS')).toBe(true);
    expect(single.factors.some((f) => f.type === 'REPEATED_PHISHING_INTERACTIONS')).toBe(false);
  });

  it('caps the repetition bonus (no unbounded growth)', () => {
    const many = evaluateAt(signalsOf(...Array.from({ length: 30 }, (_, i) => exposure({ ago: 1 + i * 2, clicked: true }))), NOW);
    const repetition = many.factors.find((f) => f.type === 'REPEATED_PHISHING_INTERACTIONS')!;
    expect(repetition.impact).toBeLessThanOrEqual(HRM_V1.repetition.maxBonus);
    expect(many.score!).toBeLessThanOrEqual(100);
  });

  it('a credential interaction weighs more than a simple click', () => {
    const click = evaluateAt(signalsOf(exposure({ ago: 5, landing: true, clicked: true })), NOW);
    const submit = evaluateAt(signalsOf(exposure({ ago: 5, landing: true, submitted: true })), NOW);
    expect(submit.score!).toBeGreaterThan(click.score!);
    expect(submit.dimensions.credential!).toBeGreaterThan(click.dimensions.credential!);
  });

  it('credential dimension is not measured when no simulation had a login page', () => {
    const r = evaluateAt(signalsOf(exposure({ ago: 5, clicked: true }), exposure({ ago: 15 })), NOW);
    expect(r.dimensions.credential).toBeNull();
  });

  it('the exact same click behaviour scores comparably whether or not the campaign had a login page', () => {
    // Regression for a confirmed renormalisation artefact: dropping `credential` (weight 45) out of the
    // weighted average when no landing page exists used to hand its weight to `reporting` (already
    // pessimistic by default), inflating the score ~17 points (39 → 56, LOW → MODERATE) for a person
    // who behaved identically either way. See docs/audits/risque-humain-audit.md §11.4.
    const withLanding = evaluateAt(signalsOf(exposure({ ago: 5, landing: true, clicked: true })), NOW);
    const withoutLanding = evaluateAt(signalsOf(exposure({ ago: 5, landing: false, clicked: true })), NOW);
    expect(withoutLanding.dimensions.credential).toBeNull();
    expect(withLanding.dimensions.credential).not.toBeNull();
    expect(Math.abs(withLanding.score! - withoutLanding.score!)).toBeLessThanOrEqual(3);
  });

  it('correct reporting is a positive signal and lowers the risk vs. ignoring', () => {
    const ignore = evaluateAt(signalsOf(...[5, 15, 25, 35].map((ago) => exposure({ ago }))), NOW);
    const report = evaluateAt(signalsOf(...[5, 15, 25, 35].map((ago) => exposure({ ago, reported: true }))), NOW);
    expect(report.score!).toBeLessThan(ignore.score!);
    expect(report.positiveSignals.some((p) => p.type === 'REPORTED_SIMULATIONS' && p.count === 4)).toBe(true);
    expect(report.factors.some((f) => f.type === 'POSITIVE_REPORTING_BEHAVIOR' && f.direction === 'RISK_REDUCING')).toBe(true);
  });

  it('recency: an old failure influences the score less than a recent one', () => {
    const recent = evaluateAt(signalsOf(exposure({ ago: 10, clicked: true })), NOW);
    const old = evaluateAt(signalsOf(exposure({ ago: 300, clicked: true })), NOW);
    expect(old.score!).toBeLessThan(recent.score!);
  });

  it('difficulty: failing a very hard simulation counts less than failing a basic one', () => {
    const easy = evaluateAt(signalsOf(exposure({ ago: 10, clicked: true, difficulty: 'EASY' })), NOW);
    const hard = evaluateAt(signalsOf(exposure({ ago: 10, clicked: true, difficulty: 'HARD' })), NOW);
    expect(hard.dimensions.phishing!).toBeLessThan(easy.dimensions.phishing!);
  });

  it('difficulty: resisting a hard simulation is stronger evidence than resisting an easy one', () => {
    const passes = (difficulty: string) => signalsOf(...[5, 15, 25, 35, 45].map((ago) => exposure({ ago, difficulty })));
    const easyPass = evaluateAt(passes('EASY'), NOW);
    const hardPass = evaluateAt(passes('HARD'), NOW);
    expect(hardPass.dimensions.phishing!).toBeLessThan(easyPass.dimensions.phishing!);
  });

  it('completing a training does not, on its own, make someone low risk', () => {
    const before = evaluateAt(signalsOf(exposure({ ago: 10, clicked: true }), exposure({ ago: 40, clicked: true })), NOW);
    const after = evaluateAt(withTraining(signalsOf(exposure({ ago: 10, clicked: true }), exposure({ ago: 40, clicked: true })), training({ createdAgo: 9, completedAgo: 8 })), NOW);
    expect(after.score!).toBeLessThan(before.score!);
    expect(before.score! - after.score!).toBeLessThanOrEqual(HRM_V1.training.completionCreditCap + 5);
    expect(after.score!).toBeGreaterThanOrEqual(40);
  });

  it('a pending (not yet overdue) training is not counted against the person', () => {
    const base = signalsOf(exposure({ ago: 10 }));
    const fresh = evaluateAt(withTraining(base, training({ createdAgo: 2 })), NOW);
    expect(fresh.dimensions.trainingEngagement).toBeNull();
    const overdue = evaluateAt(withTraining(base, training({ createdAgo: 20 })), NOW);
    expect(overdue.dimensions.trainingEngagement).not.toBeNull();
    expect(overdue.features.pendingTrainings).toBe(1);
  });
});

describe('closed loop — training → retest → risk reduction', () => {
  const failing = () => [exposure({ ago: 120, clicked: true }), exposure({ ago: 100, clicked: true })];

  it('derives a successful retest from the first simulation after a training', () => {
    const signals = withTraining(signalsOf(...failing(), exposure({ ago: 60 })), training({ createdAgo: 95, completedAgo: 90 }));
    const r = evaluateAt(signals, NOW);
    expect(r.features.retestSuccess).toBe(1);
    expect(r.positiveSignals.some((p) => p.type === 'RETEST_SUCCESS')).toBe(true);
    expect(r.dimensions.improvement!).toBeLessThan(50);
  });

  it('a retest failure pushes the improvement dimension up', () => {
    const signals = withTraining(signalsOf(...failing(), exposure({ ago: 60, clicked: true })), training({ createdAgo: 95, completedAgo: 90 }));
    const r = evaluateAt(signals, NOW);
    expect(r.features.retestFailure).toBe(1);
    expect(r.dimensions.improvement!).toBeGreaterThan(50);
  });

  it('measures a real risk reduction after intervention (before vs after)', () => {
    const signals = withTraining(signalsOf(...failing(), exposure({ ago: 60 }), exposure({ ago: 30 }), exposure({ ago: 10, reported: true })), training({ createdAgo: 95, completedAgo: 90 }));
    const before = evaluateAt(signals, daysAgo(92));
    const after = evaluateAt(signals, NOW);
    expect(before.score).not.toBeNull();
    expect(after.score!).toBeLessThan(before.score!);
  });

  it('does not derive a retest outside the retest window', () => {
    const signals = withTraining(signalsOf(exposure({ ago: 300, clicked: true }), exposure({ ago: 20 })), training({ createdAgo: 260, completedAgo: 250 }));
    expect(evaluateAt(signals, NOW).features.retestSuccess).toBe(0);
  });
});

describe('confidence', () => {
  it('grows with volume, diversity, span and freshness', () => {
    const one = evaluateAt(signalsOf(exposure({ ago: 5 })), NOW).confidence;
    const rich = evaluateAt(signalsOf(...[5, 35, 70, 110, 150, 190, 230, 270].map((ago) => exposure({ ago }))), NOW).confidence;
    expect(rich).toBeGreaterThan(one + 30);
    expect(rich).toBeGreaterThanOrEqual(HRM_V1.confidence.highFrom);
  });

  it('stale data lowers confidence', () => {
    const fresh = evaluateAt(signalsOf(...[5, 40, 80].map((ago) => exposure({ ago }))), NOW).confidence;
    const stale = evaluateAt(signalsOf(...[300, 320, 340].map((ago) => exposure({ ago }))), NOW).confidence;
    expect(stale).toBeLessThan(fresh);
  });

  it('same risk with different confidence is exposed as different data states', () => {
    const shaky = evaluateAt(signalsOf(exposure({ ago: 5 })), NOW);
    const solid = evaluateAt(signalsOf(...[5, 35, 70, 110, 150, 190, 230, 270].map((ago) => exposure({ ago }))), NOW);
    expect(shaky.dataState).toBe('LOW_CONFIDENCE');
    expect(['MEASURED', 'HIGH_CONFIDENCE']).toContain(solid.dataState);
    expect(shaky.dataQuality).toBe('LOW');
  });
});

describe('explainability', () => {
  it('factor impacts add up to the gap between the score and the neutral prior', () => {
    const signals = signalsOf(exposure({ ago: 10, clicked: true, landing: true }), exposure({ ago: 30, clicked: true, landing: true }), exposure({ ago: 50, landing: true, reported: true }), exposure({ ago: 70, landing: true }));
    const r = evaluateAt(signals, NOW);
    const sum = r.factors.reduce((acc, f) => acc + f.impact, 0);
    // Factors below 0.5 pt are dropped as noise, so allow a small tolerance.
    expect(Math.abs(priorOverall(r) + sum - r.score!)).toBeLessThan(2.5);
  });

  it('every factor carries direction, severity, evidence and period', () => {
    const r = evaluateAt(signalsOf(exposure({ ago: 10, clicked: true }), exposure({ ago: 30, clicked: true })), NOW);
    expect(r.factors.length).toBeGreaterThan(0);
    for (const f of r.factors) {
      expect(['RISK_INCREASING', 'RISK_REDUCING']).toContain(f.direction);
      expect(['LOW', 'MEDIUM', 'HIGH', 'CRITICAL']).toContain(f.severity);
      expect(f.periodDays).toBeGreaterThan(0);
      expect(f.evidenceCount).toBeGreaterThanOrEqual(0);
    }
    expect(r.factors[0].type).toBeDefined();
  });

  it('builds the explanation modal payload from the live config', () => {
    const model = explainModel();
    expect(model.version).toBe('HRM_V1');
    expect(model.behaviors).toHaveLength(4);
    expect(model.behaviors.reduce((a, d) => a + d.weightPercent, 0)).toBeGreaterThanOrEqual(99);
    expect(model.maturity.bands.map((b) => b.band)).toEqual(['SOLID', 'PRACTICE', 'REINFORCE']);
    expect(model.maturity.formula).toBe('maturité = 100 − indice de risque');
    expect(model.principles.map((p) => p.key)).toEqual(expect.arrayContaining(['recency', 'repetition', 'difficulty', 'confidence']));
  });
});

describe('trend & momentum', () => {
  it('detects an improving trend when behaviour gets better', () => {
    const signals = signalsOf(...[120, 100, 80].map((ago) => exposure({ ago, clicked: true })), exposure({ ago: 20 }), exposure({ ago: 5 }));
    const r = computeEmployeeRisk('emp-1', signals, NOW);
    expect(r.trend).toBe('IMPROVING');
    expect(r.trendChange!).toBeLessThanOrEqual(-HRM_V1.trend.stableBand);
  });

  it('detects a deteriorating trend', () => {
    const signals = signalsOf(...[120, 100, 80].map((ago) => exposure({ ago })), exposure({ ago: 20, clicked: true }), exposure({ ago: 5, clicked: true }));
    const r = computeEmployeeRisk('emp-1', signals, NOW);
    expect(r.trend).toBe('DETERIORATING');
  });

  it('refuses to call a trend without enough data', () => {
    const noHistory = computeEmployeeRisk('emp-1', signalsOf(exposure({ ago: 3, clicked: true })), NOW);
    expect(noHistory.trend).toBe('INSUFFICIENT_DATA');
    expect(noHistory.trendWindowDays).toBeNull();
    const empty = computeEmployeeRisk('emp-1', [], NOW);
    expect(empty.trend).toBe('INSUFFICIENT_DATA');
    expect(empty.trendWindowDays).toBeNull();
  });

  it('records the full 30-day window when that comparison succeeds, unchanged from before', () => {
    const signals = signalsOf(...[120, 100, 80].map((ago) => exposure({ ago })), exposure({ ago: 20, clicked: true }), exposure({ ago: 5, clicked: true }));
    const r = computeEmployeeRisk('emp-1', signals, NOW);
    expect(r.trend).toBe('DETERIORATING');
    expect(r.trendWindowDays).toBe(HRM_V1.trend.lookbackDays);
  });

  it('falls back to a shorter, still-honest window when the employee has not been around for 30 days yet', () => {
    // Every exposure is younger than 30/21/14 days — the fixed lookback alone would read
    // INSUFFICIENT_DATA for this person's entire first month, even though two distinct campaigns
    // 10-13 days ago already give a confident baseline to compare "now" against.
    const signals = signalsOf(exposure({ ago: 13, campaign: 'c1' }), exposure({ ago: 10, campaign: 'c2' }), exposure({ ago: 3, campaign: 'c3', clicked: true }));
    const r = computeEmployeeRisk('emp-1', signals, NOW);
    expect(r.trend).not.toBe('INSUFFICIENT_DATA');
    expect(r.trendWindowDays).toBe(7);
    expect(r.previousScore).not.toBeNull();
  });

  it('classifies momentum', () => {
    expect(computeMomentum([60, 52, 45, 38], HRM_V1)).toBe('IMPROVING_CONSISTENTLY');
    expect(computeMomentum([30, 38, 47, 58], HRM_V1)).toBe('DETERIORATING_RAPIDLY');
    expect(computeMomentum([50, 51, 50, 51], HRM_V1)).toBe('STABLE');
    expect(computeMomentum([40, 62, 38, 60], HRM_V1)).toBe('VOLATILE');
    expect(computeMomentum([null, 40, null, 42], HRM_V1)).toBe('UNKNOWN');
  });
});

describe('intervention priority', () => {
  const core = (score: number, confidence: number, features: Partial<CoreRiskResult['features']> = {}): CoreRiskResult => ({
    ...evaluateAt([], NOW),
    score,
    confidence,
    features: { ...evaluateAt([], NOW).features, ...features },
  });

  it('a confident 68 outranks a shaky 80', () => {
    expect(computePriority(core(68, 95), HRM_V1)).toBeGreaterThan(computePriority(core(80, 20), HRM_V1));
  });

  it('a recent successful intervention lowers priority', () => {
    const plain = computePriority(core(60, 80, { daysSinceLastFailure: 20 }), HRM_V1);
    const treated = computePriority(core(60, 80, { daysSinceLastFailure: 20, daysSinceLastTrainingCompleted: 5, daysSinceLastRetestSuccess: 10 }), HRM_V1);
    expect(treated).toBeLessThan(plain);
  });

  it('is 0 without data', () => {
    expect(computePriority(evaluateAt([], NOW), HRM_V1)).toBe(0);
  });
});

function employee(idx: number, exposures: RawSimulationEvent[][], extra: BehavioralSignal[] = []): EmployeeRiskResult {
  const empId = `emp-${idx}`;
  const rows = exposures.flat().map((row) => ({ ...row, employeeId: empId }));
  return computeEmployeeRisk(empId, [...normalizeSimulationEvents(rows, HRM_V1).signals, ...extra], NOW);
}

describe('aggregation', () => {
  const rich = (idx: number, clicked: boolean) => employee(idx, [5, 35, 70, 110, 150, 190].map((ago) => exposure({ ago, clicked })));

  it('counts unmeasured people separately and never scores them as 0', () => {
    const results = [rich(1, false), rich(2, true), rich(3, false), rich(4, true), rich(5, false), employee(6, [])];
    const agg = aggregateRisk(results, 'ORGANIZATION');
    expect(agg.totalEmployees).toBe(6);
    expect(agg.measuredEmployees).toBe(5);
    expect(agg.distribution.unmeasured).toBe(1);
    expect(agg.coverage).toBeCloseTo(5 / 6);
  });

  it('is not a raw average: a confident reading outweighs a shaky one', () => {
    const solid = rich(1, false);
    const shaky = employee(2, [exposure({ ago: 3, clicked: true, submitted: true, landing: true })]);
    const agg = aggregateRisk([solid, shaky], 'ORGANIZATION', modelWithMinGroupSize(HRM_V1, 1));
    const plainMean = (solid.score! + shaky.score!) / 2;
    expect(shaky.confidence).toBeLessThan(solid.confidence);
    expect(Math.abs(agg.score! - solid.score!)).toBeLessThan(Math.abs(plainMean - solid.score!) + 10);
  });

  it('coverage scales organisation confidence down', () => {
    const measured = [1, 2, 3, 4, 5].map((i) => rich(i, false));
    const full = aggregateRisk(measured, 'ORGANIZATION');
    const partial = aggregateRisk([...measured, ...[6, 7, 8, 9, 10].map((i) => employee(i, []))], 'ORGANIZATION');
    expect(partial.confidence).toBeLessThan(full.confidence);
  });

  it('a minority of high-risk people stays visible through the tail term', () => {
    const safe = [1, 2, 3, 4, 5, 6, 7, 8].map((i) => rich(i, false));
    const risky = [9, 10].map((i) => employee(i, [5, 35, 70, 110, 150, 190].map((ago) => exposure({ ago, clicked: true, submitted: true, landing: true }))));
    expect(aggregateRisk([...safe, ...risky], 'ORGANIZATION').score!).toBeGreaterThan(aggregateRisk(safe, 'ORGANIZATION').score!);
  });

  it('follows the organisation threshold (Paramètres → Human Risk) and nothing else', () => {
    const four = [1, 2, 3, 4].map((i) => rich(i, i % 2 === 0));
    expect(aggregateRisk(four, 'GROUP').suppressed).toBe(true);
    const lowered = modelWithMinGroupSize(HRM_V1, 3);
    expect(aggregateRisk(four, 'GROUP', lowered).suppressed).toBe(false);
    expect(aggregateRisk(four, 'GROUP', lowered).score).not.toBeNull();
    expect(aggregateRisk(four, 'GROUP', modelWithMinGroupSize(HRM_V1, 10)).suppressed).toBe(true);
    // Only the display threshold changes: the model keeps its version, weights and every other parameter.
    expect({ ...lowered, aggregation: { ...lowered.aggregation, minGroupSizeForDisplay: 5 } }).toEqual(HRM_V1);
    expect(modelWithMinGroupSize(HRM_V1, 5)).toBe(HRM_V1);
  });

  it('suppresses groups with fewer than 5 measured people (privacy)', () => {
    const small = aggregateRisk([rich(1, true), rich(2, false)], 'GROUP');
    expect(small.suppressed).toBe(true);
    expect(small.score).toBeNull();
    expect(small.topRiskDrivers).toEqual([]);
    expect(small.distribution.VERY_HIGH + small.distribution.HIGH + small.distribution.MODERATE + small.distribution.LOW + small.distribution.VERY_LOW).toBe(0);
    expect(small.totalEmployees).toBe(2);
  });

  it('suppresses the organisation exactly like a group: one or two measured people never make an « organisation score »', () => {
    for (const people of [[rich(1, true)], [rich(1, true), rich(2, false)], [rich(1, true), rich(2, false), rich(3, false), rich(4, true)]]) {
      const agg = aggregateRisk(people, 'ORGANIZATION');
      expect(agg.suppressed).toBe(true);
      expect(agg.score).toBeNull();
      expect(agg.riskLevel).toBeNull();
      expect(agg.dimensions).toEqual({ phishing: null, credential: null, reporting: null, trainingEngagement: null, improvement: null });
    }
    expect(aggregateRisk([1, 2, 3, 4, 5].map((i) => rich(i, i % 2 === 0)), 'ORGANIZATION').suppressed).toBe(false);
  });

  it('caps the confidence of a small organisation when the threshold was lowered by its administrator', () => {
    const agg = aggregateRisk([rich(1, true), rich(2, false), rich(3, false)], 'ORGANIZATION', modelWithMinGroupSize(HRM_V1, 3));
    expect(agg.suppressed).toBe(false);
    expect(agg.score).not.toBeNull();
    expect(agg.confidence).toBeLessThan(HRM_V1.confidence.lowBelow);
    expect(agg.dataState).toBe('LOW_CONFIDENCE');
  });

  it('empty organisation → NO_DATA', () => {
    const agg = aggregateRisk([], 'ORGANIZATION');
    expect(agg.dataState).toBe('NO_DATA');
    expect(agg.score).toBeNull();
  });

  it('exposes distribution percentages over measured people and aggregate top drivers', () => {
    const agg = aggregateRisk([1, 2, 3, 4, 5, 6].map((i) => rich(i, i % 2 === 0)), 'ORGANIZATION');
    const total = Object.values(agg.distributionPercent).reduce((a, b) => a + b, 0);
    expect(total).toBeGreaterThanOrEqual(98);
    expect(total).toBeLessThanOrEqual(102);
    expect(agg.topRiskDrivers.length).toBeGreaterThan(0);
    expect(agg.rates.clickRate90).not.toBeNull();
  });
});

describe('recommendations', () => {
  it('no data → schedule a first measurement', () => {
    const recs = generateRecommendations(contextFromEmployee(computeEmployeeRisk('emp-1', [], NOW)));
    expect(recs[0].ruleCode).toBe('NO_RECENT_DATA');
    expect(recs[0].action.type).toBe('SCHEDULE_ASSESSMENT');
  });

  it('credential weakness → credential training, with a chiffred reason', () => {
    const r = employee(1, [5, 35, 70, 110, 150, 190].map((ago) => exposure({ ago, clicked: true, submitted: true, landing: true })));
    const rec = generateRecommendations(contextFromEmployee(r)).find((x) => x.ruleCode === 'HIGH_CREDENTIAL_RISK')!;
    expect(rec).toBeDefined();
    expect(rec.reason).toMatch(/\d+\/100/);
    expect(rec.action.type).toBe('CREATE_TRAINING');
    expect(rec.expectedOutcome.length).toBeGreaterThan(0);
  });

  it('repeated phishing failure is recommended for repeat clickers', () => {
    const r = employee(1, [3, 15, 40].map((ago) => exposure({ ago, clicked: true })));
    expect(generateRecommendations(contextFromEmployee(r)).map((x) => x.ruleCode)).toContain('REPEATED_PHISHING_FAILURE');
  });

  it('successful retest → maintain cadence', () => {
    const extra = normalizeTrainingAssignments([training({ createdAgo: 95, completedAgo: 90 })], HRM_V1).signals.map((s) => ({ ...s, employeeId: 'emp-1' }));
    const r = employee(1, [[...exposure({ ago: 120, clicked: true }), ...exposure({ ago: 60 })]], extra);
    expect(generateRecommendations(contextFromEmployee(r)).map((x) => x.ruleCode)).toContain('SUCCESSFUL_RETEST');
  });

  it('org-level low coverage → expand measurement', () => {
    const measured = [1, 2, 3, 4, 5].map((i) => employee(i, [5, 35, 70].map((ago) => exposure({ ago }))));
    const unmeasured = [6, 7, 8, 9, 10, 11, 12].map((i) => employee(i, []));
    const members = [...measured, ...unmeasured];
    const agg = aggregateRisk(members, 'ORGANIZATION');
    const recs = generateRecommendations(contextFromAggregate('ORGANIZATION', agg, members, { trend: 'STABLE', change: 0 }));
    expect(recs.map((x) => x.ruleCode)).toContain('EXPAND_MEASUREMENT');
  });

  it('is sorted by priority and always explainable', () => {
    const r = employee(1, [3, 15, 40].map((ago) => exposure({ ago, clicked: true, submitted: true, landing: true })));
    const recs = generateRecommendations(contextFromEmployee(r));
    for (let i = 1; i < recs.length; i += 1) expect(recs[i - 1].priority).toBeGreaterThanOrEqual(recs[i].priority);
    for (const rec of recs) {
      expect(rec.title && rec.description && rec.reason && rec.expectedOutcome).toBeTruthy();
      expect(rec.action.href.startsWith('/')).toBe(true);
    }
  });
});

describe('executive summary', () => {
  it('quotes the same window as the headline, never a fixed 30 days', () => {
    const members = [1, 2, 3, 4, 5, 6].map((i) => employee(i, [5, 35, 70].map((ago) => exposure({ ago, clicked: i % 2 === 0 }))));
    const agg = aggregateRisk(members, 'ORGANIZATION');
    expect(buildExecutiveSummary({ current: agg, change: { points: -3, days: 180 } })).toContain('recul de 3 points sur 180 jours');
    expect(buildExecutiveSummary({ current: agg, change: { points: 0, days: 365 } })).toContain('stable sur 1 an');
    expect(buildExecutiveSummary({ current: agg, change: null })).not.toMatch(/jours\.|stable sur|progression|recul/);
  });

  it('states there is not enough data instead of inventing numbers', () => {
    expect(buildExecutiveSummary({ current: aggregateRisk([], 'ORGANIZATION'), change: null })).toMatch(/Pas encore assez de données/);
  });

  it('is built from the real score, change and drivers', () => {
    const members = [1, 2, 3, 4, 5, 6].map((i) => employee(i, [5, 35, 70, 110, 150, 190].map((ago) => exposure({ ago, clicked: i % 2 === 0 }))));
    const agg = aggregateRisk(members, 'ORGANIZATION');
    const text = buildExecutiveSummary({ current: agg, change: { points: 8, days: 90 } });
    expect(text).toContain(`${100 - agg.score!}/100`);
    expect(text).toContain('progression de 8 points sur 90 jours');
    expect(text).toMatch(/maturité cyber humaine est « (Solide|À pratiquer|À renforcer) »/);
  });
});
