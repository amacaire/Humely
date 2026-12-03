import { describe, expect, it } from 'vitest';
import { ALERT_KINDS } from './portfolio-advanced';
import { KIND_GROUPS, KIND_SEVERITY, PHRASES, alertsPosture, countBySeverity, ruleCondition, ruleScopeLabel, ruleStatement, sameRule, severitySummary, sortAlerts, untoldCount } from './portfolio-alerts-view';

describe('alert rule wording', () => {
  it('reads a rule as the sentence the person built, with the wording the server really tests', () => {
    expect(ruleStatement({ kind: 'RISK_ABOVE', threshold: 70 })).toBe('M’alerter lorsque le score de risque d’un client atteint ou dépasse 70\u00a0/\u00a0100');
    expect(ruleStatement({ kind: 'RISK_RISE', threshold: 5 })).toBe('M’alerter lorsque le risque d’un client augmente d’au moins 5\u00a0points en 30 jours');
    expect(ruleStatement({ kind: 'TRAINING_BELOW', threshold: 50 })).toBe('M’alerter lorsque la part de formations terminées d’un client passe sous 50\u00a0%');
    expect(ruleStatement({ kind: 'PAYMENT_LATE', threshold: null })).toBe('M’alerter lorsque le paiement d’un client est en retard');
  });
  it('ignores a threshold on a rule that has none, and can show a placeholder while the figure is invalid', () => {
    expect(ruleCondition({ kind: 'DORMANT', threshold: 12 })).toBe('un client est sans activité depuis longtemps');
    expect(ruleStatement({ kind: 'CLICK_RATE_ABOVE', threshold: null }, '…')).toBe('M’alerter lorsque le taux de clic d’un client (90 jours) atteint ou dépasse …\u00a0%');
  });
  it('has a phrase, a severity and a group for every kind of rule', () => {
    const grouped = KIND_GROUPS.flatMap((g) => g.kinds);
    for (const { kind, unit } of ALERT_KINDS) {
      expect(PHRASES[kind].choice).toBeTruthy();
      expect(KIND_SEVERITY[kind]).toMatch(/critical|warning|info/);
      expect(grouped.filter((k) => k === kind)).toHaveLength(1);
      // A rule with a figure has a unit to say after it and a hint; one without has neither.
      expect(Boolean(PHRASES[kind].trail)).toBe(unit !== null);
      expect(Boolean(PHRASES[kind].hint)).toBe(unit !== null);
    }
  });
  it('names the clients a rule looks at', () => {
    expect(ruleScopeLabel(null)).toBe('Tous vos clients');
    expect(ruleScopeLabel('Santé')).toBe('Clients étiquetés « Santé »');
  });
  it('spots a double, comparing tags the way the server does', () => {
    const a = { kind: 'RISK_ABOVE' as const, threshold: 70, tag: 'Santé' };
    expect(sameRule(a, { ...a, tag: 'sante' })).toBe(true);
    expect(sameRule(a, { ...a, threshold: 71 })).toBe(false);
    expect(sameRule(a, { ...a, tag: null })).toBe(false);
    expect(sameRule({ kind: 'DORMANT', threshold: null, tag: null }, { kind: 'DORMANT', threshold: null, tag: null })).toBe(true);
  });
});

describe('alerts posture', () => {
  it('tells "nothing watched" from "nothing raised"', () => {
    expect(alertsPosture([], [])).toBe('no-rules');
    expect(alertsPosture([{ enabled: false }], [])).toBe('all-paused');
    expect(alertsPosture([{ enabled: false }, { enabled: true }], [])).toBe('quiet');
    expect(alertsPosture([{ enabled: true }], [{}])).toBe('raised');
  });
});

describe('open alerts', () => {
  const alerts = [
    { severity: 'info' as const, since: '2026-12-01T08:00:00Z', name: 'B', told: true },
    { severity: 'critical' as const, since: '2026-11-30T08:00:00Z', name: 'A', told: false },
    { severity: 'critical' as const, since: '2026-12-02T08:00:00Z', name: 'C', told: false },
    { severity: 'warning' as const, since: '2026-12-02T09:00:00Z', name: 'D', told: true },
  ];
  it('sorts the most severe first, then the newest', () => {
    expect(sortAlerts(alerts).map((a) => a.name)).toEqual(['C', 'A', 'D', 'B']);
  });
  it('counts by severity and says it in words', () => {
    const counts = countBySeverity(alerts);
    expect(counts).toEqual({ critical: 2, warning: 1, info: 1 });
    expect(severitySummary(counts)).toBe('2 critiques · 1 à surveiller · 1 information');
    expect(severitySummary({ critical: 0, warning: 3, info: 0 })).toBe('3 à surveiller');
  });
  it('counts the alerts not yet told by e-mail', () => { expect(untoldCount(alerts)).toBe(2); });
});
