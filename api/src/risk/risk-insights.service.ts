import { Injectable } from '@nestjs/common';
import { PrivacySettingsService } from '../privacy/privacy-settings.service';
import { and, desc, eq, gte, isNull, max } from 'drizzle-orm';
import { CacheService } from '../common/cache.service';
import { DatabaseService } from '../db/database.service';
import { employees, riskRecommendations, riskSnapshots } from '../db/schema';
import {
  ACTION_PROFILES, COMBINATION_CATALOG, CURRENT_MODEL, RISK_INSIGHTS_V1, actionPriority, computeEmployeeRisk, contextFromEmployee, detectCombinations, generateRecommendations, impactFor, populationReason,
  simulateOrganization, withMeasuredReduction, withPendingTrainingsCompleted,
  type ActionPriority, type BehavioralSignal, type EmployeeRiskResult, type PriorityBand, type Recommendation,
} from './engine';
import { LearningSignalProvider } from './providers/learning-signal.provider';
import { PhishingSimulationSignalProvider } from './providers/phishing-simulation-signal.provider';
import { TrainingSignalProvider } from './providers/training-signal.provider';
import { ExposureService } from '../exposure/exposure.service';
import { RiskQueryService, employeeFromRow } from './risk-query.service';
import { RiskRecommendationService } from './risk-recommendation.service';

const MODEL = CURRENT_MODEL.version;
const DAY_MS = 86_400_000;
const CHUNK = 500;
const CACHE_TTL_SECONDS = 300;
const RESOLVED_DAYS = 30;
/** Same bar as the dashboard's "employees needing attention" (a person is a candidate for an intervention above it). */
const ATTENTION_PRIORITY = 25;
export const MAX_SIMULATED_PEOPLE = 200;

/** What each combination asks the administrator to do. */
const COMBINATION_ACTIONS = {
  REPEATED_CREDENTIAL_EXPOSURE: { type: 'CREATE_TRAINING', label: 'Assigner une formation sur les pages de connexion', href: '/formations', expected: 'Moins de saisies d’identifiants sur de fausses pages lors du prochain test.' },
  INTERACTION_WITHOUT_REPORTING: { type: 'CREATE_TRAINING', label: 'Lancer une formation sur le réflexe de signalement', href: '/formations', expected: 'Davantage de signalements lors du prochain test.' },
  NO_REMEDIATION_AFTER_FAILURE: { type: 'CREATE_TRAINING', label: 'Assigner ou relancer une formation', href: '/formations', expected: 'Une remédiation en cours, dont l’effet se mesure au prochain retest.' },
} as const;

interface Bucket {
  source: 'RULE' | 'COMBINATION';
  ids: string[];
  confidence: number;
  impact: number;
  first: Recommendation | null;
}

export interface ActionItem {
  key: string;
  source: 'RULE' | 'COMBINATION' | 'ORGANIZATION' | 'EXPOSURE';
  code: string;
  title: string;
  reason: string;
  action: { type: string; label: string; href: string };
  expectedOutcome: string;
  /** null = hidden: fewer than 5 people, and the viewer cannot see individuals (an exact "2" would point at someone). */
  affected: number | null;
  affectedHidden: boolean;
  population: number;
  priority: ActionPriority;
  /** Lifecycle of the persisted organisation-level recommendation of the same rule, when there is one. */
  recommendationId: string | null;
  createdAt: Date | null;
  /** Where "Review users" leads — only for people allowed to see individuals. */
  reviewHref: string | null;
}

const BANDS: PriorityBand[] = ['CRITICAL', 'HIGH', 'MEDIUM', 'LOW'];

/**
 * The Action Center and the What-if simulator. Both are READS on the model's own outputs (the latest snapshots, the pure engine):
 * nothing here writes a score or changes the model, so HRM_V1 and its history are untouched.
 */
@Injectable()
export class RiskInsightsService {
  constructor(
    private readonly database: DatabaseService,
    private readonly recommendations: RiskRecommendationService,
    private readonly query: RiskQueryService,
    private readonly cache: CacheService,
    private readonly phishing: PhishingSimulationSignalProvider,
    private readonly training: TrainingSignalProvider,
    private readonly learning: LearningSignalProvider,
    private readonly exposure: ExposureService,
    private readonly privacy: PrivacySettingsService,
  ) {}

  /** Latest snapshot of every (non-erased) employee of the organisation. Tenant-scoped on both tables. */
  private async latestEmployees(organizationId: string): Promise<{ day: string | null; people: EmployeeRiskResult[] }> {
    const [latest] = await this.database.client
      .select({ day: max(riskSnapshots.calculatedOn) })
      .from(riskSnapshots)
      .where(and(eq(riskSnapshots.organizationId, organizationId), eq(riskSnapshots.calculationVersion, MODEL)));
    if (!latest?.day) return { day: null, people: [] };
    const rows = await this.database.client
      .select({ snap: riskSnapshots })
      .from(riskSnapshots)
      .innerJoin(employees, and(eq(employees.id, riskSnapshots.employeeId), eq(employees.organizationId, organizationId), isNull(employees.deletedAt)))
      .where(and(eq(riskSnapshots.organizationId, organizationId), eq(riskSnapshots.calculationVersion, MODEL), eq(riskSnapshots.calculatedOn, latest.day)));
    return { day: latest.day, people: rows.map((r) => employeeFromRow(r.snap)) };
  }

  /** People (ids stay server-side) grouped by finding: recommendation rule, or risk combination. */
  private buckets(people: EmployeeRiskResult[]): Map<string, Bucket> {
    const out = new Map<string, Bucket>();
    const add = (code: string, source: Bucket['source'], person: EmployeeRiskResult, rec: Recommendation | null) => {
      const b = out.get(code) ?? { source, ids: [], confidence: 0, impact: 0, first: rec };
      b.ids.push(person.employeeId);
      b.confidence += person.confidence;
      b.impact += impactFor(code, person.dimensions);
      out.set(code, b);
    };
    for (const person of people) {
      for (const rec of generateRecommendations(contextFromEmployee(person))) add(rec.ruleCode, 'RULE', person, rec);
      for (const combo of detectCombinations(person)) add(combo.code, 'COMBINATION', person, null);
    }
    return out;
  }

  async actionCenter(organizationId: string, canSeeIndividuals: boolean) {
    const key = `risk:organization:${organizationId}:action-center`;
    let base = await this.cache.get<{ calculatedOn: string | null; population: number; measured: number; items: ActionItem[]; resolved: Array<{ title: string; closedAt: Date; ruleCode: string }> }>(key);
    if (!base) {
      base = await this.buildActionCenter(organizationId);
      await this.cache.set(key, base, CACHE_TTL_SECONDS);
    }
    const minShown = await this.privacy.minGroupSize(organizationId);
    const items = base.items.map((item) => {
      const hidden = !canSeeIndividuals && item.source !== 'ORGANIZATION' && item.affected !== null && item.affected < minShown;
      return { ...item, affected: hidden ? null : item.affected, affectedHidden: hidden, reviewHref: canSeeIndividuals ? item.reviewHref : null };
    });
    const bands = Object.fromEntries(BANDS.map((b) => [b, items.filter((i) => i.priority.band === b).length])) as Record<PriorityBand, number>;
    return { ...base, items, bands, minGroupSize: minShown };
  }

  private async buildActionCenter(organizationId: string) {
    const { day, people } = await this.latestEmployees(organizationId);
    const population = people.length;
    const measured = people.filter((p) => p.score !== null).length;
    const buckets = this.buckets(people);

    const openOrg = (await this.recommendations.listAllOpen(organizationId)).filter((r) => r.groupId === null);
    const orgByCode = new Map(openOrg.map((r) => [r.ruleCode, r]));
    const items: ActionItem[] = [];

    for (const [code, b] of buckets) {
      const profile = ACTION_PROFILES[code];
      const n = b.ids.length;
      const org = orgByCode.get(code);
      const combo = b.source === 'COMBINATION' ? COMBINATION_ACTIONS[code as keyof typeof COMBINATION_ACTIONS] : null;
      const meta = b.source === 'COMBINATION' ? COMBINATION_CATALOG[code as keyof typeof COMBINATION_CATALOG] : null;
      const priority = actionPriority({ severity: profile.severity, impact: b.impact / n, confidence: profile.certain ? 100 : b.confidence / n, affected: n, population });
      items.push({
        key: code,
        source: b.source,
        code,
        title: meta ? meta.title : (b.first?.title ?? code),
        reason: meta ? `${n} personne${n > 1 ? 's' : ''} concernée${n > 1 ? 's' : ''}. ${meta.justification}` : populationReason(code, n, population),
        action: combo ? { type: combo.type, label: combo.label, href: combo.href } : (b.first?.action ?? { type: 'REVIEW', label: 'Voir', href: '/risk' }),
        expectedOutcome: combo ? combo.expected : (b.first?.expectedOutcome ?? ''),
        affected: n,
        affectedHidden: false,
        population,
        priority,
        recommendationId: org?.id ?? null,
        createdAt: org?.createdAt ?? null,
        reviewHref: `/risk/employees?rule=${code}`,
      });
    }

    // Organisation-level findings that no individual rule reproduces (coverage, or a population-level rate): kept as they are.
    for (const [code, rec] of orgByCode) {
      if (buckets.has(code)) continue;
      const profile = ACTION_PROFILES[code];
      const affected = code === 'EXPAND_MEASUREMENT' ? Math.max(0, population - measured) : population;
      items.push({
        key: `org:${code}`,
        source: 'ORGANIZATION',
        code,
        title: rec.title,
        reason: rec.reason,
        action: rec.action as ActionItem['action'],
        expectedOutcome: rec.expectedOutcome,
        affected,
        affectedHidden: false,
        population,
        priority: actionPriority({ severity: profile?.severity ?? 'LOW', impact: profile ? (profile.impact.kind === 'FIXED' ? profile.impact.value : 0.5) : 0.5, confidence: profile?.certain ? 100 : 60, affected, population }),
        recommendationId: rec.id,
        createdAt: rec.createdAt,
        reviewHref: null,
      });
    }

    // Data-breach monitoring (only when the organisation opted in): a fact from outside the model, listed as an action but never in the score.
    const breach = await this.exposure.summaryForActions(organizationId);
    if (breach.enabled && breach.affected > 0) {
      items.push({
        key: 'exposure:BREACHED_ACCOUNTS',
        source: 'EXPOSURE',
        code: 'BREACHED_ACCOUNTS',
        title: 'Demander de renouveler les mots de passe exposés',
        reason: `${breach.affected} collaborateur${breach.affected > 1 ? 's ont' : ' a'} une adresse retrouvée dans une fuite de données publique${breach.plainText > 0 ? `, dont ${breach.plainText} avec un mot de passe en clair exposé` : ''}. Ce n’est pas une faute : les fuites viennent des services tiers.`,
        action: { type: 'REVIEW', label: 'Voir les collaborateurs concernés', href: '/risk/exposure' },
        expectedOutcome: 'Des mots de passe renouvelés sur les services concernés et une authentification à deux facteurs activée.',
        affected: breach.affected,
        affectedHidden: false,
        population: breach.checked,
        priority: actionPriority({ severity: breach.plainText > 0 ? 'HIGH' : 'MEDIUM', impact: 0.6, confidence: 100, affected: breach.affected, population: breach.checked }),
        recommendationId: null,
        createdAt: null,
        reviewHref: '/risk/exposure',
      });
    }

    items.sort((a, b) => b.priority.score - a.priority.score || a.code.localeCompare(b.code));
    const since = new Date(Date.now() - RESOLVED_DAYS * DAY_MS);
    const resolved = await this.database.client
      .select({ title: riskRecommendations.title, closedAt: riskRecommendations.closedAt, ruleCode: riskRecommendations.ruleCode })
      .from(riskRecommendations)
      .where(and(eq(riskRecommendations.organizationId, organizationId), eq(riskRecommendations.status, 'RESOLVED'), gte(riskRecommendations.closedAt, since)))
      .orderBy(desc(riskRecommendations.closedAt))
      .limit(5);
    return { calculatedOn: day, population, measured, items, resolved: resolved.map((r) => ({ title: r.title, closedAt: r.closedAt!, ruleCode: r.ruleCode })) };
  }

  /** The people behind an Action Center item ("Review users"). Recomputed here, never cached with identities. */
  async employeeIdsFor(organizationId: string, code: string): Promise<string[]> {
    const { people } = await this.latestEmployees(organizationId);
    return this.buckets(people).get(code)?.ids ?? [];
  }

  // -------------------------------------------------------------------------------------------
  // What-if
  // -------------------------------------------------------------------------------------------

  private priorityCandidates(people: EmployeeRiskResult[]) {
    return people.filter((p) => p.score !== null && p.priority >= ATTENTION_PRIORITY).sort((a, b) => b.priority - a.priority || a.employeeId.localeCompare(b.employeeId));
  }

  async simulatorOptions(organizationId: string) {
    const { day, people } = await this.latestEmployees(organizationId);
    const summary = await this.query.interventionSummary(organizationId, 365);
    const min = RISK_INSIGHTS_V1.simulator.minMeasuredInterventions;
    return {
      calculatedOn: day,
      measuredPeople: people.filter((p) => p.score !== null).length,
      pendingTrainingPeople: people.filter((p) => p.score !== null && p.features.pendingTrainings > 0).length,
      priorityPeople: this.priorityCandidates(people).length,
      maxPeople: MAX_SIMULATED_PEOPLE,
      measuredEffect: { interventions: summary.measured, averageReduction: summary.averageReduction, required: min, sufficient: summary.measured >= min && summary.averageReduction !== null && summary.averageReduction > 0 },
    };
  }

  private async signalsOf(organizationId: string, ids: string[], now: Date): Promise<Map<string, BehavioralSignal[]>> {
    const period = { from: new Date(now.getTime() - (CURRENT_MODEL.loadDays + 120) * DAY_MS), to: now };
    const out = new Map<string, BehavioralSignal[]>();
    for (let i = 0; i < ids.length; i += CHUNK) {
      const chunk = ids.slice(i, i + CHUNK);
      const [sim, trn, lrn] = await Promise.all([this.phishing.getSignals(organizationId, chunk, period), this.training.getSignals(organizationId, chunk, period), this.learning.getSignals(organizationId, chunk, period)]);
      for (const id of chunk) out.set(id, [...(sim.byEmployee.get(id) ?? []), ...(trn.byEmployee.get(id) ?? []), ...(lrn.byEmployee.get(id) ?? [])]);
    }
    return out;
  }

  /**
   * Re-runs the model on modified data and reports the organisation score through the same aggregator as the real one. Everything is
   * compared with the SAME people recomputed today without the change, so the time that passed since the last snapshot never gets
   * credited to an action. An estimate of the model — not a promise.
   */
  async simulate(organizationId: string, input: { completePendingTrainings?: boolean; trainPriorityPeople?: number }) {
    const now = new Date();
    const { day, people } = await this.latestEmployees(organizationId);
    const options = await this.simulatorOptions(organizationId);
    const wantTrain = Math.min(MAX_SIMULATED_PEOPLE, Math.max(0, Math.floor(input.trainPriorityPeople ?? 0)));
    const scenarios: Array<{ key: string; requested: boolean; people: number; applied: boolean; note: string }> = [];

    const pendingIds = input.completePendingTrainings ? people.filter((p) => p.score !== null && p.features.pendingTrainings > 0).map((p) => p.employeeId) : [];
    const trainTargets = wantTrain > 0 && options.measuredEffect.sufficient ? this.priorityCandidates(people).slice(0, wantTrain).map((p) => p.employeeId) : [];
    const signals = await this.signalsOf(organizationId, [...new Set(pendingIds)], now);

    // Baseline: the same people recomputed today, unchanged. Scenario: the same, with the change applied.
    const baseline = new Map<string, EmployeeRiskResult>();
    const withTrainings = new Map<string, EmployeeRiskResult>();
    for (const id of pendingIds) {
      const s = signals.get(id) ?? [];
      baseline.set(id, computeEmployeeRisk(id, s, now));
      withTrainings.set(id, computeEmployeeRisk(id, withPendingTrainingsCompleted(s, now), now));
    }
    const reduction = options.measuredEffect.averageReduction ?? 0;
    const reduced = new Map<string, EmployeeRiskResult>();
    for (const id of trainTargets) {
      const from = withTrainings.get(id) ?? people.find((p) => p.employeeId === id)!;
      reduced.set(id, withMeasuredReduction(from, reduction));
    }
    const scenarioMap = new Map([...withTrainings, ...reduced]);
    const current = people.map((p) => baseline.get(p.employeeId) ?? p);

    const whole = simulateOrganization(current, scenarioMap);
    const onlyTrainings = simulateOrganization(current, withTrainings);
    const onlyTrain = simulateOrganization(current, new Map([...reduced].map(([id]) => [id, withMeasuredReduction(people.find((p) => p.employeeId === id)!, reduction)])));

    if (input.completePendingTrainings) {
      scenarios.push({ key: 'COMPLETE_PENDING_TRAININGS', requested: true, people: pendingIds.length, applied: pendingIds.length > 0, note: pendingIds.length > 0 ? 'Le modèle recalcule l’engagement en formation ; il ne suppose aucun changement de comportement.' : 'Aucune formation en attente chez des personnes mesurées.' });
    }
    if (wantTrain > 0) {
      scenarios.push({
        key: 'TRAIN_PRIORITY_PEOPLE',
        requested: true,
        people: trainTargets.length,
        applied: trainTargets.length > 0,
        note: options.measuredEffect.sufficient
          ? `Appliquée : réduction moyenne mesurée chez vous, ${reduction} point${reduction > 1 ? 's' : ''} (${options.measuredEffect.interventions} interventions mesurées).`
          : `Estimation indisponible : ${options.measuredEffect.interventions} intervention(s) mesurée(s) sur ${options.measuredEffect.required} nécessaires. Aucun effet n’est supposé.`,
      });
    }

    return {
      calculatedOn: day,
      model: CURRENT_MODEL.version,
      before: whole.before,
      after: whole.after,
      change: whole.change,
      confidence: whole.confidence,
      dataState: whole.dataState,
      parts: { completePendingTrainings: input.completePendingTrainings ? onlyTrainings.change : null, trainPriorityPeople: trainTargets.length ? onlyTrain.change : null },
      scenarios,
      disclaimer: 'Estimation du modèle à partir des données actuelles. Ce n’est pas une garantie : le risque réel dépend des comportements observés ensuite.',
    };
  }
}
