import { describe, expect, it } from 'vitest';
import type { Metrics } from './sentinel';
import { controlTally, environmentChanges, headline, limitGroups, limitReason, niceMax, series, severityParts, topicView, type ControlRow, type HistoryPoint } from './sentinel-overview';

const open = (o: Partial<Record<'CRITICAL' | 'HIGH' | 'MEDIUM' | 'LOW' | 'INFO', number>> = {}) => ({ CRITICAL: 0, HIGH: 0, MEDIUM: 0, LOW: 0, INFO: 0, ...o });

describe('headline: the counts behind the posture, never a grade', () => {
  it('names critical and high findings', () => {
    expect(headline({ posture: 'ACTION_REQUIRED', findings: { open: open({ CRITICAL: 1, HIGH: 8 }), notVerifiable: 0 } })).toBe('1 constat critique et 8 élevés à traiter');
    expect(headline({ posture: 'ACTION_REQUIRED', findings: { open: open({ CRITICAL: 2 }), notVerifiable: 0 } })).toBe('2 constats critiques à traiter');
    expect(headline({ posture: 'ATTENTION_NEEDED', findings: { open: open({ HIGH: 1 }), notVerifiable: 0 } })).toBe('1 constat de sévérité élevée à traiter');
  });
  it('an incomplete analysis is never called clean', () => {
    expect(headline({ posture: 'INCOMPLETE', findings: { open: open({ MEDIUM: 3 }), notVerifiable: 0 } })).toBe('Aucun constat critique ou élevé, sur une analyse incomplète');
    expect(headline({ posture: 'NO_MAJOR_RISK_DETECTED', findings: { open: open(), notVerifiable: 0 } })).toBe('Aucun constat critique ou élevé');
  });
});

describe('severity bar and control tally', () => {
  it('keeps every severity, with its share of the total', () => {
    const { total, parts } = severityParts(open({ CRITICAL: 1, MEDIUM: 3 }));
    expect(total).toBe(4);
    expect(parts.map((p) => [p.severity, p.count, p.share])).toEqual([['CRITICAL', 1, 0.25], ['HIGH', 0, 0], ['MEDIUM', 3, 0.75], ['LOW', 0, 0], ['INFO', 0, 0]]);
    expect(severityParts(open()).parts.every((p) => p.share === 0)).toBe(true);
  });
  it('counts what concluded and what did not', () => {
    expect(controlTally({ total: 43, risk: 19, pass: 18, notVerifiable: 1, insufficientData: 5, notRun: 0, stale: 0, collectionError: 0 })).toEqual({ total: 43, risk: 19, pass: 18, inconclusive: 6, concluded: 37 });
  });
});

const control = (over: Partial<ControlRow>): ControlRow => ({ ruleId: 'R', name: 'Règle', status: 'PASS', category: 'HYGIENE', scopeKey: 'c1', scopeLabel: 'corp.example', affected: 0, undetermined: 0, detail: null, ...over });
describe('topicView', () => {
  it('adds up a rule run on two directories, and orders by subjects concerned', () => {
    const view = topicView([
      control({ ruleId: 'INACTIVE', name: 'Inactifs', status: 'RISK', affected: 9 }),
      control({ ruleId: 'INACTIVE', name: 'Inactifs', status: 'RISK', affected: 2, scopeKey: 'c2', scopeLabel: 'Contoso' }),
      control({ ruleId: 'SPN', name: 'Comptes de service', status: 'RISK', affected: 3 }),
      control({ ruleId: 'DES', name: 'DES', status: 'INSUFFICIENT_DATA' }),
      control({ ruleId: 'OK', name: 'Délégation', status: 'PASS' }),
      control({ ruleId: 'MFA', category: 'MFA', status: 'RISK', affected: 5 }),
    ], 'HYGIENE');
    expect(view.risks).toEqual([{ ruleId: 'INACTIVE', name: 'Inactifs', affected: 11, scopes: ['corp.example', 'Contoso'] }, { ruleId: 'SPN', name: 'Comptes de service', affected: 3, scopes: ['corp.example'] }]);
    expect(view.pass).toEqual([{ name: 'Délégation', scope: 'corp.example' }]);
    expect(view.inconclusive).toBe(1);
    expect(view.total).toBe(5);
  });
});

describe('limits are grouped by what would unblock them', () => {
  it('maps a status and its detail to a reason', () => {
    expect(limitReason('NOT_VERIFIABLE', 'DENIED')).toBe('PERMISSION');
    expect(limitReason('NOT_VERIFIABLE', 'LICENSE_REQUIRED')).toBe('LICENSE');
    expect(limitReason('NOT_VERIFIABLE', 'NO_SOURCE_OF_PROOF')).toBe('NO_PROOF');
    expect(limitReason('COLLECTION_ERROR', 'TIMEOUT')).toBe('ERROR');
    expect(limitReason('INSUFFICIENT_DATA', null)).toBe('PARTIAL');
  });
  it('orders the actionable first and names the scope', () => {
    const groups = limitGroups([
      { ruleId: 'A', name: 'MFA AD', status: 'NOT_VERIFIABLE', detail: 'NO_SOURCE_OF_PROOF', scopeKey: 'ad' },
      { ruleId: 'B', name: 'Politiques', status: 'NOT_VERIFIABLE', detail: 'DENIED', scopeKey: 'ms' },
      { ruleId: 'C', name: 'Hybride', status: 'COLLECTION_ERROR', detail: 'TIMEOUT', scopeKey: 'HYBRID' },
      { ruleId: 'D', name: 'Old', status: 'STALE', detail: 'users', scopeKey: 'gone' },
    ], new Map([['ad', 'corp.example'], ['ms', 'Contoso']]), new Map([['A:ad', 59]]));
    expect(groups.map((g) => g.reason)).toEqual(['ERROR', 'STALE', 'PERMISSION', 'NO_PROOF']);
    expect(groups[0].items[0]).toMatchObject({ scope: 'Cloud et local', detail: 'Microsoft 365 n’a pas répondu à temps.' });
    expect(groups[1].items[0]).toMatchObject({ scope: 'Environnement retiré', detail: 'Donnée : Comptes' });
    expect(groups[3].items[0].undetermined).toBe(59);
    expect(groups[2].fix).toBe('connections');
  });
});

const m = (findings: number, rate: number | null, env = { entra: 1, ad: 1 }) => ({ findings: { open: open({ HIGH: findings }) }, mfa: { rate }, coverage: { environments: env } }) as unknown as Metrics;
const day = (d: number) => new Date(Date.UTC(2026, 9, d)).toISOString().slice(0, 10);
describe('series: time, not index', () => {
  const history: HistoryPoint[] = [{ day: day(1), metrics: m(9, 50) }, { day: day(2), metrics: m(8, null) }, { day: day(3), metrics: m(8, 60) }, { day: day(10), metrics: m(5, 70, { entra: 1, ad: 2 }) }, { day: day(11), metrics: m(4, 70, { entra: 1, ad: 2 }) }];
  it('cuts the line where days are missing', () => {
    const s = series(history, (x) => x.findings.open.HIGH);
    expect(s.segments.map((seg) => seg.length)).toEqual([3, 2]);
    expect(s.gaps).toHaveLength(1);
    expect([s.first?.value, s.last?.value, s.max]).toEqual([9, 4, 9]);
  });
  it('cuts it where a value could not be computed, without inventing a zero', () => {
    const s = series(history, (x) => x.mfa.rate);
    expect(s.points.map((p) => p.value)).toEqual([50, 60, 70, 70]);
    expect(s.segments.map((seg) => seg.length)).toEqual([1, 1, 2]);
  });
  it('marks a change of perimeter', () => {
    expect(environmentChanges(history)).toEqual([{ t: Date.parse(`${day(10)}T12:00:00`), label: '1 annuaire connecté' }]);
  });
  it('rounds the axis to a number someone would write', () => {
    expect([niceMax(0), niceMax(3), niceMax(19), niceMax(26), niceMax(61), niceMax(100)]).toEqual([1, 3, 20, 50, 100, 100]);
  });
});
