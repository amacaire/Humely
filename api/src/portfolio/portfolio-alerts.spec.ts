import { cleanRule, evaluateRule, reconcile, renderDailyDigest, worthSending, type AlertClient } from './portfolio-alerts';
import type { ReportRow } from './portfolio-report';

const row = (over: Partial<ReportRow> = {}): ReportRow => ({ organizationId: 'x', name: 'X', status: 'ACTIVE', commercialStatus: null, subscription: null, employees: 10, score: 60, level: 'MODERATE', trend: 'STABLE', change30d: 0, change90d: 0, clickRate: 10, reportRate: 40, trainingRate: 80, coverage: 70, calculatedOn: '2026-11-05', dataState: 'MEASURED', counts: null, population: null, measured: null, ...over });
const client = (over: Partial<AlertClient> = {}): AlertClient => ({ id: 'c1', name: 'Client', status: 'ACTIVE', tags: [], row: row(), signalCodes: [], ...over });

describe('alert rules', () => {
  it('fills the default threshold of a figure rule, and has none for a signal rule', () => {
    expect(cleanRule({ kind: 'RISK_ABOVE' })).toEqual({ ok: true, rule: { kind: 'RISK_ABOVE', threshold: 70, tag: null } });
    expect(cleanRule({ kind: 'PAYMENT_LATE', threshold: 12 })).toEqual({ ok: true, rule: { kind: 'PAYMENT_LATE', threshold: null, tag: null } });
  });
  it.each([[{ kind: 'NOPE' }], [{ kind: 'RISK_ABOVE', threshold: 0 }], [{ kind: 'RISK_ABOVE', threshold: 101 }], [{ kind: 'RISK_ABOVE', threshold: 5.5 }], [{ kind: 'RISK_ABOVE', threshold: '70' }], [{}]])('refuses %j', (input) => expect(cleanRule(input as never).ok).toBe(false));
  it('trims and caps the tag', () => expect(cleanRule({ kind: 'DORMANT', tag: `  ${'a'.repeat(50)} ` })).toMatchObject({ ok: true, rule: { tag: 'a'.repeat(30) } }));
});

describe('evaluating a rule on a client', () => {
  it('matches a figure at or past the threshold, with the figure in the message', () => {
    const rule = { kind: 'RISK_ABOVE' as const, threshold: 70, tag: null };
    expect(evaluateRule(rule, client({ row: row({ score: 70 }) }))?.message).toBe('Risque 70/100 (seuil 70)');
    expect(evaluateRule(rule, client({ row: row({ score: 69 }) }))).toBeNull();
  });
  it('never matches a client without the figure — no number is no alert', () => {
    for (const kind of ['RISK_ABOVE', 'RISK_RISE', 'CLICK_RATE_ABOVE', 'TRAINING_BELOW'] as const) {
      expect(evaluateRule({ kind, threshold: 1, tag: null }, client({ row: row({ score: null, change30d: null, clickRate: null, trainingRate: null }) }))).toBeNull();
      expect(evaluateRule({ kind, threshold: 1, tag: null }, client({ row: null }))).toBeNull();
    }
  });
  it('reads the other figures', () => {
    expect(evaluateRule({ kind: 'RISK_RISE', threshold: 5, tag: null }, client({ row: row({ change30d: 5 }) }))?.severity).toBe('warning');
    expect(evaluateRule({ kind: 'CLICK_RATE_ABOVE', threshold: 25, tag: null }, client({ row: row({ clickRate: 30 }) }))).not.toBeNull();
    expect(evaluateRule({ kind: 'TRAINING_BELOW', threshold: 50, tag: null }, client({ row: row({ trainingRate: 49 }) }))).not.toBeNull();
    expect(evaluateRule({ kind: 'TRAINING_BELOW', threshold: 50, tag: null }, client({ row: row({ trainingRate: 50 }) }))).toBeNull();
  });
  it('reads the signals', () => {
    expect(evaluateRule({ kind: 'PAYMENT_LATE', threshold: null, tag: null }, client({ signalCodes: ['PAYMENT_LATE'] }))?.severity).toBe('critical');
    expect(evaluateRule({ kind: 'TRIAL_ENDING', threshold: null, tag: null }, client({ signalCodes: ['TRIAL_ENDED'] }))).not.toBeNull();
    expect(evaluateRule({ kind: 'CAMPAIGN_FAILED', threshold: null, tag: null }, client({ signalCodes: [] }))).toBeNull();
  });
  it('ignores a client that is switched off, and honours a tag (accents and case aside)', () => {
    expect(evaluateRule({ kind: 'RISK_ABOVE', threshold: 1, tag: null }, client({ status: 'SUSPENDED' }))).toBeNull();
    expect(evaluateRule({ kind: 'RISK_ABOVE', threshold: 1, tag: 'Santé' }, client({ tags: ['sante'] }))).not.toBeNull();
    expect(evaluateRule({ kind: 'RISK_ABOVE', threshold: 1, tag: 'Santé' }, client({ tags: ['Mairie'] }))).toBeNull();
  });
});

describe('what changed since the last evaluation', () => {
  const m = (r: string, o: string) => ({ ruleId: r, organizationId: o, severity: 'warning', message: 'x' });
  const ev = (r: string, o: string, resolved = false) => ({ ruleId: r, organizationId: o, resolvedAt: resolved ? new Date() : null });
  it('creates new matches, refreshes the ones still true, resolves the ones that stopped', () => {
    const out = reconcile([ev('r', 'a'), ev('r', 'b')], [m('r', 'a'), m('r', 'c')], [{ ruleId: 'r', organizationId: 'a' }, { ruleId: 'r', organizationId: 'b' }, { ruleId: 'r', organizationId: 'c' }]);
    expect(out.create.map((e) => e.organizationId)).toEqual(['c']);
    expect(out.refresh.map((e) => e.organizationId)).toEqual(['a']);
    expect(out.resolve.map((e) => e.organizationId)).toEqual(['b']);
  });
  it('tells again an alert that came back after being resolved', () => {
    expect(reconcile([ev('r', 'a', true)], [m('r', 'a')], [{ ruleId: 'r', organizationId: 'a' }]).create).toHaveLength(1);
  });
  it('does not resolve what was not looked at (a figure the person may no longer read is not "fine")', () => {
    expect(reconcile([ev('r', 'a')], [], []).resolve).toEqual([]);
  });
});

describe('the daily summary', () => {
  const data = { firstName: 'Zoé', dateLabel: '5 novembre', fresh: [{ name: 'A <b>Corp</b>', message: 'Risque 80/100', severity: 'critical' }], openCount: 3, url: 'https://app.example.com/organizations/alerts' };
  it('is only worth sending when something is new', () => { expect(worthSending([])).toBe(false); expect(worthSending(data.fresh)).toBe(true); });
  it('carries the new alerts, the open total and a link — in HTML and text, escaped', () => {
    const mail = renderDailyDigest(data);
    expect(mail.subject).toBe('1 nouvelle alerte sur votre portefeuille — 5 novembre');
    expect(mail.text).toContain('- A <b>Corp</b> — Risque 80/100');
    expect(mail.html).toContain('A &lt;b&gt;Corp&lt;/b&gt;');
    expect(mail.html).not.toContain('<b>Corp</b>');
    expect(mail.html).toContain('3 alertes sont ouvertes');
  });
  it('refuses a link that is not http(s)', () => expect(() => renderDailyDigest({ ...data, url: 'javascript:alert(1)' })).toThrow());
  it('caps the list at 20 and says how many are left', () => {
    const many = renderDailyDigest({ ...data, fresh: Array.from({ length: 25 }, (_, i) => ({ name: `C${i}`, message: 'm', severity: 'warning' })) });
    expect(many.text).toContain('… et 5 autre(s).');
  });
});
