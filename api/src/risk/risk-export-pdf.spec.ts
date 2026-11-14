import { renderRiskReport, riskReportFileName } from './risk-export-render';
import { buildBehaviorCards, buildCoverageBlock, buildEffectsBlock, buildMaturityBlock } from './risk-presentation';
import type { RiskExportOverview } from './risk-export';

const dims = { phishing: 23, credential: 16, reporting: 71, trainingEngagement: null, improvement: null };
const rates = { clickRate90: 0.2, reportRate90: 0.24, credentialRate90: 0.02, trainingCompletionRate: null };
const measuredBy = { recognize: 36, credentials: 36, report: 36, learn: 0 };

const overview = (over: Partial<RiskExportOverview> = {}): RiskExportOverview => ({
  scope: 'ORGANIZATION', period: '90d', minGroupSize: 5, model: { name: 'Modèle HRM v1' }, calculatedAt: '2026-11-14T00:00:00Z',
  executiveSummary: 'La maturité cyber humaine est « À pratiquer » (69/100). Point fort : « Protéger ses identifiants ». À renforcer en priorité : « Signaler les menaces ».',
  maturity: buildMaturityBlock({ riskIndex: 31, previousRiskIndex: 36, confidence: 60, previousConfidence: 50, dataState: 'MEASURED' }),
  behaviors: buildBehaviorCards({ dimensions: dims, previousDimensions: null, previousReliable: false, currentReliable: true, rates, total: 36, measuredBy, minGroupSize: 5 }),
  coverage: buildCoverageBlock({ total: 36, measured: 36, measuredBy, minGroupSize: 5, confidence: 60, daysSinceLastExposure: 3 }),
  series: [{ date: '2026-09-01T00:00:00Z', maturity: 64, confidence: 50 }, { date: '2026-10-01T00:00:00Z', maturity: 66, confidence: 55 }, { date: '2026-11-14T00:00:00Z', maturity: 69, confidence: 60 }],
  actions: [{ title: 'Encourager le signalement', reason: '16 personnes signalent rarement : note de risque « signalement » d’au moins 70/100 (soit une maîtrise d’au plus 30/100), sur au moins 3 simulations.', expectedOutcome: 'Davantage de signalements, donc une détection plus rapide des vraies menaces.', howToKnow: 'Le taux de signalement des prochaines simulations augmente.', affectedText: '16 personnes' }],
  effects: buildEffectsBlock({ measured: 2, improved: 1, averageReduction: 5, periodDays: 365, minGroupSize: 5 }),
  ...over,
});
const pagesOf = (pdf: Buffer) => (pdf.toString('latin1').match(/\/Type \/Page\b(?!s)/g) ?? []).length;
const service = { generate: renderRiskReport, fileName: riskReportFileName };

describe('Rapport direction (PDF) — same visual system as the simulation reports', () => {
  it('renders a short, genuine PDF with the shared fonts (not the built-in Helvetica of the old document)', async () => {
    const pdf = await service.generate(overview(), 'Delmas Ingénierie');
    expect(pdf.subarray(0, 5).toString()).toBe('%PDF-');
    expect(pagesOf(pdf)).toBeLessThanOrEqual(3);
    const raw = pdf.toString('latin1');
    expect(raw).toContain('Geist');
    expect(raw).not.toContain('Helvetica');
  });

  it('renders every unavailable state without a figure: suppressed group, too few people, no data', async () => {
    for (const o of [
      overview({ suppressed: true, suppressedReason: 'TOO_FEW', maturity: null, behaviors: null, coverage: null, series: [], actions: [], effects: null }),
      overview({ suppressed: true, suppressedReason: 'COMPLEMENT', maturity: null, behaviors: null, coverage: null, series: [], actions: [], effects: null }),
      overview({ maturity: null, behaviors: null, coverage: null }),
    ]) {
      const pdf = await service.generate(o, 'Delmas Ingénierie');
      expect(pdf.subarray(0, 5).toString()).toBe('%PDF-');
      expect(pagesOf(pdf)).toBeLessThanOrEqual(2);
    }
  });

  it('names the file for a person to recognise it, ASCII, group or organisation, with no identifier', () => {
    expect(service.fileName(overview(), 'Société d’Études Lefèvre')).toMatch(/^rapport-direction-societe-detudes-lefevre-\d{4}-\d{2}-\d{2}\.pdf$/);
    expect(service.fileName(overview({ scope: 'GROUP', groupName: 'Bureau d’études « R&D »' }), 'Acme')).toContain('-groupe-bureau-detudes-r-d-');
  });
});
