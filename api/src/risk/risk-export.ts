import { csvCell } from '../common/csv';
import type { BehaviorCard, CoverageBlock, EffectsBlock, MaturityBlock } from './risk-presentation';

// Pure, framework-free on purpose (same split as engine/ — unit-testable under Jest without a NestJS/DB mock). Takes exactly the subset of
// RiskQueryService.getOverview() and RiskInsightsService.actionCenter() this report reads, never the whole payload.
//
// « Rapport direction »: the whole organisation (or one group) in aggregate — the maturity, the four behaviours, the evolution, the limits of the measure, the
// first actions and the effects observed so far. It NEVER carries a person: no name, no e-mail, no individual score. What the dashboard hides (too few measured
// people, a group that could be rebuilt by difference) is already absent from the payload: this module only reads it, so it can never show more than the screen.

export interface RiskExportAction {
  title: string;
  reason: string;
  expectedOutcome: string;
  howToKnow: string;
  /** Already protected: null when the count would single people out. */
  affectedText: string | null;
}

export interface RiskExportOverview {
  scope: 'ORGANIZATION' | 'GROUP';
  period: string;
  suppressed?: boolean;
  suppressedReason?: 'TOO_FEW' | 'COMPLEMENT' | null;
  /** The organisation's confidentiality threshold. */
  minGroupSize?: number;
  model: { name: string };
  calculatedAt: string | Date | null;
  executiveSummary: string;
  maturity: MaturityBlock | null;
  behaviors: BehaviorCard[] | null;
  coverage: CoverageBlock | null;
  series: Array<{ date: string | Date; maturity: number | null; confidence: number }>;
  /** The three first actions of the action centre (aggregate wording only). */
  actions?: RiskExportAction[];
  effects?: EffectsBlock | null;
  /** Name of the group when the report is about one. */
  groupName?: string | null;
}

export const PERIOD_LABELS: Record<string, string> = { '30d': '30 jours', '90d': '90 jours', '180d': '180 jours', '1y': '1 an' };

export const METHOD_NOTE = 'Lecture : la maturité va de 0 à 100 (plus elle est élevée, mieux c’est). Elle vaut 100 moins l’indice de risque du modèle. Solide à partir de 75, À pratiquer de 50 à 74, À renforcer en dessous de 50. Les mêmes seuils s’appliquent à chaque comportement.';
export const PRIVACY_NOTE = 'Rapport agrégé : il ne contient aucune donnée individuelle. Aucune valeur n’est affichée pour moins de personnes mesurées que le seuil de confidentialité de l’organisation.';

export function formatDate(value: string | Date | null): string {
  if (!value) return 'N/A';
  const date = typeof value === 'string' ? new Date(value) : value;
  return Number.isNaN(date.getTime()) ? 'N/A' : date.toLocaleDateString('fr-FR', { day: '2-digit', month: 'long', year: 'numeric' });
}

/** Why there is nothing to show, in words — or null when there is something. */
export function unavailableReason(overview: RiskExportOverview): { title: string; text: string } | null {
  if (overview.suppressed) {
    return overview.suppressedReason === 'COMPLEMENT'
      ? { title: 'Groupe non affiché', text: 'Avec les autres chiffres visibles, ce groupe permettrait de retrouver les résultats d’un petit nombre de personnes : il n’est pas affiché.' }
      : { title: 'Données insuffisantes pour établir une mesure fiable', text: `Moins de ${overview.minGroupSize ?? 5} personnes mesurées : rien n’est affiché pour ne pas désigner quelqu’un.` };
  }
  if (!overview.maturity) return { title: 'Pas encore assez de données', text: 'Aucune maturité n’est affichée tant qu’aucune simulation n’a été mesurée sur cette période.' };
  return null;
}

const evolutionText = (m: MaturityBlock) => (m.change === null ? m.evolutionLabel : `${m.evolutionLabel} (${m.change > 0 ? '+' : ''}${m.change} points)`);

export function buildRiskExportCsv(overview: RiskExportOverview): string {
  const lines: string[] = [];
  const row = (...cells: Array<string | number>) => lines.push(cells.map((cell) => csvCell(cell)).join(','));

  row('Rapport direction — Maturité cyber humaine');
  row('Portée', overview.scope === 'GROUP' ? `Groupe${overview.groupName ? ` : ${overview.groupName}` : ''}` : 'Organisation');
  row('Période', PERIOD_LABELS[overview.period] ?? overview.period);
  row('Modèle', overview.model.name);
  row('Calculé le', formatDate(overview.calculatedAt));
  lines.push('');

  const unavailable = unavailableReason(overview);
  if (unavailable) {
    row(unavailable.title, unavailable.text);
    return lines.join('\n');
  }
  const maturity = overview.maturity!;

  row('Synthèse', overview.executiveSummary);
  lines.push('');

  row('Indicateur', 'Valeur');
  row('Maturité (/100)', maturity.value);
  row('Niveau', maturity.bandLabel);
  row('Évolution sur la période', evolutionText(maturity));
  row('Fiabilité de la mesure', maturity.reliability.label);
  if (overview.coverage) row('Personnes mesurées', overview.coverage.measured === null ? `Moins de ${overview.minGroupSize ?? 5}` : `${overview.coverage.measured} / ${overview.coverage.total}`);
  lines.push('');

  row('Comportement', 'Niveau', 'Maîtrise (/100)', 'Évolution', 'Personnes mesurées', 'Constat');
  for (const b of overview.behaviors ?? []) {
    row(b.label, b.bandLabel, b.mastery ?? '', b.evolutionLabel, b.coverage.measured === null ? 'Non affiché (seuil)' : b.coverage.measured, b.finding);
  }
  lines.push('');

  row('Date', 'Maturité (/100)', 'Fiabilité (/100)');
  for (const p of overview.series) row(formatDate(p.date), p.maturity ?? '', p.confidence);
  lines.push('');

  row('Limites de la mesure');
  for (const limit of overview.coverage?.limits ?? []) row(limit);
  lines.push('');

  row('Actions recommandées', 'Pourquoi', 'Effet attendu (non garanti)', 'Comment le vérifier');
  if (!overview.actions?.length) row('Aucune action prioritaire pour le moment.');
  for (const a of overview.actions ?? []) row(`${a.title}${a.affectedText ? ` — ${a.affectedText}` : ''}`, a.reason, a.expectedOutcome, a.howToKnow);
  lines.push('');

  row('Effets observés après intervention');
  const effects = overview.effects;
  if (effects?.visible) {
    row(`${effects.cases} cas mesurés sur ${effects.periodDays} jours`, `Évolution moyenne : ${effects.averageChange !== null && effects.averageChange > 0 ? '+' : ''}${effects.averageChange} points de maturité`);
    row('Méthode', effects.method);
    row('Limites', effects.limits);
  } else {
    row('Pas encore assez de cas mesurés pour afficher un effet.');
  }
  lines.push('');

  row('Lecture', METHOD_NOTE);
  row('Confidentialité', PRIVACY_NOTE);
  return lines.join('\n');
}
