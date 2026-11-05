import { csvCell } from '../common/csv';
import type { RiskLevel } from './engine';
import { RISK_LEVEL_LABELS } from './engine';

// Pure, framework-free on purpose (same split as engine/ — unit-testable under Jest without a
// NestJS/DB mock). Takes exactly the subset of RiskQueryService.getOverview()'s loosely-typed
// payload this export actually reads, never the whole thing, so a field this never looks at can
// change shape without silently breaking the export.
export interface RiskExportOverview {
  scope: 'ORGANIZATION' | 'GROUP';
  period: string;
  suppressed?: boolean;
  /** The organisation's confidentiality threshold (absent in old payloads: the historical 5). */
  minGroupSize?: number;
  model: { name: string };
  calculatedAt: string | Date | null;
  executiveSummary: string;
  hero: {
    score: number | null;
    riskLevel: RiskLevel | null;
    riskLevelLabel: string | null;
    confidence: number;
    users: number;
    measured: number;
  } | null;
  kpis: {
    humanRisk: { value: number | null; delta: number | null };
    reportingRate: { value: number | null; delta: number | null };
    trainingEffectiveness: { averageReduction: number; measured: number } | null;
    coverage: { value: number | null; delta: number | null };
  } | null;
  dimensions: Array<{ key: string; label: string; value: number | null; configDependent?: boolean }> | null;
  distribution: { counts: Record<string, number>; percent: Record<string, number> } | null;
  series: Array<{ date: string | Date; score: number | null; confidence: number }>;
  topRiskDrivers: Array<{ label: string; impact: number }>;
  positiveSignals: Array<{ label: string; impact: number }>;
}

const RISK_LEVELS: RiskLevel[] = ['VERY_LOW', 'LOW', 'MODERATE', 'HIGH', 'VERY_HIGH'];
const PERIOD_LABELS: Record<string, string> = { '30d': '30 jours', '90d': '90 jours', '180d': '180 jours', '1y': '1 an' };

function formatDate(value: string | Date | null): string {
  if (!value) return 'N/A';
  const date = typeof value === 'string' ? new Date(value) : value;
  return Number.isNaN(date.getTime()) ? 'N/A' : date.toLocaleDateString('fr-FR', { day: '2-digit', month: 'long', year: 'numeric' });
}


/**
 * Exactly what RiskDashboard.tsx renders — hero, KPIs, dimensions, distribution, trend, drivers —
 * and nothing it doesn't: no named employees (the dashboard itself never shows any; `attentionEmployees`
 * is deliberately never passed in here), no recommendations (a separate page, Action Center, not this
 * view). The confidentiality threshold needs no separate handling here: `overview.suppressed` and the
 * NO_DATA case are the exact same flags the dashboard already uses to decide whether to render numbers
 * at all, read straight from the already-computed, already-gated payload — so this can never show a
 * group the dashboard itself would hide.
 */
export function buildRiskExportCsv(overview: RiskExportOverview): string {
  const lines: string[] = [];
  const row = (...cells: Array<string | number>) => lines.push(cells.map((cell) => csvCell(cell)).join(','));

  row('Rapport Risque Humain');
  row('Portée', overview.scope === 'GROUP' ? 'Groupe' : 'Organisation');
  row('Période', PERIOD_LABELS[overview.period] ?? overview.period);
  row('Modèle', overview.model.name);
  row('Calculé le', formatDate(overview.calculatedAt));
  lines.push('');

  if (overview.suppressed) {
    row('Détail non disponible', `Groupe de moins de ${overview.minGroupSize ?? 5} employés mesurés — non affiché, pour protéger la confidentialité des personnes.`);
    return lines.join('\n');
  }
  if (!overview.hero || overview.hero.score === null || !overview.kpis) {
    row('Détail non disponible', 'Pas encore assez de données pour estimer le risque humain sur cette période.');
    return lines.join('\n');
  }

  row('Synthèse', overview.executiveSummary);
  lines.push('');

  row('Indicateur', 'Valeur', 'Évolution sur 30 jours');
  row('Risque humain (/100)', overview.hero.score, overview.kpis.humanRisk.delta ?? '');
  row('Niveau de risque', overview.hero.riskLevelLabel ?? '', '');
  row('Confiance dans ce score (/100)', overview.hero.confidence, '');
  row('Personnes mesurées', `${overview.hero.measured} / ${overview.hero.users}`, '');
  row('Taux de signalement sur 90 jours (%)', overview.kpis.reportingRate.value ?? '', overview.kpis.reportingRate.delta ?? '');
  row('Réduction du risque après formation (points)', overview.kpis.trainingEffectiveness?.averageReduction ?? 'Pas encore mesurable', '');
  row('Couverture de mesure (%)', overview.kpis.coverage.value ?? '', overview.kpis.coverage.delta ?? '');
  lines.push('');

  row('Dimension', 'Score (/100)');
  for (const d of overview.dimensions ?? []) row(d.label, d.value ?? (d.configDependent ? 'Non mesurée (aucune page de connexion configurée sur les simulations reçues)' : 'Non mesurée'));
  lines.push('');

  row('Niveau de risque', 'Nombre de personnes', 'Pourcentage');
  for (const level of RISK_LEVELS) {
    const pct = overview.distribution?.percent[level];
    row(RISK_LEVEL_LABELS[level], overview.distribution?.counts[level] ?? 0, pct !== undefined ? `${pct}%` : '');
  }
  if (overview.distribution?.counts.unmeasured) row('Non mesurées', overview.distribution.counts.unmeasured, '');
  lines.push('');

  row('Date', 'Score (/100)', 'Confiance (/100)');
  for (const p of overview.series) row(formatDate(p.date), p.score ?? '', p.confidence);
  lines.push('');

  row('Ce qui pèse sur le risque', 'Impact (points)');
  if (overview.topRiskDrivers.length === 0) row('Aucun facteur de risque marquant', '');
  for (const d of overview.topRiskDrivers) row(d.label, Math.round(d.impact));
  lines.push('');

  row('Ce qui s’améliore', 'Impact (points)');
  if (overview.positiveSignals.length === 0) row('Pas encore de signal positif mesurable', '');
  for (const d of overview.positiveSignals) row(d.label, Math.round(d.impact));

  return lines.join('\n');
}
