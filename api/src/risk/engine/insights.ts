import { CURRENT_MODEL, levelForScore, type RiskModelConfig } from './config';
import { aggregateRisk } from './aggregation';
import type { AggregateRiskResult, BehavioralSignal, CoreRiskResult, DimensionKey, EmployeeRiskResult, RiskSeverity } from './types';

/**
 * Human Risk "insights": what to DO with the score. Everything here is a pure read of what the model already computed — none of it
 * changes a score, so HRM_V1 stays untouched and the history stays comparable. Parameters live in RISK_INSIGHTS_V1 (never scattered),
 * and every rule carries its written justification so it can be audited and explained on screen.
 *
 * Contents: risk COMBINATIONS (3 documented rules), ACTION PRIORITY (bounded factors → a band), the WHAT-IF helpers (a deterministic
 * re-run of the model on modified inputs) and the ATTRIBUTION of a score movement to the events that explain it.
 */
export const RISK_INSIGHTS_V1 = {
  version: 'INSIGHTS_V1',
  combinations: {
    /** Entering credentials on a simulated login page (the heaviest signal of the model), and more than one interaction over 90 days. */
    repeatedCredential: { minCredential90: 1, minInteractions90: 2, minConfidence: 40 },
    /** Interacts with lures AND rarely reports: nobody would alert the others. Thresholds reuse HRM_V1.recommendation. */
    interactionWithoutReporting: { minExposures90: 3, minConfidence: 40 },
    /** A recent failure with no training completed since. */
    noRemediation: { failureWindowDays: 90 },
  },
  /** Bounded factors in [0,1]; a floor keeps one weak factor from cancelling the others (an important issue on a small population stays visible). */
  actionPriority: {
    severity: { LOW: 0.25, MEDIUM: 0.5, HIGH: 0.75, CRITICAL: 1 } as Record<RiskSeverity, number>,
    floors: { impact: 0.4, confidence: 0.5, reach: 0.3 },
    /** Minimum score of each band (0-100). */
    bands: { CRITICAL: 60, HIGH: 40, MEDIUM: 22 },
  },
  simulator: {
    /** A "train these people" estimate is only made from at least this many MEASURED interventions of the organisation. */
    minMeasuredInterventions: 5,
  },
  attribution: { minDelta: 3, maxItems: 5, maxEventsPerItem: 3 },
} as const;

export type InsightsConfig = typeof RISK_INSIGHTS_V1;

// ---------------------------------------------------------------------------------------------
// Combinations
// ---------------------------------------------------------------------------------------------

export type CombinationCode = 'REPEATED_CREDENTIAL_EXPOSURE' | 'INTERACTION_WITHOUT_REPORTING' | 'NO_REMEDIATION_AFTER_FAILURE';

export interface RiskCombination {
  code: CombinationCode;
  title: string;
  severity: RiskSeverity;
  /** The numbers that triggered it. */
  why: string;
}

/** The written basis of each combination, shown in "How is this calculated?" — a rule without a justification does not ship. */
export const COMBINATION_CATALOG: Record<CombinationCode, { title: string; severity: RiskSeverity; justification: string; data: string; limit: string; action: string }> = {
  REPEATED_CREDENTIAL_EXPOSURE: {
    title: 'Identifiants exposés de façon répétée',
    severity: 'HIGH',
    justification: 'Saisir ses identifiants sur une fausse page de connexion est le comportement le plus lourd du modèle (poids 45 contre 25 pour un clic). Quand il s’ajoute à d’autres interactions sur 90 jours, ce n’est plus un accident isolé : la même personne serait vulnérable à une vraie attaque de collecte d’identifiants.',
    data: 'Simulations de phishing avec page de connexion : saisies et interactions sur 90 jours, avec une confiance d’au moins 40 %.',
    limit: 'Ne dit rien de la sécurité réelle du compte (MFA, mot de passe) : ces données ne sont pas collectées.',
    action: 'Formation ciblée sur les pages de connexion.',
  },
  INTERACTION_WITHOUT_REPORTING: {
    title: 'Interactions sans signalement',
    severity: 'MEDIUM',
    justification: 'Une personne qui interagit avec des leurres et ne signale presque jamais laisse l’organisation sans alerte : une attaque réelle passerait inaperçue tant qu’aucun collègue ne la voit.',
    data: 'Dimensions « phishing » et « signalement » du modèle sur au moins 3 simulations reçues sur 90 jours.',
    limit: 'Le signalement mesuré est celui des simulations ; les vrais signalements ne sont pas encore pris en compte par le score.',
    action: 'Micro-formation sur le réflexe de signalement.',
  },
  NO_REMEDIATION_AFTER_FAILURE: {
    title: 'Aucune formation terminée depuis la dernière interaction',
    severity: 'MEDIUM',
    justification: 'L’efficacité du dispositif se joue après l’échec : sans formation terminée depuis, l’organisation n’a pas encore agi sur ce comportement (et ne pourra pas mesurer d’amélioration au prochain test).',
    data: 'Dernière interaction sur 90 jours et date de la dernière formation terminée.',
    limit: 'Une formation terminée n’est pas la preuve d’un changement de comportement : c’est le retest suivant qui le mesure.',
    action: 'Assigner ou relancer une formation.',
  },
};

type CombinationInput = Pick<CoreRiskResult, 'score' | 'confidence' | 'dimensions' | 'features'>;

export function detectCombinations(input: CombinationInput, model: RiskModelConfig = CURRENT_MODEL, insights: InsightsConfig = RISK_INSIGHTS_V1): RiskCombination[] {
  if (input.score === null) return [];
  const f = input.features;
  const out: RiskCombination[] = [];
  const make = (code: CombinationCode, why: string): RiskCombination => ({ code, title: COMBINATION_CATALOG[code].title, severity: COMBINATION_CATALOG[code].severity, why });

  const c1 = insights.combinations.repeatedCredential;
  if (input.confidence >= c1.minConfidence && f.credential90 >= c1.minCredential90 && f.clicks90 >= c1.minInteractions90) {
    out.push(make('REPEATED_CREDENTIAL_EXPOSURE', `${f.credential90} saisie(s) sur une page de connexion simulée et ${f.clicks90} interactions sur ${f.exposures90} simulation(s), sur 90 jours.`));
  }

  const c2 = insights.combinations.interactionWithoutReporting;
  const phishing = input.dimensions.phishing;
  const reporting = input.dimensions.reporting;
  if (
    input.confidence >= c2.minConfidence && f.exposures90 >= c2.minExposures90 && phishing !== null && reporting !== null &&
    phishing >= model.recommendation.highDimension && reporting >= model.recommendation.lowReportingDimension
  ) {
    out.push(make('INTERACTION_WITHOUT_REPORTING', `Phishing ${phishing}/100 et signalement ${reporting}/100 (${f.reported90} signalement(s) sur ${f.exposures90} simulations, 90 jours).`));
  }

  const c3 = insights.combinations.noRemediation;
  const sinceFailure = f.daysSinceLastFailure;
  if (sinceFailure !== null && sinceFailure <= c3.failureWindowDays && (f.daysSinceLastTrainingCompleted === null || f.daysSinceLastTrainingCompleted > sinceFailure)) {
    out.push(make('NO_REMEDIATION_AFTER_FAILURE', `Dernière interaction il y a ${sinceFailure} jour(s) ; ${f.pendingTrainings > 0 ? `${f.pendingTrainings} formation(s) assignée(s) non terminée(s).` : 'aucune formation terminée depuis.'}`));
  }
  return out;
}

// ---------------------------------------------------------------------------------------------
// Action priority
// ---------------------------------------------------------------------------------------------

export type PriorityBand = 'CRITICAL' | 'HIGH' | 'MEDIUM' | 'LOW';

export interface ActionCandidate {
  severity: RiskSeverity;
  /** How much of the score is at stake, 0..1 (e.g. the mean dimension value of the people concerned / 100). */
  impact: number;
  /** Mean confidence of the concerned people's scores, 0..100. */
  confidence: number;
  /** People concerned, and the population they are counted against. */
  affected: number;
  population: number;
}

export interface ActionPriority {
  score: number;
  band: PriorityBand;
  factors: { severity: number; impact: number; confidence: number; reach: number };
}

const unit = (value: number) => (Number.isFinite(value) ? Math.min(1, Math.max(0, value)) : 0);

/**
 * priority = 100 × severity × (floorᵢ + (1−floorᵢ)·impact) × (floor꜀ + (1−floor꜀)·confidence) × (floorᵣ + (1−floorᵣ)·reach)
 * with reach = ln(1 + affected) / ln(1 + population): 1 person out of 1000 is not ignored (log), but 100 people weigh far more than 1.
 * Every factor is bounded, so the result is bounded, monotonic in each input, and never a surprise product of unbounded numbers.
 */
export function actionPriority(candidate: ActionCandidate, insights: InsightsConfig = RISK_INSIGHTS_V1): ActionPriority {
  const cfg = insights.actionPriority;
  const severity = cfg.severity[candidate.severity] ?? cfg.severity.LOW;
  const impact = unit(candidate.impact);
  const confidence = unit(candidate.confidence / 100);
  const reach = candidate.affected <= 0 || candidate.population <= 0 ? 0 : unit(Math.log(1 + candidate.affected) / Math.log(1 + Math.max(candidate.population, candidate.affected)));
  const withFloor = (floor: number, value: number) => floor + (1 - floor) * value;
  const raw = 100 * severity * withFloor(cfg.floors.impact, impact) * withFloor(cfg.floors.confidence, confidence) * withFloor(cfg.floors.reach, reach);
  const score = Math.round(raw);
  const band: PriorityBand = score >= cfg.bands.CRITICAL ? 'CRITICAL' : score >= cfg.bands.HIGH ? 'HIGH' : score >= cfg.bands.MEDIUM ? 'MEDIUM' : 'LOW';
  return { score, band, factors: { severity, impact, confidence, reach } };
}

// ---------------------------------------------------------------------------------------------
// Action Center: how each rule of the recommendation engine weighs, and how it reads at population level
// ---------------------------------------------------------------------------------------------

export type ImpactBasis = { kind: 'DIMENSION'; dimension: DimensionKey } | { kind: 'FIXED'; value: number };

/**
 * Severity and impact basis of every recommendation rule and combination. `certain` = the finding is about the ABSENCE of data
 * (which we know for sure), so the confidence factor does not penalise it.
 */
export const ACTION_PROFILES: Record<string, { severity: RiskSeverity; impact: ImpactBasis; certain?: boolean }> = {
  HIGH_CREDENTIAL_RISK: { severity: 'HIGH', impact: { kind: 'DIMENSION', dimension: 'credential' } },
  REPEATED_PHISHING_FAILURE: { severity: 'HIGH', impact: { kind: 'DIMENSION', dimension: 'phishing' } },
  LOW_REPORTING_RATE: { severity: 'MEDIUM', impact: { kind: 'DIMENSION', dimension: 'reporting' } },
  TRAINING_NOT_COMPLETED: { severity: 'MEDIUM', impact: { kind: 'DIMENSION', dimension: 'trainingEngagement' } },
  NO_RECENT_DATA: { severity: 'MEDIUM', impact: { kind: 'FIXED', value: 0.5 }, certain: true },
  EXPAND_MEASUREMENT: { severity: 'MEDIUM', impact: { kind: 'FIXED', value: 0.5 }, certain: true },
  // From the data-breach monitoring (an external FACT: certain, and not part of the HRM score).
  BREACHED_ACCOUNTS: { severity: 'HIGH', impact: { kind: 'FIXED', value: 0.6 }, certain: true },
  GOOD_PROGRESS: { severity: 'LOW', impact: { kind: 'FIXED', value: 0.1 } },
  SUCCESSFUL_RETEST: { severity: 'LOW', impact: { kind: 'FIXED', value: 0.1 } },
  REPEATED_CREDENTIAL_EXPOSURE: { severity: COMBINATION_CATALOG.REPEATED_CREDENTIAL_EXPOSURE.severity, impact: { kind: 'DIMENSION', dimension: 'credential' } },
  INTERACTION_WITHOUT_REPORTING: { severity: COMBINATION_CATALOG.INTERACTION_WITHOUT_REPORTING.severity, impact: { kind: 'DIMENSION', dimension: 'phishing' } },
  NO_REMEDIATION_AFTER_FAILURE: { severity: COMBINATION_CATALOG.NO_REMEDIATION_AFTER_FAILURE.severity, impact: { kind: 'DIMENSION', dimension: 'phishing' } },
};

/** 0..1: how much of the score is at stake for this person and this finding (a dimension's own value, or a documented constant). */
export function impactFor(code: string, dimensions: CoreRiskResult['dimensions']): number {
  const profile = ACTION_PROFILES[code];
  if (!profile) return 0.5;
  if (profile.impact.kind === 'FIXED') return profile.impact.value;
  const value = dimensions[profile.impact.dimension];
  return value === null ? 0.5 : unit(value / 100);
}

/** Population wording of a finding, built only from the counts and the configured thresholds (no invented figure). */
export function populationReason(code: string, affected: number, population: number, model: RiskModelConfig = CURRENT_MODEL): string {
  const n = `${affected} personne${affected > 1 ? 's' : ''}`;
  // The verb agrees with the count: « 1 personne a », « 3 personnes ont ».
  const many = affected > 1;
  const have = many ? 'ont' : 'a';
  const r = model.recommendation;
  switch (code) {
    case 'NO_RECENT_DATA': return `${n} sur ${population} ${many ? 'n’ont' : 'n’a'} reçu aucune simulation, ou aucune depuis plus de ${r.staleDataDays} jours.`;
    case 'HIGH_CREDENTIAL_RISK': return `${n} ${have} une dimension « identifiants » d’au moins ${r.highDimension}/100.`;
    case 'LOW_REPORTING_RATE': return `${n} ${many ? 'signalent' : 'signale'} rarement (dimension « signalement » d’au moins ${r.lowReportingDimension}/100 sur au moins 3 simulations).`;
    case 'REPEATED_PHISHING_FAILURE': return `${n} ${have} interagi au moins 2 fois avec des simulations de phishing sur 90 jours.`;
    case 'TRAINING_NOT_COMPLETED': return `${n} ${have} des formations assignées qui ne sont pas terminées.`;
    case 'GOOD_PROGRESS': return `${n} ${have} un risque en baisse, avec un niveau de confiance d’au moins ${r.goodProgressMinConfidence} %.`;
    case 'SUCCESSFUL_RETEST': return `${n} ${have} réussi un retest après une formation.`;
    default: return `${n} concernée${affected > 1 ? 's' : ''}.`;
  }
}

/** The "How is this calculated?" payload for the insights: combinations with their justification, the priority formula and the bands. */
export function explainInsights(insights: InsightsConfig = RISK_INSIGHTS_V1) {
  const cfg = insights.actionPriority;
  return {
    version: insights.version,
    combinations: (Object.keys(COMBINATION_CATALOG) as CombinationCode[]).map((code) => ({ code, ...COMBINATION_CATALOG[code] })),
    priority: {
      formula: 'priorité = 100 × gravité × impact × confiance × portée, chaque facteur borné entre 0 et 1',
      factors: [
        { key: 'severity', text: 'Gravité de la règle : faible 0,25 · moyenne 0,5 · élevée 0,75 · critique 1.' },
        { key: 'impact', text: 'Part du score en jeu : la valeur de la dimension concernée chez les personnes touchées.' },
        { key: 'confidence', text: 'Confiance moyenne des scores concernés (sans pénalité quand le constat est une absence de données).' },
        { key: 'reach', text: 'Portée : ln(1 + personnes concernées) ÷ ln(1 + population). Une personne compte, cent comptent bien plus.' },
      ],
      floors: cfg.floors,
      bands: [
        { band: 'CRITICAL', from: cfg.bands.CRITICAL },
        { band: 'HIGH', from: cfg.bands.HIGH },
        { band: 'MEDIUM', from: cfg.bands.MEDIUM },
        { band: 'LOW', from: 0 },
      ],
    },
    simulator: {
      text: 'Le simulateur relance le modèle sur des données modifiées. Il calcule ce que le modèle sait calculer (engagement en formation) ; l’effet d’une formation sur le comportement n’est estimé qu’à partir des réductions mesurées chez vous, et seulement si elles sont assez nombreuses.',
      minMeasuredInterventions: insights.simulator.minMeasuredInterventions,
    },
  };
}

// ---------------------------------------------------------------------------------------------
// What-if (a deterministic re-run of the model on modified inputs — never a promise)
// ---------------------------------------------------------------------------------------------

/**
 * The assignments still open become completed "now". Marked `hypothetical`: it exists only inside the simulation. The model then
 * recomputes what it can really compute from this (engagement + completion credit); it cannot know whether behaviour will change.
 */
export function withPendingTrainingsCompleted(signals: BehavioralSignal[], at: Date, model: RiskModelConfig = CURRENT_MODEL): BehavioralSignal[] {
  const completed = new Set(signals.filter((s) => s.eventType === 'TRAINING_COMPLETED' && s.assignmentId).map((s) => s.assignmentId!));
  const weight = model.weights.TRAINING_COMPLETED;
  const added: BehavioralSignal[] = [];
  for (const signal of signals) {
    if (signal.eventType !== 'TRAINING_ASSIGNED' || !signal.assignmentId || completed.has(signal.assignmentId)) continue;
    completed.add(signal.assignmentId);
    added.push({
      organizationId: signal.organizationId,
      employeeId: signal.employeeId,
      campaignId: signal.campaignId,
      eventId: `${signal.assignmentId}:hypothetical-completed`,
      assignmentId: signal.assignmentId,
      eventType: 'TRAINING_COMPLETED',
      category: weight.category,
      weight: weight.baseWeight,
      severity: weight.defaultSeverity,
      occurredAt: at,
      source: 'SIMULATION_SCENARIO',
      metadata: { hypothetical: true },
    });
  }
  return [...signals, ...added];
}

/** Lowers a person's score by an OBSERVED average reduction (never below 0), keeping everything else of the result as it was. */
export function withMeasuredReduction(result: EmployeeRiskResult, reduction: number, model: RiskModelConfig = CURRENT_MODEL): EmployeeRiskResult {
  if (result.score === null || reduction <= 0) return result;
  const score = Math.max(0, Math.round(result.score - reduction));
  return { ...result, score, riskLevel: levelForScore(score, model) };
}

export interface SimulationOutcome {
  before: number | null;
  after: number | null;
  /** after − before, in points (negative = risk reduced). null when either side cannot be computed. */
  change: number | null;
  confidence: number;
  dataState: AggregateRiskResult['dataState'];
}

/** Organisation score before/after, through the SAME aggregator as the real score (tail, confidence weights, suppression included). */
export function simulateOrganization(current: EmployeeRiskResult[], replacements: Map<string, EmployeeRiskResult>, model: RiskModelConfig = CURRENT_MODEL): SimulationOutcome {
  const before = aggregateRisk(current, 'ORGANIZATION', model);
  const after = aggregateRisk(current.map((r) => replacements.get(r.employeeId) ?? r), 'ORGANIZATION', model);
  return {
    before: before.score,
    after: after.score,
    change: before.score !== null && after.score !== null ? after.score - before.score : null,
    confidence: after.confidence,
    dataState: after.dataState,
  };
}

// ---------------------------------------------------------------------------------------------
// Attribution: which events explain a movement of the curve
// ---------------------------------------------------------------------------------------------

export interface SeriesPoint {
  date: string;
  score: number | null;
}
export interface DatedEvent {
  at: Date;
  kind: string;
  label: string;
  /** true when the event lowers risk (report, training…). */
  positive: boolean;
}
export interface ScoreMovement {
  from: string;
  to: string;
  fromScore: number;
  toScore: number;
  delta: number;
  /** Events that happened between the two snapshots; empty = the movement comes from time alone (older events weigh less). */
  events: DatedEvent[];
  cause: 'EVENTS' | 'TIME_DECAY';
}

const day = (date: Date) => date.toISOString().slice(0, 10);

/**
 * Attaches to each significant step of a person's (or the organisation's) curve the events dated within it. It states a CORRELATION
 * in time, not a causal weight — and says so when nothing happened ("TIME_DECAY": the score moved because old events lose weight).
 */
export function attributeMovements(series: SeriesPoint[], events: DatedEvent[], insights: InsightsConfig = RISK_INSIGHTS_V1): ScoreMovement[] {
  const points = series.filter((p): p is { date: string; score: number } => p.score !== null).sort((a, b) => a.date.localeCompare(b.date));
  const cfg = insights.attribution;
  const movements: ScoreMovement[] = [];
  for (let i = 1; i < points.length; i += 1) {
    const from = points[i - 1];
    const to = points[i];
    const delta = to.score - from.score;
    if (Math.abs(delta) < cfg.minDelta) continue;
    const inside = events.filter((e) => day(e.at) > from.date && day(e.at) <= to.date).sort((a, b) => b.at.getTime() - a.at.getTime());
    // Prefer the events that move the score in the observed direction, then the most recent.
    const agrees = (e: DatedEvent) => (e.positive === delta < 0 ? 1 : 0);
    const aligned = [...inside].sort((x, y) => agrees(y) - agrees(x) || y.at.getTime() - x.at.getTime());
    movements.push({ from: from.date, to: to.date, fromScore: from.score, toScore: to.score, delta, events: aligned.slice(0, cfg.maxEventsPerItem), cause: inside.length > 0 ? 'EVENTS' : 'TIME_DECAY' });
  }
  return movements.sort((a, b) => Math.abs(b.delta) - Math.abs(a.delta)).slice(0, cfg.maxItems);
}
