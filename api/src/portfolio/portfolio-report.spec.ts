import { CSV_HEADER, periodKey, previousPeriod, renderPortfolioDigest, reportCsv, reportSummary, rowFromSnapshot, type ReportRow } from './portfolio-report';

const base = (over: Partial<Pick<ReportRow, 'organizationId' | 'name' | 'status' | 'commercialStatus' | 'subscription' | 'employees'>> = {}) =>
  ({ organizationId: 'o1', name: 'Client A', status: 'ACTIVE' as const, commercialStatus: null, subscription: 'SUBSCRIBED' as const, employees: 40, ...over });
const snap = (over = {}) => ({ score: 62, riskLevel: 'HIGH', trend: 'IMPROVING', change30d: -4, change90d: -9, coveragePercent: 80, suppressed: false, rates: { clickRate90: 0.123, reportRate90: 0.4, trainingCompletionRate: 0.755 }, calculatedOn: '2026-11-04', ...over });

describe('portfolio report rows', () => {
  it('reads the snapshot into whole percents', () => {
    const r = rowFromSnapshot(base(), snap());
    expect(r).toMatchObject({ score: 62, level: 'HIGH', trend: 'IMPROVING', change30d: -4, change90d: -9, clickRate: 12, reportRate: 40, trainingRate: 76, coverage: 80, calculatedOn: '2026-11-04' });
  });

  it('has NO figure — never a zero — for a client without snapshot or with a suppressed one', () => {
    for (const r of [rowFromSnapshot(base(), null), rowFromSnapshot(base(), snap({ suppressed: true, score: 12 }))]) {
      expect(r.score).toBeNull();
      expect(r.clickRate).toBeNull();
      expect(r.trainingRate).toBeNull();
      expect(r.change30d).toBeNull();
    }
    expect(rowFromSnapshot(base(), null).calculatedOn).toBeNull();
  });

  it('tolerates missing rates and an unknown trend', () => {
    const r = rowFromSnapshot(base(), snap({ rates: {}, trend: 'WEIRD' }));
    expect(r.clickRate).toBeNull();
    expect(r.trend).toBeNull();
  });
});

describe('portfolio CSV', () => {
  const rows = [rowFromSnapshot(base(), snap()), rowFromSnapshot(base({ organizationId: 'o2', name: '=HYPERLINK("http://evil","x")', status: 'SUSPENDED', commercialStatus: 'AT_RISK', subscription: 'PAYMENT_LATE' }), null)];
  const csv = reportCsv(rows);
  const lines = csv.replace(/^﻿/, '').trimEnd().split('\r\n');

  it('starts with a byte-order mark and the French header, semicolon-separated', () => {
    expect(csv.charCodeAt(0)).toBe(0xfeff);
    expect(lines[0]).toBe(CSV_HEADER.join(';'));
    expect(lines).toHaveLength(3);
  });

  it('writes the figures and the words', () => {
    expect(lines[1]).toBe('Client A;Actif;;Abonné;40;62;Élevé;En amélioration;-4;-9;12;40;76;80;2026-11-04;Mesuré');
  });

  it('neutralises a client name that would run as a formula, and leaves empty cells for a client without figures', () => {
    expect(lines[2].startsWith(`"'=HYPERLINK(""http://evil"",""x"")"`)).toBe(true);
    expect(lines[2]).toContain(';Suspendu;À risque;Paiement en retard;40;;;;;;;;;;;Jamais calculé');
  });
});

describe('portfolio summary', () => {
  const rows = [
    rowFromSnapshot(base({ organizationId: 'a', name: 'Alpha' }), snap({ score: 80, riskLevel: 'VERY_HIGH', trend: 'DETERIORATING' })),
    rowFromSnapshot(base({ organizationId: 'b', name: 'Beta' }), snap({ score: 40, riskLevel: 'MODERATE', trend: 'IMPROVING' })),
    rowFromSnapshot(base({ organizationId: 'c', name: 'Gamma' }), null),
  ];
  it('counts and averages over the measured clients only (each client once)', () => {
    const s = reportSummary(rows);
    expect(s).toMatchObject({ clients: 3, measured: 2, averageScore: 60, improving: 1, deteriorating: 1, byLevel: { VERY_HIGH: 1, MODERATE: 1 } });
    expect(s.highestRisk.map((h) => h.name)).toEqual(['Alpha', 'Beta']);
  });
  it('is empty-safe', () => expect(reportSummary([])).toMatchObject({ clients: 0, measured: 0, averageScore: null, medianScore: null, highestRisk: [], totals: { clients: 0, clickRate: null } }));
});

describe('monthly summary e-mail', () => {
  it('speaks of the month before, and builds the once-a-month key', () => {
    expect(periodKey({ year: 2026, month: 3 })).toBe('2026-03');
    expect(previousPeriod({ year: 2026, month: 11 })).toEqual({ key: '2026-10', label: 'octobre 2026' });
    expect(previousPeriod({ year: 2026, month: 1 })).toEqual({ key: '2025-12', label: 'décembre 2025' });
  });

  const data = { firstName: 'Zoé', periodLabel: 'octobre 2026', summary: reportSummary([rowFromSnapshot(base({ name: 'A <b>Corp</b>' }), snap())]), attention: [{ name: 'X & Y', reasons: ['Paiement en retard'] }], excluded: 2, url: 'https://app.example.com/organizations' };
  it('carries the figures, the clients to treat and what was left out, in HTML and in text', () => {
    const mail = renderPortfolioDigest(data);
    expect(mail.subject).toBe('Votre portefeuille Humely — octobre 2026');
    expect(mail.text).toContain('Score moyen (un client = une voix) : 62/100');
    expect(mail.text).toContain('- X & Y — Paiement en retard');
    expect(mail.text).toContain('2 client(s) non repris');
    expect(mail.html).toContain('Bonjour Zoé,');
  });
  it('escapes every client-supplied text', () => {
    const mail = renderPortfolioDigest({ ...data, attention: [{ name: '<script>alert(1)</script>', reasons: ['"><img src=x>'] }] });
    expect(mail.html).not.toContain('<script>');
    expect(mail.html).not.toContain('<img src=x>');
    expect(mail.html).toContain('&lt;script&gt;');
  });
  it('refuses a link that is not http(s)', () => expect(() => renderPortfolioDigest({ ...data, url: 'javascript:alert(1)' })).toThrow());
});


describe('data states: zero is not "unavailable"', () => {
  it('tells never calculated, masked, insufficient and measured apart', () => {
    expect(rowFromSnapshot(base(), null).dataState).toBe('NONE');
    expect(rowFromSnapshot(base(), snap({ suppressed: true })).dataState).toBe('MASKED');
    expect(rowFromSnapshot(base(), snap({ score: null, riskLevel: null })).dataState).toBe('INSUFFICIENT');
    expect(rowFromSnapshot(base(), snap()).dataState).toBe('MEASURED');
  });
  it('carries the exact counts and the population only when the client is not masked', () => {
    const counts = { exposures: 41, clicks: 5, reported: 12, trainingAssigned: 30, trainingCompleted: 20 };
    expect(rowFromSnapshot(base(), snap({ userCount: 40, measuredCount: 31 }), counts)).toMatchObject({ counts, population: 40, measured: 31 });
    expect(rowFromSnapshot(base(), snap({ suppressed: true }), counts)).toMatchObject({ counts: null, population: null });
  });
});

describe('portfolio rates are computed from the counts, never averaged', () => {
  const big = rowFromSnapshot(base({ organizationId: 'big', name: 'Big' }), snap(), { exposures: 1000, clicks: 100, reported: 300, trainingAssigned: 400, trainingCompleted: 300 });
  const tiny = rowFromSnapshot(base({ organizationId: 'tiny', name: 'Tiny' }), snap(), { exposures: 4, clicks: 4, reported: 0, trainingAssigned: 2, trainingCompleted: 0 });
  it('weighs each client by its own people: 104 clicks out of 1 004 exposures, not (10 % + 100 %) / 2', () => {
    const t = reportSummary([big, tiny]).totals;
    expect(t).toMatchObject({ clients: 2, exposures: 1004, clicks: 104, clickRate: 10, reportRate: 30, trainingRate: 75 });
    expect(Math.round((10 + 100) / 2)).toBe(55); // what the old average would have said
  });
  it('leaves out the clients without counts, and says how many are in', () => {
    const masked = rowFromSnapshot(base({ organizationId: 'm', name: 'M' }), snap({ suppressed: true }));
    const none = rowFromSnapshot(base({ organizationId: 'n', name: 'N' }), null);
    const t = reportSummary([big, masked, none]).totals;
    expect(t.clients).toBe(1);
    expect(t.clickRate).toBe(10);
  });
  it('has no rate — not 0 % — when the denominator is zero', () => {
    const quiet = rowFromSnapshot(base(), snap(), { exposures: 0, clicks: 0, reported: 0, trainingAssigned: 0, trainingCompleted: 0 });
    expect(reportSummary([quiet]).totals).toMatchObject({ clickRate: null, reportRate: null, trainingRate: null });
  });
  it('counts the data states, and reports the median beside the mean', () => {
    const rows = [big, tiny, rowFromSnapshot(base({ organizationId: 'n', name: 'N' }), null), rowFromSnapshot(base({ organizationId: 'm', name: 'M' }), snap({ suppressed: true })), rowFromSnapshot(base({ organizationId: 'i', name: 'I' }), snap({ score: null, riskLevel: null }))];
    expect(reportSummary(rows)).toMatchObject({ clients: 5, measured: 2, none: 1, masked: 1, insufficient: 1, averageScore: 62, medianScore: 62 });
  });
});
