import { renderCampaignReportEmail, type CampaignReportReadyData } from './campaign-report-email';

const base: CampaignReportReadyData = {
  orgName: 'Acme Corp',
  campaignName: 'Facture fournisseur - Q3',
  clickRatePercent: 12,
  reportRatePercent: 34,
  awarenessScore: 78,
  url: 'https://app.humely.io/campaigns/abc-123/report',
};

describe('renderCampaignReportEmail', () => {
  const mail = renderCampaignReportEmail(base);

  it('names the organization and the campaign, and carries the link as button AND as visible text', () => {
    expect(mail.subject).toBe('Acme Corp · Rapport de campagne « Facture fournisseur - Q3 »');
    expect(mail.html).toContain('Acme Corp');
    expect(mail.html).toContain('Facture fournisseur - Q3');
    expect(mail.html).toContain('href="https://app.humely.io/campaigns/abc-123/report"');
    expect(mail.html.match(/https:\/\/app\.humely\.io\/campaigns\/abc-123\/report/g)!.length).toBeGreaterThanOrEqual(2);
  });

  it('mentions the PDF is attached, not just linked', () => {
    expect(mail.html).toMatch(/joint/i);
    // Sent after the observation window, and it says so: the figures are not those of the sending day.
    expect(mail.text).toContain('7 jours après la fin de l’envoi');
    expect(mail.html).not.toContain('est terminée');
  });

  it('shows the headline metrics when present', () => {
    expect(mail.html).toContain('12 %');
    expect(mail.html).toContain('34 %');
    expect(mail.html).toContain('78/100');
  });

  it('omits a metric that is null rather than printing "null"', () => {
    const mail2 = renderCampaignReportEmail({ ...base, clickRatePercent: null, reportRatePercent: null, awarenessScore: null });
    expect(mail2.html).not.toContain('null');
    expect(mail2.text).not.toContain('null');
  });

  it('no image, no tracking pixel, no script — an admin-facing notification, still held to the same bar', () => {
    expect(mail.html.match(/<img[^>]*src="(?!cid:humely-logo@humely")/gi)).toBeNull(); // only Humely's embedded logo
    expect(mail.html).not.toMatch(/<script/i);
    expect(mail.html).not.toMatch(/<iframe/i);
  });

  it('has a plain-text alternative with the same link, no HTML', () => {
    expect(mail.text).toContain('https://app.humely.io/campaigns/abc-123/report');
    expect(mail.text).not.toContain('<');
  });

  it('escapes every inserted value (HTML injection through the organization or campaign name)', () => {
    const evil = '<script>alert(1)</script><img src=x onerror=alert(1)>';
    const injected = renderCampaignReportEmail({ ...base, orgName: evil, campaignName: evil });
    expect(injected.html).not.toContain('<script>alert(1)');
    expect(injected.html).not.toMatch(/<img src=x/i);
  });

  it('refuses an unsafe URL rather than embedding it', () => {
    expect(() => renderCampaignReportEmail({ ...base, url: 'javascript:alert(1)' })).toThrow();
  });
});

describe('observation window in the e-mail', () => {
  const data = { orgName: 'Acme', campaignName: 'Colis', clickRatePercent: 10, reportRatePercent: 20, awarenessScore: 70, url: 'https://example.com/r' };
  it('says the campaign\u2019s own number of days', () => {
    expect(renderCampaignReportEmail({ ...data, observationDays: 14 }).text).toContain('14 jours après la fin de l’envoi');
    expect(renderCampaignReportEmail({ ...data, observationDays: 1 }).html).toContain('Résultats à 1 jour');
    expect(renderCampaignReportEmail(data).text).toContain('7 jours après la fin de l’envoi');
  });
});
