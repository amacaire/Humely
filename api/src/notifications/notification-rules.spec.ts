import { alwaysSent, containsPattern, SEARCH_MAX_LENGTH, CRITICAL_TYPES, groupKeys, NOTIFICATION_TYPES, PREFERENCE_COLUMN, realReportTitle, reportReadyBody, retentionCutoffs, RETENTION, severityOf, SEVERITY_BY_TYPE, truncate } from './notification-rules';

describe('severity', () => {
  it('gives every type a severity, so none can be added without deciding how serious it is', () => {
    for (const type of NOTIFICATION_TYPES) expect(['CRITICAL', 'ACTION', 'INFO']).toContain(severityOf(type));
    expect(Object.keys(SEVERITY_BY_TYPE).sort()).toEqual([...NOTIFICATION_TYPES].sort());
  });

  it('treats a failure as critical and a finished report as information', () => {
    for (const type of ['CAMPAIGN_FAILED', 'PROGRAM_RUN_FAILED', 'DIRECTORY_SYNC_ATTENTION', 'SENTINEL_ATTENTION'] as const) expect(severityOf(type)).toBe('CRITICAL');
    expect(severityOf('CAMPAIGN_REPORT_READY')).toBe('INFO');
    expect(CRITICAL_TYPES).toContain('CAMPAIGN_FAILED');
    expect(CRITICAL_TYPES).not.toContain('REAL_PHISHING_REPORT');
  });
});

describe('preferences', () => {
  it('never lets a person silence a failure, a security change or an organisation deletion', () => {
    for (const type of ['CAMPAIGN_FAILED', 'PROGRAM_RUN_FAILED', 'DIRECTORY_SYNC_ATTENTION', 'SENTINEL_ATTENTION', 'ORGANIZATION_DELETION', 'SECURITY_POLICY_CHANGED'] as const) {
      expect(alwaysSent(type)).toBe(true);
      expect(PREFERENCE_COLUMN[type]).toBeUndefined();
    }
  });

  it('lets the personal switches silence the informative and the routine ones', () => {
    expect(PREFERENCE_COLUMN.CAMPAIGN_REPORT_READY).toBe('campaignCompleted');
    expect(PREFERENCE_COLUMN.CAMPAIGN_COMPLETED).toBe('campaignCompleted');
    expect(PREFERENCE_COLUMN.REAL_PHISHING_REPORT).toBe('realPhishingReport');
    expect(PREFERENCE_COLUMN.PROGRAM_APPROVAL_NEEDED).toBe('programApprovalNeeded');
  });
});

describe('retention', () => {
  const now = new Date('2026-11-04T12:00:00Z');
  it('keeps what was handled a month, what was read three months, anything a year', () => {
    const cutoffs = retentionCutoffs(now);
    expect(cutoffs.archivedBefore.toISOString()).toBe('2026-10-05T12:00:00.000Z');
    expect(cutoffs.readBefore.toISOString()).toBe('2026-08-06T12:00:00.000Z');
    expect(cutoffs.createdBefore.toISOString()).toBe('2025-11-04T12:00:00.000Z');
    expect(RETENTION.archivedDays).toBeLessThan(RETENTION.readDays);
    expect(RETENTION.readDays).toBeLessThan(RETENTION.maxDays);
  });
});

describe('group keys', () => {
  it('groups the reports of one message together, and only inside one organisation', () => {
    const a = groupKeys.realReport('org-1', 'id:<m1@x>', 'r1');
    expect(groupKeys.realReport('org-1', 'id:<m1@x>', 'r2')).toBe(a);
    expect(groupKeys.realReport('org-2', 'id:<m1@x>', 'r1')).not.toBe(a);
    expect(groupKeys.realReport('org-1', 'id:<m2@x>', 'r1')).not.toBe(a);
  });
  it('never merges two reports that identify nothing', () => {
    expect(groupKeys.realReport('org-1', null, 'r1')).not.toBe(groupKeys.realReport('org-1', null, 'r2'));
  });
  it('fits the column', () => {
    expect(groupKeys.realReport('o'.repeat(36), `from:${'x'.repeat(600)}`, 'r').length).toBeLessThanOrEqual(255);
  });
  it('keeps the situations apart: a connection failing is not a connection holding departures back', () => {
    expect(groupKeys.directorySync('c1')).not.toBe(groupKeys.directoryHeld('c1'));
  });
});

describe('wording', () => {
  it('shortens without cutting a word in half silently', () => {
    expect(truncate('  a   b  ', 10)).toBe('a b');
    expect(truncate('x'.repeat(30), 10)).toHaveLength(10);
    expect(truncate('x'.repeat(30), 10).endsWith('…')).toBe(true);
  });
  it('names the reported message in the title, or says it is a suspicious e-mail', () => {
    expect(realReportTitle('Facture impayée')).toBe('Signalement de phishing : « Facture impayée »');
    expect(realReportTitle('   ')).toBe('Signalement de phishing : e-mail suspect');
    expect(realReportTitle(null)).toBe('Signalement de phishing : e-mail suspect');
    expect(realReportTitle('x'.repeat(500)).length).toBeLessThan(160);
  });
  it('gives the figures of the report, and says so plainly when there are none', () => {
    expect(reportReadyBody({ clickRatePercent: 12, reportRatePercent: 40, recipients: 25 })).toBe('12 % ont cliqué, 40 % ont signalé (25 destinataires).');
    expect(reportReadyBody({ clickRatePercent: 0, reportRatePercent: 0, recipients: 1 })).toBe('0 % ont cliqué, 0 % ont signalé (1 destinataire).');
    expect(reportReadyBody(null)).toBe('Les résultats définitifs de cette campagne sont disponibles.');
  });
});

describe('containsPattern', () => {
  it('turns a text into a "contains" pattern', () => {
    expect(containsPattern('Dropbox')).toBe('%Dropbox%');
    expect(containsPattern('  Secret   Santa ')).toBe('%Secret Santa%');
  });
  it('searches the text literally: % and _ are escaped', () => {
    expect(containsPattern('100%')).toBe('%100\\%%');
    expect(containsPattern('a_b')).toBe('%a\\_b%');
    expect(containsPattern('a\\b')).toBe('%a\\\\b%');
  });
  it('has nothing to search for when empty or blank', () => {
    for (const none of [undefined, null, '', '   ']) expect(containsPattern(none)).toBeNull();
  });
  it('keeps a bounded query', () => {
    expect(containsPattern('x'.repeat(500))).toBe(`%${'x'.repeat(SEARCH_MAX_LENGTH)}%`);
  });
});
