import { CURRENT_MODEL, type RiskModelConfig } from './config';
import type { AggregateRiskResult, DataState, DimensionScores, EmployeeRiskResult, Recommendation, RecommendationScope, RiskTrend } from './types';

export interface RecommendationContext {
  scope: RecommendationScope;
  score: number | null;
  confidence: number;
  dataState: DataState;
  trend: RiskTrend;
  trendChange: number | null;
  dimensions: DimensionScores;
  totalEmployees: number;
  measuredEmployees: number;
  coverage: number;
  exposures90: number;
  clickRate90: number | null;
  reportRate90: number | null;
  clicks90: number;
  pendingTrainings: number;
  retestSuccess: number;
  daysSinceLastExposure: number | null;
}

export function contextFromEmployee(r: EmployeeRiskResult): RecommendationContext {
  return {
    scope: 'EMPLOYEE',
    score: r.score,
    confidence: r.confidence,
    dataState: r.dataState,
    trend: r.trend,
    trendChange: r.trendChange,
    dimensions: r.dimensions,
    totalEmployees: 1,
    measuredEmployees: r.score === null ? 0 : 1,
    coverage: r.score === null ? 0 : 1,
    exposures90: r.features.exposures90,
    clickRate90: r.features.exposures90 ? r.features.clicks90 / r.features.exposures90 : null,
    reportRate90: r.features.exposures90 ? r.features.reported90 / r.features.exposures90 : null,
    clicks90: r.features.clicks90,
    pendingTrainings: r.features.pendingTrainings,
    retestSuccess: r.features.retestSuccess,
    daysSinceLastExposure: r.features.daysSinceLastExposure,
  };
}

export function contextFromAggregate(
  scope: 'ORGANIZATION' | 'GROUP',
  agg: AggregateRiskResult,
  members: EmployeeRiskResult[],
  trend: { trend: RiskTrend; change: number | null },
): RecommendationContext {
  const lastSeen = members.map((m) => m.features.daysSinceLastExposure).filter((d): d is number => d !== null);
  return {
    scope,
    score: agg.score,
    confidence: agg.confidence,
    dataState: agg.dataState,
    trend: trend.trend,
    trendChange: trend.change,
    dimensions: agg.dimensions,
    totalEmployees: agg.totalEmployees,
    measuredEmployees: agg.measuredEmployees,
    coverage: agg.coverage,
    exposures90: members.reduce((a, m) => a + m.features.exposures90, 0),
    clickRate90: agg.rates.clickRate90,
    reportRate90: agg.rates.reportRate90,
    clicks90: members.reduce((a, m) => a + m.features.clicks90, 0),
    pendingTrainings: members.reduce((a, m) => a + m.features.pendingTrainings, 0),
    retestSuccess: members.reduce((a, m) => a + m.features.retestSuccess, 0),
    daysSinceLastExposure: lastSeen.length ? Math.min(...lastSeen) : null,
  };
}

const pct = (value: number | null) => (value === null ? 'n/a' : `${Math.round(value * 100)} %`);

type Rule = (ctx: RecommendationContext, config: RiskModelConfig) => Recommendation | null;

const subject = (ctx: RecommendationContext) => (ctx.scope === 'EMPLOYEE' ? 'Cette personne' : ctx.scope === 'GROUP' ? 'Ce groupe' : 'Vos collaborateurs');

/** Findings about the QUALITY of the measure, not about a behaviour: they belong in the data-quality block, never in the ranking of actions. */
export const DATA_QUALITY_RULES: ReadonlySet<string> = new Set(['EXPAND_MEASUREMENT']);

const RULES: Rule[] = [
  // NO_RECENT_DATA — nothing (or nothing fresh) to base a decision on.
  (ctx, config) => {
    const stale = ctx.daysSinceLastExposure !== null && ctx.daysSinceLastExposure > config.recommendation.staleDataDays;
    if (ctx.dataState !== 'NO_DATA' && !stale) return null;
    return {
      ruleCode: 'NO_RECENT_DATA',
      scope: ctx.scope,
      title: ctx.dataState === 'NO_DATA' ? 'Lancer une première mesure' : 'Actualiser la mesure',
      description: 'Sans simulation récente, le risque observé ne peut pas être estimé de façon fiable.',
      reason: ctx.dataState === 'NO_DATA' ? 'Aucune simulation reçue sur la période.' : `Dernière simulation il y a ${ctx.daysSinceLastExposure} jours.`,
      priority: ctx.dataState === 'NO_DATA' ? 70 : 55,
      action: { type: 'SCHEDULE_ASSESSMENT', label: 'Planifier une campagne de mesure', href: '/campaigns/new' },
      expectedOutcome: 'Un score de risque fiable et à jour.',
    };
  },
  // EXPAND_MEASUREMENT — most of the population has never been measured.
  (ctx, config) => {
    if (ctx.scope === 'EMPLOYEE' || ctx.totalEmployees === 0 || ctx.dataState === 'NO_DATA' || ctx.coverage >= config.recommendation.lowCoverage) return null;
    return {
      ruleCode: 'EXPAND_MEASUREMENT',
      scope: ctx.scope,
      title: 'Élargir la couverture de mesure',
      description: 'Une partie importante des employés n’a encore jamais été testée.',
      reason: `${ctx.measuredEmployees} employé${ctx.measuredEmployees > 1 ? 's' : ''} mesuré${ctx.measuredEmployees > 1 ? 's' : ''} sur ${ctx.totalEmployees} (${pct(ctx.coverage)}).`,
      priority: 50,
      action: { type: 'LAUNCH_CAMPAIGN', label: 'Cibler les employés non mesurés', href: '/campaigns/new' },
      expectedOutcome: 'Une vision représentative du risque de l’organisation.',
    };
  },
  (ctx, config) => {
    const credential = ctx.dimensions.credential;
    if (credential === null || credential < config.recommendation.highDimension || ctx.confidence < config.confidence.lowBelow) return null;
    return {
      ruleCode: 'HIGH_CREDENTIAL_RISK',
      scope: ctx.scope,
      title: 'Renforcer la protection des identifiants',
      description: `${subject(ctx)} saisit ses identifiants sur des pages de connexion simulées plus souvent qu’attendu.`,
      reason: `Protéger ses identifiants : maîtrise ${100 - credential}/100 (fiabilité de la mesure ${ctx.confidence} %).`,
      priority: Math.round(60 + (credential - config.recommendation.highDimension) * 0.5),
      action: { type: 'CREATE_TRAINING', label: 'Assigner une formation sur les identifiants', href: '/formations' },
      expectedOutcome: 'Moins de saisies sur de fausses pages de connexion lors du prochain test.',
    };
  },
  (ctx, config) => {
    const reporting = ctx.dimensions.reporting;
    const minExposures = ctx.scope === 'EMPLOYEE' ? 3 : 10;
    if (reporting === null || reporting < config.recommendation.lowReportingDimension || ctx.exposures90 < minExposures) return null;
    return {
      ruleCode: 'LOW_REPORTING_RATE',
      scope: ctx.scope,
      title: 'Encourager le signalement',
      description: 'Le réflexe de signaler un message suspect est encore peu ancré.',
      reason: `Taux de signalement sur 90 jours : ${pct(ctx.reportRate90)} pour ${ctx.exposures90} simulation(s).`,
      priority: 55,
      action: { type: 'CREATE_TRAINING', label: 'Lancer une formation centrée sur le signalement', href: '/formations' },
      expectedOutcome: 'Davantage de signalements, donc une détection plus rapide des vraies menaces.',
    };
  },
  (ctx, config) => {
    const repeated = ctx.scope === 'EMPLOYEE' ? ctx.clicks90 >= 2 : (ctx.clickRate90 ?? 0) >= config.recommendation.highClickRate && ctx.exposures90 >= 10;
    if (!repeated) return null;
    return {
      ruleCode: 'REPEATED_PHISHING_FAILURE',
      scope: ctx.scope,
      title: 'Renforcer la reconnaissance du phishing',
      description: `Les interactions avec des simulations de phishing se répètent sur les 90 derniers jours.`,
      reason: ctx.scope === 'EMPLOYEE' ? `${ctx.clicks90} interactions sur ${ctx.exposures90} simulations.` : `Taux d’interaction sur 90 jours : ${pct(ctx.clickRate90)}.`,
      priority: 65,
      action: { type: 'CREATE_TRAINING', label: 'Lancer une micro-formation phishing', href: '/formations' },
      expectedOutcome: 'Une meilleure détection des messages frauduleux et moins d’interactions.',
    };
  },
  (ctx) => {
    if (ctx.pendingTrainings <= 0) return null;
    return {
      ruleCode: 'TRAINING_NOT_COMPLETED',
      scope: ctx.scope,
      title: 'Relancer les formations en attente',
      description: 'Des formations assignées n’ont pas encore été terminées.',
      reason: `${ctx.pendingTrainings} formation(s) en attente.`,
      priority: 45,
      action: { type: 'REVIEW', label: 'Voir les formations', href: '/formations' },
      expectedOutcome: 'Un taux de complétion plus élevé avant le prochain retest.',
    };
  },
  (ctx, config) => {
    if (ctx.trend !== 'IMPROVING' || ctx.confidence < config.recommendation.goodProgressMinConfidence || ctx.score === null || ctx.score > config.recommendation.goodProgressMaxScore) return null;
    return {
      ruleCode: 'GOOD_PROGRESS',
      scope: ctx.scope,
      title: 'Augmenter progressivement la difficulté',
      description: 'La maturité progresse de façon fiable : le niveau des simulations peut monter.',
      reason: `Maturité en hausse de ${Math.abs(ctx.trendChange ?? 0)} points sur 30 jours (fiabilité de la mesure ${ctx.confidence} %).`,
      priority: 30,
      action: { type: 'LAUNCH_CAMPAIGN', label: 'Planifier une simulation plus difficile', href: '/campaigns/new' },
      expectedOutcome: 'Consolider les acquis face à des attaques plus sophistiquées.',
    };
  },
  (ctx) => {
    if (ctx.retestSuccess <= 0) return null;
    return {
      ruleCode: 'SUCCESSFUL_RETEST',
      scope: ctx.scope,
      title: 'Maintenir la cadence actuelle',
      description: 'Des retests réussis après formation confirment l’efficacité de l’approche.',
      reason: `${ctx.retestSuccess} retest(s) réussi(s) après formation.`,
      priority: 20,
      action: { type: 'MAINTAIN', label: 'Conserver la fréquence des campagnes', href: '/programs' },
      expectedOutcome: 'Un risque qui reste bas dans la durée.',
    };
  },
];

/** Deterministic, explainable rules — every recommendation carries the numbers that triggered it. */
export function generateRecommendations(ctx: RecommendationContext, config: RiskModelConfig = CURRENT_MODEL): Recommendation[] {
  return RULES.map((rule) => rule(ctx, config)).filter((r): r is Recommendation => r !== null).sort((a, b) => b.priority - a.priority);
}
