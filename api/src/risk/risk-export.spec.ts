import { buildRiskExportCsv, type RiskExportOverview } from './risk-export';

const BASE: RiskExportOverview = {
  scope: 'ORGANIZATION',
  period: '90d',
  model: { name: 'Modèle HRM v1' },
  calculatedAt: '2026-10-01T00:00:00Z',
  executiveSummary: 'Le risque humain observé est modéré (48/100).',
  hero: { score: 48, riskLevel: 'MODERATE', riskLevelLabel: 'Modéré', confidence: 60, users: 10, measured: 8 },
  kpis: {
    humanRisk: { value: 48, delta: -3 },
    reportingRate: { value: 40, delta: 5 },
    trainingEffectiveness: { averageReduction: 12, measured: 6 },
    coverage: { value: 80, delta: 0 },
  },
  dimensions: [
    { key: 'phishing', label: 'Résilience au phishing', value: 40 },
    { key: 'credential', label: 'Résilience aux identifiants', value: null, configDependent: true },
    { key: 'reporting', label: 'Comportement de signalement', value: 60 },
  ],
  distribution: { counts: { VERY_LOW: 1, LOW: 3, MODERATE: 2, HIGH: 1, VERY_HIGH: 1, unmeasured: 2 }, percent: { VERY_LOW: 12.5, LOW: 37.5, MODERATE: 25, HIGH: 12.5, VERY_HIGH: 12.5 } },
  series: [
    { date: '2026-09-01T00:00:00Z', score: 55, confidence: 50 },
    { date: '2026-10-01T00:00:00Z', score: 48, confidence: 60 },
  ],
  topRiskDrivers: [{ label: 'Interactions avec des liens de phishing simulés', impact: 6.4 }],
  positiveSignals: [{ label: 'Signalements de simulations', impact: -3.2 }],
};

describe('buildRiskExportCsv', () => {
  it('never shows a group the dashboard itself would hide (confidentiality threshold)', () => {
    const csv = buildRiskExportCsv({ ...BASE, scope: 'GROUP', suppressed: true });
    expect(csv).toContain('moins de 5 employés mesurés');
    expect(csv).not.toContain('48');
    expect(csv).not.toContain('Dimension,Score');
  });

  it('shows a clear message instead of numbers when there is no data yet', () => {
    const csv = buildRiskExportCsv({ ...BASE, hero: null, kpis: null });
    expect(csv).toContain('Pas encore assez de données');
    expect(csv).not.toContain('Dimension,Score');
  });

  it('includes every section the dashboard renders, nothing a named employee would appear in', () => {
    const csv = buildRiskExportCsv(BASE);
    expect(csv).toContain('Risque humain (/100),48,-3');
    expect(csv).toContain('Résilience au phishing,40');
    expect(csv).toContain('Modéré,2,25%');
    expect(csv).toContain('Interactions avec des liens de phishing simulés,6');
    // No employee name/email column anywhere — this export never carries individual data.
    expect(csv.toLowerCase()).not.toMatch(/email|prénom|nom de famille/);
  });

  it('explains that an unmeasured dimension can be a campaign-configuration fact, not a data gap', () => {
    const csv = buildRiskExportCsv(BASE);
    expect(csv).toContain('Résilience aux identifiants,Non mesurée (aucune page de connexion configurée sur les simulations reçues)');
  });

  it('escapes CSV special characters', () => {
    const csv = buildRiskExportCsv({ ...BASE, executiveSummary: 'Risque "modéré", à surveiller' });
    expect(csv).toContain('"Risque ""modéré"", à surveiller"');
  });
});
