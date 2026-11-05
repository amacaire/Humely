import {
  ACTION_PROFILES, COMBINATION_CATALOG, HRM_V1, RISK_INSIGHTS_V1, actionPriority, aggregateRisk, explainInsights, impactFor, populationReason, attributeMovements, computeEmployeeRisk, detectCombinations, evaluateAt, normalizeSimulationEvents,
  normalizeTrainingAssignments, simulateOrganization, withMeasuredReduction, withPendingTrainingsCompleted,
  type BehavioralSignal, type EmployeeRiskResult, type RawSimulationEvent, type RawTrainingAssignment,
} from './index';

const DAY = 86_400_000;
const NOW = new Date('2026-09-19T10:00:00Z');
const daysAgo = (n: number) => new Date(NOW.getTime() - n * DAY);
let seq = 0;
const id = (p: string) => `${p}-${++seq}`;

function exposure(o: { ago: number; employee?: string; clicked?: boolean; submitted?: boolean; reported?: boolean }): RawSimulationEvent[] {
  const recipientId = id('rcp');
  const base = { organizationId: 'org', employeeId: o.employee ?? 'e1', recipientId, campaignId: id('cmp'), scenarioDifficulty: 'MEDIUM', hasLandingPage: true };
  const at = (m: number) => new Date(daysAgo(o.ago).getTime() + m * 60_000);
  const rows: RawSimulationEvent[] = [{ ...base, eventId: id('evt'), eventType: 'SENT', occurredAt: at(0) }];
  if (o.clicked || o.submitted) rows.push({ ...base, eventId: id('evt'), eventType: 'CLICKED', occurredAt: at(10) });
  if (o.submitted) rows.push({ ...base, eventId: id('evt'), eventType: 'FORM_SUBMITTED', occurredAt: at(12) });
  if (o.reported) rows.push({ ...base, eventId: id('evt'), eventType: 'REPORTED', occurredAt: at(20) });
  return rows;
}
const sig = (...g: RawSimulationEvent[][]): BehavioralSignal[] => normalizeSimulationEvents(g.flat(), HRM_V1).signals;
const trn = (o: { createdAgo: number; completedAgo?: number; employee?: string }): RawTrainingAssignment => ({
  id: id('trn'), organizationId: 'org', employeeId: o.employee ?? 'e1', status: o.completedAgo === undefined ? 'ASSIGNED' : 'COMPLETED', score: o.completedAgo === undefined ? null : 90,
  createdAt: daysAgo(o.createdAgo), completedAt: o.completedAgo === undefined ? null : daysAgo(o.completedAgo),
});
const withTrn = (s: BehavioralSignal[], ...t: RawTrainingAssignment[]) => [...s, ...normalizeTrainingAssignments(t, HRM_V1).signals];

describe('risk combinations', () => {
  it('flags repeated credential exposure only with a credential entry AND other interactions, on a trustworthy score', () => {
    const risky = evaluateAt(sig(exposure({ ago: 5, submitted: true }), exposure({ ago: 20, clicked: true }), exposure({ ago: 40, clicked: true }), exposure({ ago: 60, reported: true })), NOW);
    expect(detectCombinations(risky).map((c) => c.code)).toContain('REPEATED_CREDENTIAL_EXPOSURE');
    // a single credential entry with no other interaction is not a pattern
    const single = evaluateAt(sig(exposure({ ago: 5, submitted: true }), exposure({ ago: 30, reported: true }), exposure({ ago: 50, reported: true })), NOW);
    expect(detectCombinations(single).map((c) => c.code)).not.toContain('REPEATED_CREDENTIAL_EXPOSURE');
  });

  it('never fires without a score, and stays quiet under low confidence', () => {
    expect(detectCombinations(evaluateAt([], NOW))).toEqual([]);
    const one = evaluateAt(sig(exposure({ ago: 5, submitted: true })), NOW);
    expect(one.confidence).toBeLessThan(RISK_INSIGHTS_V1.combinations.repeatedCredential.minConfidence);
    expect(detectCombinations(one).map((c) => c.code)).not.toContain('REPEATED_CREDENTIAL_EXPOSURE');
  });

  it('flags interactions without reporting from the two dimensions of the model, not from raw counts alone', () => {
    const clicks = sig(...[3, 10, 20, 30, 45, 60].map((ago) => exposure({ ago, clicked: true })));
    const noReports = evaluateAt(clicks, NOW);
    expect(detectCombinations(noReports).map((c) => c.code)).toContain('INTERACTION_WITHOUT_REPORTING');
    const reports = evaluateAt(sig(...[3, 10, 20, 30, 45, 60].map((ago) => exposure({ ago, clicked: true, reported: true }))), NOW);
    expect(detectCombinations(reports).map((c) => c.code)).not.toContain('INTERACTION_WITHOUT_REPORTING');
  });

  it('flags the absence of remediation, and only until a training is completed AFTER the failure', () => {
    const failure = sig(exposure({ ago: 20, clicked: true }));
    expect(detectCombinations(evaluateAt(failure, NOW)).map((c) => c.code)).toContain('NO_REMEDIATION_AFTER_FAILURE');
    const assignedOnly = evaluateAt(withTrn(failure, trn({ createdAgo: 15 })), NOW);
    const combo = detectCombinations(assignedOnly).find((c) => c.code === 'NO_REMEDIATION_AFTER_FAILURE')!;
    expect(combo.why).toContain('1 formation(s) assignée(s) non terminée(s)');
    const done = evaluateAt(withTrn(failure, trn({ createdAgo: 15, completedAgo: 10 })), NOW);
    expect(detectCombinations(done).map((c) => c.code)).not.toContain('NO_REMEDIATION_AFTER_FAILURE');
    // a training finished BEFORE the failure does not count as remediation
    const before = evaluateAt(withTrn(failure, trn({ createdAgo: 60, completedAgo: 50 })), NOW);
    expect(detectCombinations(before).map((c) => c.code)).toContain('NO_REMEDIATION_AFTER_FAILURE');
    // an old failure is out of the window
    expect(detectCombinations(evaluateAt(sig(exposure({ ago: 200, clicked: true })), NOW)).map((c) => c.code)).not.toContain('NO_REMEDIATION_AFTER_FAILURE');
  });

  it('documents every combination: justification, data, limit and action', () => {
    for (const entry of Object.values(COMBINATION_CATALOG)) {
      expect(entry.justification.length).toBeGreaterThan(60);
      expect(entry.data && entry.limit && entry.action).toBeTruthy();
    }
    expect(Object.keys(COMBINATION_CATALOG)).toHaveLength(3);
  });

  it('is deterministic and does not depend on input order', () => {
    const raw = [exposure({ ago: 5, submitted: true }), exposure({ ago: 20, clicked: true }), exposure({ ago: 40, clicked: true })];
    expect(detectCombinations(evaluateAt(sig(...raw), NOW))).toEqual(detectCombinations(evaluateAt(sig(...[...raw].reverse()), NOW)));
  });
});

describe('action priority', () => {
  const base = { severity: 'HIGH' as const, impact: 0.8, confidence: 80, affected: 12, population: 100 };

  it('is bounded in 0..100 and maps to the configured bands', () => {
    expect(actionPriority({ severity: 'CRITICAL', impact: 1, confidence: 100, affected: 100, population: 100 }).score).toBe(100);
    expect(actionPriority({ severity: 'CRITICAL', impact: 1, confidence: 100, affected: 100, population: 100 }).band).toBe('CRITICAL');
    expect(actionPriority({ severity: 'LOW', impact: 0, confidence: 0, affected: 0, population: 100 }).band).toBe('LOW');
    for (const p of [actionPriority(base), actionPriority({ ...base, impact: 5, confidence: 500 }), actionPriority({ ...base, impact: -3, confidence: -20 })]) {
      expect(p.score).toBeGreaterThanOrEqual(0);
      expect(p.score).toBeLessThanOrEqual(100);
    }
  });

  it('is monotonic in each factor', () => {
    const p = (over: Partial<typeof base>) => actionPriority({ ...base, ...over }).score;
    expect(p({ severity: 'CRITICAL' })).toBeGreaterThan(p({}));
    expect(p({ impact: 1 })).toBeGreaterThan(p({ impact: 0.2 }));
    expect(p({ confidence: 100 })).toBeGreaterThan(p({ confidence: 30 }));
    expect(p({ affected: 60 })).toBeGreaterThan(p({ affected: 3 }));
  });

  it('never cancels an important issue because one factor is low (floors), nor ignores a small population', () => {
    expect(actionPriority({ severity: 'CRITICAL', impact: 0, confidence: 0, affected: 1, population: 1000 }).score).toBeGreaterThan(0);
    expect(actionPriority({ severity: 'HIGH', impact: 0.9, confidence: 90, affected: 1, population: 1000 }).score).toBeGreaterThan(actionPriority({ severity: 'LOW', impact: 0.9, confidence: 90, affected: 1, population: 1000 }).score);
  });

  it('handles an empty population and affected larger than the population', () => {
    expect(actionPriority({ ...base, population: 0, affected: 0 }).factors.reach).toBe(0);
    expect(actionPriority({ ...base, affected: 500, population: 100 }).factors.reach).toBe(1);
  });

  it('gives identical inputs identical outputs (ties are the caller\'s to break)', () => {
    expect(actionPriority(base)).toEqual(actionPriority({ ...base }));
  });
});

describe('what-if', () => {
  it('completes only the open assignments, marks them hypothetical, and leaves real completions alone', () => {
    const raw = withTrn(sig(exposure({ ago: 30, clicked: true })), trn({ createdAgo: 20 }), trn({ createdAgo: 40, completedAgo: 30 }));
    const changed = withPendingTrainingsCompleted(raw, NOW);
    const added = changed.filter((s) => !raw.includes(s));
    expect(added).toHaveLength(1);
    expect(added[0].metadata).toEqual({ hypothetical: true });
    expect(added[0].source).toBe('SIMULATION_SCENARIO');
    expect(withPendingTrainingsCompleted(changed, NOW)).toHaveLength(changed.length); // idempotent
    expect(raw.filter((s) => s.metadata?.hypothetical)).toHaveLength(0); // the input is never mutated
  });

  it('lowers the model result only through what the model really computes (engagement + completion credit), never below 0 or above the real score', () => {
    const raw = withTrn(sig(exposure({ ago: 40, clicked: true }), exposure({ ago: 10, clicked: true })), trn({ createdAgo: 30 }), trn({ createdAgo: 25 }));
    const before = evaluateAt(raw, NOW);
    const after = evaluateAt(withPendingTrainingsCompleted(raw, NOW), NOW);
    expect(after.score!).toBeLessThanOrEqual(before.score!);
    expect(after.score!).toBeGreaterThanOrEqual(0);
    // behaviour is not promised: the dimensions that measure behaviour do not move
    expect(after.dimensions.phishing).toBe(before.dimensions.phishing);
    expect(after.dimensions.reporting).toBe(before.dimensions.reporting);
  });

  const person = (employee: string, score: number): EmployeeRiskResult => ({ ...computeEmployeeRisk(employee, sig(exposure({ ago: 10, employee, clicked: true }), exposure({ ago: 30, employee, clicked: true })), NOW), score, riskLevel: null });

  it('recomputes the organisation score through the real aggregator', () => {
    const people = Array.from({ length: 8 }, (_, i) => ({ ...computeEmployeeRisk(`e${i}`, sig(exposure({ ago: 10, employee: `e${i}`, clicked: true }), exposure({ ago: 30, employee: `e${i}`, clicked: true }), exposure({ ago: 50, employee: `e${i}`, clicked: true })), NOW) }));
    const replacements = new Map(people.slice(0, 4).map((p) => [p.employeeId, withMeasuredReduction(p, 15)]));
    const outcome = simulateOrganization(people, replacements);
    expect(outcome.before).toBe(aggregateRisk(people, 'ORGANIZATION').score);
    expect(outcome.change).toBe(outcome.after! - outcome.before!);
    expect(outcome.after!).toBeLessThan(outcome.before!);
    expect(simulateOrganization(people, new Map()).change).toBe(0); // nothing changed = no change
  });

  it('applies an observed reduction without going below 0 and ignores unmeasured people', () => {
    const p = person('x', 10);
    expect(withMeasuredReduction(p, 50).score).toBe(0);
    expect(withMeasuredReduction(p, 0)).toBe(p);
    const unmeasured = { ...p, score: null };
    expect(withMeasuredReduction(unmeasured, 20)).toBe(unmeasured);
  });

  it('returns null (never 0) when the organisation cannot be measured', () => {
    expect(simulateOrganization([], new Map())).toMatchObject({ before: null, after: null, change: null });
  });
});

describe('attribution of score movements', () => {
  const ev = (date: string, label: string, positive = false) => ({ at: new Date(`${date}T12:00:00Z`), kind: 'X', label, positive });

  it('attaches the events of the interval to a significant movement, aligned with its direction first', () => {
    const series = [{ date: '2026-09-01', score: 60 }, { date: '2026-09-08', score: 48 }, { date: '2026-09-15', score: 47 }];
    const out = attributeMovements(series, [ev('2026-09-03', 'Formation terminée', true), ev('2026-09-05', 'Simulation reçue'), ev('2026-09-12', 'Autre')]);
    expect(out).toHaveLength(1);
    expect(out[0]).toMatchObject({ from: '2026-09-01', to: '2026-09-08', delta: -12, cause: 'EVENTS' });
    expect(out[0].events[0].label).toBe('Formation terminée');
    expect(out[0].events.map((e) => e.label)).not.toContain('Autre');
  });

  it('says so when nothing happened: the movement comes from time (decay), not from an invented cause', () => {
    const out = attributeMovements([{ date: '2026-09-01', score: 50 }, { date: '2026-09-08', score: 44 }], []);
    expect(out[0]).toMatchObject({ cause: 'TIME_DECAY', events: [] });
  });

  it('ignores small movements and unmeasured days, keeps the biggest first, and caps the list', () => {
    const series = [{ date: '2026-09-01', score: 50 }, { date: '2026-09-02', score: 51 }, { date: '2026-09-03', score: null }, { date: '2026-09-04', score: 65 }];
    const out = attributeMovements(series, []);
    expect(out).toHaveLength(1); // 51 → 65 (across the null day); 50 → 51 is noise
    expect(out[0].delta).toBe(14);
    const many = Array.from({ length: 30 }, (_, i) => ({ date: `2026-08-${String(i + 1).padStart(2, '0')}`, score: i % 2 ? 40 : 60 }));
    expect(attributeMovements(many, []).length).toBeLessThanOrEqual(RISK_INSIGHTS_V1.attribution.maxItems);
  });

  it('is empty for fewer than two measured points', () => {
    expect(attributeMovements([], [])).toEqual([]);
    expect(attributeMovements([{ date: '2026-09-01', score: 40 }], [])).toEqual([]);
  });
});

describe('action profiles and wording', () => {
  const RULE_CODES = ['NO_RECENT_DATA', 'EXPAND_MEASUREMENT', 'HIGH_CREDENTIAL_RISK', 'LOW_REPORTING_RATE', 'REPEATED_PHISHING_FAILURE', 'TRAINING_NOT_COMPLETED', 'GOOD_PROGRESS', 'SUCCESSFUL_RETEST'];

  it('has a profile for every rule of the recommendation engine and every combination', () => {
    for (const code of [...RULE_CODES, ...Object.keys(COMBINATION_CATALOG)]) expect(ACTION_PROFILES[code]).toBeDefined();
  });
  it('reads the impact from the dimension concerned, bounded, with a neutral value when the dimension is not measured', () => {
    expect(impactFor('HIGH_CREDENTIAL_RISK', { phishing: null, credential: 80, reporting: null, attachment: null, socialEngineering: null, trainingEngagement: null, improvement: null })).toBe(0.8);
    expect(impactFor('HIGH_CREDENTIAL_RISK', { phishing: null, credential: null, reporting: null, attachment: null, socialEngineering: null, trainingEngagement: null, improvement: null })).toBe(0.5);
    expect(impactFor('GOOD_PROGRESS', { phishing: 99, credential: null, reporting: null, attachment: null, socialEngineering: null, trainingEngagement: null, improvement: null })).toBe(0.1);
    expect(impactFor('UNKNOWN_CODE', { phishing: null, credential: null, reporting: null, attachment: null, socialEngineering: null, trainingEngagement: null, improvement: null })).toBe(0.5);
  });
  it('words a finding with the real counts and the configured thresholds', () => {
    expect(populationReason('REPEATED_PHISHING_FAILURE', 1, 40)).toContain('1 personne a interagi');
    expect(populationReason('REPEATED_PHISHING_FAILURE', 3, 40)).toContain('3 personnes ont interagi');
    expect(populationReason('NO_RECENT_DATA', 1, 40)).toContain('1 personne sur 40 n’a reçu');
    expect(populationReason('HIGH_CREDENTIAL_RISK', 12, 40)).toContain(`${HRM_V1.recommendation.highDimension}/100`);
    expect(populationReason('NO_RECENT_DATA', 5, 40)).toContain('5 personnes sur 40');
  });
  it('explains the insights from the live configuration', () => {
    const e = explainInsights();
    expect(e.combinations).toHaveLength(3);
    expect(e.priority.bands.map((b) => b.band)).toEqual(['CRITICAL', 'HIGH', 'MEDIUM', 'LOW']);
    expect(e.simulator.minMeasuredInterventions).toBe(RISK_INSIGHTS_V1.simulator.minMeasuredInterventions);
  });
});
