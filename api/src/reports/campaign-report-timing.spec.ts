import { CAMPAIGN_REPORT_OBSERVATION_DAYS, campaignReportDueAt } from './campaign-report-timing';

describe('campaignReportDueAt', () => {
  it('is the end of the observation window after the last sending, not the sending itself', () => {
    expect(CAMPAIGN_REPORT_OBSERVATION_DAYS).toBe(7);
    expect(campaignReportDueAt(new Date('2026-10-20T09:30:00Z')).toISOString()).toBe('2026-10-27T09:30:00.000Z');
  });
  it('accepts another window', () => {
    expect(campaignReportDueAt(new Date('2026-10-20T09:30:00Z'), 3).toISOString()).toBe('2026-10-23T09:30:00.000Z');
  });
});
