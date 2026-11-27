import { renderReportReadyEmail, type ReportReadyData } from './report-ready-email';

const base: ReportReadyData = {
  orgName: 'Acme Corp',
  reportName: 'Rapport mensuel - août 2026',
  periodLabel: 'août 2026',
  clickRatePercent: 12,
  reportRatePercent: 34,
  awarenessScore: 78,
  url: 'https://app.humely.io/reports/archive/abc-123',
};

describe('renderReportReadyEmail', () => {
  const mail = renderReportReadyEmail(base);

  it('names the organization and the report, and carries the link as button AND as visible text', () => {
    expect(mail.subject).toBe('Acme Corp · Rapport mensuel - août 2026 disponible');
    expect(mail.html).toContain('Acme Corp');
    expect(mail.html).toContain('Rapport mensuel - août 2026');
    expect(mail.html).toContain('href="https://app.humely.io/reports/archive/abc-123"');
    expect(mail.html.match(/https:\/\/app\.humely\.io\/reports\/archive\/abc-123/g)!.length).toBeGreaterThanOrEqual(2);
  });

  it('shows the headline metrics when present', () => {
    expect(mail.html).toContain('12 %');
    expect(mail.html).toContain('34 %');
    expect(mail.html).toContain('78/100');
  });

  it('omits a metric that is null rather than printing "null"', () => {
    const mail2 = renderReportReadyEmail({ ...base, clickRatePercent: null, reportRatePercent: null, awarenessScore: null });
    expect(mail2.html).not.toContain('null');
    expect(mail2.text).not.toContain('null');
  });

  it('no image, no tracking pixel, no script — an admin-facing notification, still held to the same bar', () => {
    expect(mail.html.match(/<img[^>]*src="(?!cid:humely-logo@humely")/gi)).toBeNull(); // only Humely's embedded logo
    expect(mail.html).not.toMatch(/<script/i);
    expect(mail.html).not.toMatch(/<iframe/i);
  });

  it('has a plain-text alternative with the same link, no HTML', () => {
    expect(mail.text).toContain('https://app.humely.io/reports/archive/abc-123');
    expect(mail.text).not.toContain('<');
  });

  it('escapes every inserted value (HTML injection through the organization or report name)', () => {
    const evil = '<script>alert(1)</script><img src=x onerror=alert(1)>';
    const injected = renderReportReadyEmail({ ...base, orgName: evil, reportName: evil });
    expect(injected.html).not.toContain('<script>alert(1)');
    expect(injected.html).not.toMatch(/<img src=x/i);
  });

  it('refuses an unsafe URL rather than embedding it', () => {
    expect(() => renderReportReadyEmail({ ...base, url: 'javascript:alert(1)' })).toThrow();
  });
});
