import { evaluate, fingerprintOf } from './evaluate';
import { ALL_ENTRA, cloudUser, coverage, daysAgo, entraConnection, input } from './fixtures';
import { reconcile, type ExistingFinding } from './lifecycle';
import type { ControlResult, FindingDraft } from './types';

const RULE = 'ENTRA_MFA_NOT_REGISTERED';
const finding = (subject: string, state: ExistingFinding['state'] = 'OPEN', over: Partial<ExistingFinding> = {}): ExistingFinding => ({ id: `f-${subject}`, fingerprint: fingerprintOf(RULE, 'conn-entra', subject), ruleId: RULE, connectionId: 'conn-entra', identityId: subject, state, severity: 'MEDIUM', reopenCount: 0, ...over });
const control = (over: Partial<ControlResult> = {}): ControlResult => ({ ruleId: RULE, ruleVersion: 1, scopeKey: 'conn-entra', status: 'PASS', affected: 0, undetermined: 0, detail: null, conclusive: true, unverifiable: false, undeterminedSubjects: [], ...over });
const draft = (subject: string, severity: FindingDraft['severity'] = 'MEDIUM'): FindingDraft => ({ subjectId: subject, identityId: subject, connectionId: 'conn-entra', subjectScope: 'CLOUD', subjectLabel: subject, evidence: {}, fingerprint: fingerprintOf(RULE, 'conn-entra', subject), ruleId: RULE, ruleVersion: 1, severity, collectedAt: null, duplicateOfFingerprint: null });

describe('transitions', () => {
  it('detects a new risk', () => {
    expect(reconcile([], [control()], [draft('a')]).inserts).toHaveLength(1);
  });
  it('a risk still present stays open, with no event', () => {
    expect(reconcile([finding('a')], [control()], [draft('a')]).observed[0]).toMatchObject({ state: 'OPEN', event: null });
  });
  it('resolves on a conclusive run that no longer sees it', () => {
    expect(reconcile([finding('a')], [control()], []).changed[0]).toMatchObject({ state: 'RESOLVED', event: 'RESOLVED' });
  });
  it('a risk seen again after being resolved is a reappearance', () => {
    expect(reconcile([finding('a', 'RESOLVED', { reopenCount: 1 })], [control()], [draft('a')]).observed[0]).toMatchObject({ state: 'OPEN', event: 'REOPENED' });
  });
  it('becomes not verifiable when a lasting limit appears, and open again when it is lifted', () => {
    expect(reconcile([finding('a')], [control({ status: 'NOT_VERIFIABLE', conclusive: false, unverifiable: true })], []).changed[0]).toMatchObject({ state: 'NOT_VERIFIABLE', event: 'NOT_VERIFIABLE' });
    expect(reconcile([finding('a', 'NOT_VERIFIABLE')], [control()], [draft('a')]).observed[0]).toMatchObject({ state: 'OPEN', event: 'VERIFIABLE_AGAIN' });
  });
  it('a subject the rule could not decide about becomes not verifiable rather than resolved', () => {
    expect(reconcile([finding('a')], [control({ undeterminedSubjects: ['a'] })], []).changed[0]).toMatchObject({ state: 'NOT_VERIFIABLE' });
  });
  it('records a change of severity', () => {
    expect(reconcile([finding('a')], [control()], [draft('a', 'CRITICAL')]).observed[0].event).toBe('SEVERITY_CHANGED');
  });
  it('leaves resolved findings alone', () => {
    const out = reconcile([finding('a', 'RESOLVED')], [control()], []);
    expect(out.changed).toEqual([]);
    expect(out.observed).toEqual([]);
  });
});

describe('truth: what cannot resolve anything', () => {
  it.each([
    ['a collection error', { status: 'COLLECTION_ERROR', conclusive: false }],
    ['stale data', { status: 'STALE', conclusive: false }],
    ['a control not run', { status: 'NOT_RUN', conclusive: false }],
    ['a partial collection', { status: 'INSUFFICIENT_DATA', conclusive: false }],
  ] as const)('%s leaves an open finding open', (_label, over) => {
    const out = reconcile([finding('a')], [control(over)], []);
    expect(out.changed).toEqual([]);
    expect(out.untouched).toHaveLength(1);
  });
  it('a control that did not run on this scope at all leaves it open', () => {
    expect(reconcile([finding('a')], [], []).untouched).toHaveLength(1);
  });
  it('end to end: after a failed collection, the risk is not resolved', () => {
    const risky = cloudUser({ mfaStatus: 'NOT_REGISTERED' });
    const first = evaluate(input({ identities: [risky] }));
    const open = first.findings.filter((f) => f.ruleId === RULE).map((f): ExistingFinding => ({ id: 'x', fingerprint: f.fingerprint, ruleId: f.ruleId, connectionId: f.connectionId, identityId: f.identityId, state: 'OPEN', severity: f.severity, reopenCount: 0 }));
    expect(open).toHaveLength(1);
    const failed = evaluate(input({ connections: [entraConnection({ coverage: coverage(ALL_ENTRA, 'ERROR') })], identities: [] }));
    const out = reconcile(open, failed.controls, failed.findings);
    expect(out.changed).toEqual([]);
    expect(out.untouched).toHaveLength(1);
  });
  it('end to end: a partial inventory that misses the account does not resolve it', () => {
    const partial = entraConnection({ coverage: { ...coverage(ALL_ENTRA), users: { status: 'PARTIAL', collectedAt: daysAgo(0).toISOString() } } });
    const evaluation = evaluate(input({ connections: [partial], identities: [] }));
    const out = reconcile([finding('a')], evaluation.controls, evaluation.findings);
    expect(out.changed).toEqual([]);
  });
  it('end to end: a complete inventory without the account does resolve it', () => {
    const evaluation = evaluate(input({ identities: [] }));
    expect(reconcile([finding('a')], evaluation.controls, evaluation.findings).changed[0].state).toBe('RESOLVED');
  });
});

describe('hybrid findings when one source is gone (FUN-10)', () => {
  const hybrid = (state: ExistingFinding['state'] = 'OPEN'): ExistingFinding => ({ id: 'h1', fingerprint: fingerprintOf('HYBRID_STATE_MISMATCH', null, 'cloud-1'), ruleId: 'HYBRID_STATE_MISMATCH', connectionId: null, identityId: 'cloud-1', state, severity: 'HIGH', reopenCount: 0 });
  it('an open hybrid finding with no hybrid control any more (one side disconnected) becomes not verifiable, never stays open', () => {
    const onlyEntra = evaluate(input({ connections: [entraConnection()], identities: [cloudUser()] }));
    const out = reconcile([hybrid()], onlyEntra.controls, onlyEntra.findings);
    expect(out.changed).toEqual([{ existing: hybrid(), state: 'NOT_VERIFIABLE', event: 'NOT_VERIFIABLE' }]);
  });
  it('one already not verifiable or resolved is left as it is', () => {
    const out = reconcile([hybrid('NOT_VERIFIABLE'), { ...hybrid('RESOLVED'), id: 'h2' }], [], []);
    expect(out.changed).toEqual([]);
  });
  it('a source-bound finding without its control (connection gone) is still left untouched: the disconnection handles it', () => {
    expect(reconcile([finding('u1')], [], []).untouched).toHaveLength(1);
  });
});
