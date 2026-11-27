import { groupCampaignMarkers, groupInterventionMarkers, withoutHiddenBehaviors } from './group-scope';

const measuredBy = { recognize: 4, credentials: 2, report: 4, learn: 0 };

describe('withoutHiddenBehaviors', () => {
  const recs = [
    { ruleCode: 'HIGH_CREDENTIAL_RISK', reason: 'maîtrise 20/100' },
    { ruleCode: 'LOW_REPORTING_RATE', reason: '0 %' },
    { ruleCode: 'REPEATED_PHISHING_FAILURE', reason: '49 %' },
    { ruleCode: 'TRAINING_NOT_COMPLETED', reason: '2 formation(s)' },
    { ruleCode: 'NO_RECENT_DATA', reason: 'old' },
  ];

  it('drops the recommendation that quotes a behaviour measured on fewer people than the threshold', () => {
    const kept = withoutHiddenBehaviors(recs, measuredBy, 3).map((r) => r.ruleCode);
    expect(kept).not.toContain('HIGH_CREDENTIAL_RISK');
    expect(kept).toEqual(['LOW_REPORTING_RATE', 'REPEATED_PHISHING_FAILURE', 'TRAINING_NOT_COMPLETED', 'NO_RECENT_DATA']);
  });

  it('keeps a behaviour measured exactly on the threshold', () => {
    expect(withoutHiddenBehaviors(recs, { ...measuredBy, credentials: 3 }, 3).map((r) => r.ruleCode)).toContain('HIGH_CREDENTIAL_RISK');
  });

  it('treats a behaviour nobody is measured on as hidden too', () => {
    expect(withoutHiddenBehaviors(recs, { ...measuredBy, report: 0 }, 3).map((r) => r.ruleCode)).not.toContain('LOW_REPORTING_RATE');
  });

  it('never touches recommendations that quote no behaviour', () => {
    const none = { recognize: 0, credentials: 0, report: 0, learn: 0 };
    expect(withoutHiddenBehaviors(recs, none, 3).map((r) => r.ruleCode)).toEqual(['TRAINING_NOT_COMPLETED', 'NO_RECENT_DATA']);
  });
});

describe('groupCampaignMarkers', () => {
  const at = new Date('2026-11-01T10:00:00Z');
  it('keeps a campaign only when enough members of the group received it', () => {
    const out = groupCampaignMarkers([{ name: 'A', at, members: 3 }, { name: 'B', at, members: 2 }, { name: 'C', at, members: 0 }], 3);
    expect(out.map((c) => c.name)).toEqual(['A']);
  });
  it('ignores a campaign without a completion date', () => {
    expect(groupCampaignMarkers([{ name: 'A', at: null, members: 9 }], 3)).toEqual([]);
  });
});

describe('groupInterventionMarkers', () => {
  it('keeps a day only when enough people stand behind its average', () => {
    const out = groupInterventionMarkers([{ date: '2026-11-01', people: 2, totalReduction: 20 }, { date: '2026-11-02', people: 3, totalReduction: 30 }], 3);
    expect(out.map((d) => d.date)).toEqual(['2026-11-02']);
  });
});
