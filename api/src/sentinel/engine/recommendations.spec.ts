import { priorityLabel, priorityOrder, RECOMMENDATIONS, supportFrom } from './recommendations';
import { RULES } from './rules';

describe('catalogue', () => {
  it('every recommendation is complete and reachable from a rule', () => {
    const used = new Set(RULES.map((r) => r.recommendation));
    for (const r of RECOMMENDATIONS) {
      for (const text of [r.title, r.risk, r.explanation, r.technical]) expect(text.length).toBeGreaterThan(5);
      expect(r.steps.length).toBeGreaterThan(0);
      expect(used.has(r.key)).toBe(true);
    }
  });
  it('never promises an automatic action', () => {
    for (const r of RECOMMENDATIONS) expect(JSON.stringify(r)).not.toMatch(/Humely (corrige|désactive|supprime|retire)/i);
  });
});

describe('support and priority', () => {
  it('groups findings by recommendation and keeps the worst severity', () => {
    const out = supportFrom([{ ruleId: 'ENTRA_PRIV_NO_MFA', severity: 'HIGH', identityId: 'a', privileged: true }, { ruleId: 'ENTRA_PRIV_NO_MFA', severity: 'CRITICAL', identityId: 'b', privileged: true }]);
    expect(out).toEqual([{ key: 'PROTECT_PRIVILEGED_MFA', ruleIds: ['ENTRA_PRIV_NO_MFA'], maxSeverity: 'CRITICAL', affected: 2, privilegedAffected: 2 }]);
  });
  it('ignores a finding from an unknown rule', () => {
    expect(supportFrom([{ ruleId: 'GONE', severity: 'LOW', identityId: null }])).toEqual([]);
  });
  it('one critical outranks a thousand minor issues', () => {
    expect(priorityOrder({ key: 'a', ruleIds: [], maxSeverity: 'CRITICAL', affected: 1, privilegedAffected: 1 })).toBeGreaterThan(priorityOrder({ key: 'b', ruleIds: [], maxSeverity: 'MEDIUM', affected: 5000, privilegedAffected: 0 }));
  });
  it('at equal severity, privileges then volume', () => {
    const base = { key: 'a', ruleIds: [], maxSeverity: 'HIGH' as const };
    expect(priorityOrder({ ...base, affected: 3, privilegedAffected: 3 })).toBeGreaterThan(priorityOrder({ ...base, affected: 3, privilegedAffected: 0 }));
    expect(priorityOrder({ ...base, affected: 30, privilegedAffected: 0 })).toBeGreaterThan(priorityOrder({ ...base, affected: 3, privilegedAffected: 0 }));
  });
  it('labels', () => {
    expect(priorityLabel('CRITICAL')).toBe('P1');
    expect(priorityLabel('LOW')).toBe('P4');
  });
});
