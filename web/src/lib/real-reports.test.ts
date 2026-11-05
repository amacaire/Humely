import { describe, expect, it } from 'vitest';
import { realReportMessageKey as apiKey } from '../../../api/src/report-button/real-report-verdict';
import { groupReports, matchesSearch, pointsWithdrawn, realReportMessageKey, reportsToRequalify, type RealReport } from './real-reports';

const report = (over: Partial<RealReport>): RealReport => ({
  id: Math.random().toString(36).slice(2), reporterEmail: 'a@example.com', subject: 'Facture', senderEmail: 'x@evil.example', messageId: null, source: 'OUTLOOK',
  createdAt: '2026-10-20T10:00:00.000Z', verdict: 'PENDING', qualifiedAt: null, employeeMatched: true, pointsAwarded: false, sameMessageCount: 1, ...over,
});

describe('real reports', () => {
  it('identifies a message exactly like the API does', () => {
    for (const r of [{ messageId: ' <ABC@x> ', senderEmail: null, subject: null }, { messageId: null, senderEmail: 'X@Evil.example ', subject: '  Facture   urgente ' }, { messageId: null, senderEmail: 'x@evil.example', subject: null }]) {
      expect(realReportMessageKey(r)).toBe(apiKey(r));
    }
  });

  it('gathers the reports of one message, to be qualified first', () => {
    const groups = groupReports([
      report({ id: 'old', subject: 'Ancien', senderEmail: 'o@evil.example', verdict: 'SPAM', createdAt: '2026-10-22T00:00:00.000Z' }),
      report({ id: 'a', reporterEmail: 'a@example.com', createdAt: '2026-10-20T00:00:00.000Z' }),
      report({ id: 'b', reporterEmail: 'b@example.com', createdAt: '2026-10-21T00:00:00.000Z', source: 'GMAIL' }),
      report({ id: 'lone', subject: null, senderEmail: null }),
    ]);
    expect(groups.map((g) => g.reports.map((r) => r.id))).toEqual([['b', 'a'], ['lone'], ['old']]);
    expect(groups[0]).toMatchObject({ verdict: 'PENDING', reporters: ['b@example.com', 'a@example.com'], sources: ['GMAIL', 'OUTLOOK'], identified: true });
    expect(groups[1].identified).toBe(false);
  });

  it('says when the reports of a message were not all qualified alike', () => {
    const [group] = groupReports([report({ verdict: 'SPAM' }), report({ verdict: 'LEGITIMATE' })]);
    expect(group.verdict).toBe('MIXED');
    expect(reportsToRequalify(group, 'SPAM')).toHaveLength(1);
  });

  it('counts the points a change of verdict would withdraw', () => {
    const [group] = groupReports([report({ verdict: 'CONFIRMED_PHISHING', pointsAwarded: true }), report({ verdict: 'CONFIRMED_PHISHING', pointsAwarded: false })]);
    expect(pointsWithdrawn(group, 'SPAM')).toBe(1);
    expect(pointsWithdrawn(group, 'CONFIRMED_PHISHING')).toBe(0);
  });

  it('searches the subject, the sender and the reporters', () => {
    const [group] = groupReports([report({ reporterEmail: 'camille@example.com' })]);
    expect(matchesSearch(group, 'CAMILLE')).toBe(true);
    expect(matchesSearch(group, 'evil')).toBe(true);
    expect(matchesSearch(group, 'nope')).toBe(false);
  });
});
