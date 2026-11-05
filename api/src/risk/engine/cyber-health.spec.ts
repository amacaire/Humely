import { HRM_V1, buildCyberHealth, computeEmployeeRisk, normalizeSimulationEvents, normalizeTrainingAssignments, type EmployeeRiskResult, type RawSimulationEvent } from './index';

const DAY = 86_400_000;
const NOW = new Date('2026-09-19T10:00:00Z');
const daysAgo = (n: number) => new Date(NOW.getTime() - n * DAY);
let seq = 0;
const id = (p: string) => `${p}-${++seq}`;
const exposure = (o: { ago: number; clicked?: boolean; submitted?: boolean; reported?: boolean }): RawSimulationEvent[] => {
  const base = { organizationId: 'org', employeeId: 'e1', recipientId: id('rcp'), campaignId: id('cmp'), scenarioDifficulty: 'MEDIUM', hasLandingPage: true };
  const at = (m: number) => new Date(daysAgo(o.ago).getTime() + m * 60_000);
  const rows: RawSimulationEvent[] = [{ ...base, eventId: id('e'), eventType: 'SENT', occurredAt: at(0) }];
  if (o.clicked || o.submitted) rows.push({ ...base, eventId: id('e'), eventType: 'CLICKED', occurredAt: at(10) });
  if (o.submitted) rows.push({ ...base, eventId: id('e'), eventType: 'FORM_SUBMITTED', occurredAt: at(12) });
  if (o.reported) rows.push({ ...base, eventId: id('e'), eventType: 'REPORTED', occurredAt: at(20) });
  return rows;
};
const result = (...g: RawSimulationEvent[][]): EmployeeRiskResult => computeEmployeeRisk('e1', normalizeSimulationEvents(g.flat(), HRM_V1).signals, NOW);

describe('Mon Cyber Health (employee view)', () => {
  it('says "nothing yet" — never a score, never a reassuring level — without data', () => {
    expect(buildCyberHealth(null).stage).toBe('NOT_ENOUGH_DATA');
    expect(buildCyberHealth(result()).stage).toBe('NOT_ENOUGH_DATA');
    expect(buildCyberHealth(null).nextSteps).toHaveLength(1);
  });

  it('shows first results, not a verdict, on a thin history', () => {
    expect(buildCyberHealth(result(exposure({ ago: 5, clicked: true }))).stage).toBe('EARLY');
  });

  it('reaches "solid" with a track record of reporting, and lists strengths from real counts only', () => {
    const r = result(...[3, 20, 40, 60, 80, 100, 120, 140, 160, 180].map((ago) => exposure({ ago, reported: true })));
    const h = buildCyberHealth(r);
    expect(h.stage).toBe('SOLID');
    expect(h.strengths.join(' ')).toMatch(/signalé 10 simulations/);
    expect(h.step).toBe(3);
  });

  it('turns a weakness into a habit to adopt, never into a fault', () => {
    const r = result(...[3, 15, 30, 45, 60, 80, 100].map((ago) => exposure({ ago, submitted: true })));
    const h = buildCyberHealth(r);
    expect(h.stage).toBe('CONSOLIDATE');
    expect(h.nextSteps.length).toBeGreaterThan(0);
    expect(JSON.stringify(h)).not.toMatch(/échec|erreur|avez cliqué|faute|risque|risk|score|credential|phishing_/i);
    expect(h.nextSteps.map((s) => s.code).sort()).toEqual(['CHECK_LINKS', 'CHECK_LOGIN', 'REPORT']);
  });

  it('never announces a worsening and never carries a score, a level, a dimension or a comparison', () => {
    const r = { ...result(...[3, 20, 40, 60, 80].map((ago) => exposure({ ago, clicked: true }))), trend: 'DETERIORATING' as const };
    const h = buildCyberHealth(r);
    expect(h.trajectory).toBeNull();
    const keys = Object.keys(h);
    expect(keys).not.toEqual(expect.arrayContaining(['score']));
    expect(JSON.stringify(h)).not.toMatch(/\d+\s*\/\s*100|percentile|classement|moyenne/i);
    expect(buildCyberHealth({ ...r, trend: 'IMPROVING' }).trajectory).toBe('IMPROVING');
    expect(buildCyberHealth({ ...r, trend: 'STABLE' }).trajectory).toBe('STEADY');
  });

  it('asks to finish pending trainings, with the count, without saying since when', () => {
    const raw = normalizeTrainingAssignments([{ id: 't1', organizationId: 'org', employeeId: 'e1', status: 'ASSIGNED', score: null, createdAt: daysAgo(20), completedAt: null }], HRM_V1).signals;
    const r = computeEmployeeRisk('e1', [...normalizeSimulationEvents(exposure({ ago: 30, clicked: true }), HRM_V1).signals, ...raw], NOW);
    const h = buildCyberHealth(r);
    expect(h.pendingTrainings).toBe(1);
    expect(h.nextSteps[0].code).toBe('TRAINING');
    expect(h.nextSteps[0].text).toContain('1 formation en attente');
  });

  it('is deterministic and caps the lists', () => {
    const r = result(...[3, 15, 30, 45, 60, 80, 100].map((ago) => exposure({ ago, submitted: true })));
    expect(buildCyberHealth(r)).toEqual(buildCyberHealth(r));
    expect(buildCyberHealth(r).nextSteps.length).toBeLessThanOrEqual(3);
    expect(buildCyberHealth(r).strengths.length).toBeLessThanOrEqual(4);
  });
});
