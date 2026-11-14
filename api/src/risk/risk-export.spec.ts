import { buildRiskExportCsv, unavailableReason, type RiskExportOverview } from './risk-export';
import { buildBehaviorCards, buildCoverageBlock, buildEffectsBlock, buildMaturityBlock } from './risk-presentation';

const dims = { phishing: 40, credential: null, reporting: 60, trainingEngagement: 30, improvement: null };
const rates = { clickRate90: 0.2, reportRate90: 0.4, credentialRate90: null, trainingCompletionRate: 0.7 };
const measuredBy = { recognize: 8, credentials: 0, report: 8, learn: 6 };

const BASE: RiskExportOverview = {
  scope: 'ORGANIZATION',
  period: '90d',
  minGroupSize: 5,
  model: { name: 'Modèle HRM v1' },
  calculatedAt: '2026-10-01T00:00:00Z',
  executiveSummary: 'La maturité cyber humaine est « À pratiquer » (52/100).',
  maturity: buildMaturityBlock({ riskIndex: 48, previousRiskIndex: 55, confidence: 60, previousConfidence: 50, dataState: 'MEASURED' }),
  behaviors: buildBehaviorCards({ dimensions: dims, previousDimensions: null, previousReliable: false, currentReliable: true, rates, total: 10, measuredBy, minGroupSize: 5 }),
  coverage: buildCoverageBlock({ total: 10, measured: 8, measuredBy, minGroupSize: 5, confidence: 60, daysSinceLastExposure: 10 }),
  series: [
    { date: '2026-09-01T00:00:00Z', maturity: 45, confidence: 50 },
    { date: '2026-10-01T00:00:00Z', maturity: 52, confidence: 60 },
  ],
  actions: [{ title: 'Encourager le signalement', reason: '6 personnes sur 10 signalent rarement.', expectedOutcome: 'Davantage de signalements.', howToKnow: 'Le taux de signalement augmente.', affectedText: '6 personnes' }],
  effects: buildEffectsBlock({ measured: 6, improved: 5, averageReduction: 12, periodDays: 365, minGroupSize: 5 }),
};

describe('Rapport direction (CSV)', () => {
  it('shows nothing for an organisation or a group below the threshold, and says why', () => {
    for (const reason of ['TOO_FEW', 'COMPLEMENT'] as const) {
      const csv = buildRiskExportCsv({ ...BASE, suppressed: true, suppressedReason: reason, maturity: null, behaviors: null, coverage: null, series: [], actions: [], effects: null });
      expect(csv).toMatch(reason === 'TOO_FEW' ? /Données insuffisantes pour établir une mesure fiable/ : /Groupe non affiché/);
      expect(csv).not.toContain('Maturité (/100)');
      expect(csv).not.toContain('52');
    }
  });

  it('shows a clear message instead of numbers when there is no data yet', () => {
    const csv = buildRiskExportCsv({ ...BASE, maturity: null, behaviors: null, coverage: null });
    expect(csv).toContain('Pas encore assez de données');
    expect(csv).not.toContain('Comportement,Niveau');
  });

  it('carries the maturity, the four behaviours, the limits, the actions and the observed effects', () => {
    const csv = buildRiskExportCsv(BASE);
    expect(csv).toContain('Maturité (/100),52');
    expect(csv).toContain('Niveau,À pratiquer');
    expect(csv).toContain('Reconnaître les leurres,');
    expect(csv).toContain('Protéger ses identifiants,Pas encore mesuré');
    expect(csv).toContain('Signaler les menaces,');
    expect(csv).toContain('Se former et progresser,');
    expect(csv).toContain('Limites de la mesure');
    expect(csv).toContain('Encourager le signalement — 6 personnes');
    expect(csv).toContain('6 cas mesurés sur 365 jours');
    expect(csv).toContain('pas une preuve');
    expect(csv).toContain('Lecture,');
  });

  it('never carries a person: no name, e-mail or individual column, and no level held by a few people', () => {
    const csv = buildRiskExportCsv(BASE);
    expect(csv.toLowerCase()).not.toMatch(/e-?mail|prénom|nom de famille|@/);
    expect(csv).toContain('Rapport agrégé : il ne contient aucune donnée individuelle');
  });

  it('does not show an effect measured on fewer cases than the threshold', () => {
    const csv = buildRiskExportCsv({ ...BASE, effects: buildEffectsBlock({ measured: 3, improved: 3, averageReduction: 20, periodDays: 365, minGroupSize: 5 }) });
    expect(csv).toContain('Pas encore assez de cas mesurés');
    expect(csv).not.toContain('Évolution moyenne');
  });

  it('never states a count of people below the threshold', () => {
    const small = { recognize: 3, credentials: 0, report: 3, learn: 3 };
    const csv = buildRiskExportCsv({
      ...BASE,
      behaviors: buildBehaviorCards({ dimensions: dims, previousDimensions: null, previousReliable: false, currentReliable: true, rates, total: 10, measuredBy: small, minGroupSize: 5 }),
      coverage: buildCoverageBlock({ total: 10, measured: 8, measuredBy: small, minGroupSize: 5, confidence: 60, daysSinceLastExposure: 10 }),
    });
    expect(csv).toContain('Non affiché (seuil)');
    expect(csv).not.toMatch(/Reconnaître les leurres,[^\n]*,3,/);
  });

  it('escapes CSV special characters', () => {
    const csv = buildRiskExportCsv({ ...BASE, executiveSummary: 'Maturité "à pratiquer", à suivre' });
    expect(csv).toContain('"Maturité ""à pratiquer"", à suivre"');
  });

  it('explains why there is nothing to show, for the PDF as well', () => {
    expect(unavailableReason(BASE)).toBeNull();
    expect(unavailableReason({ ...BASE, suppressed: true, suppressedReason: 'TOO_FEW' })?.title).toMatch(/Données insuffisantes/);
    expect(unavailableReason({ ...BASE, maturity: null })?.title).toMatch(/Pas encore assez/);
  });
});
