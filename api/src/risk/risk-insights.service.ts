import { Injectable } from '@nestjs/common';
import { PrivacySettingsService } from '../privacy/privacy-settings.service';
import { and, desc, eq, gte, isNull, max } from 'drizzle-orm';
import { CacheService } from '../common/cache.service';
import { DatabaseService } from '../db/database.service';
import { employees, riskRecommendations, riskSnapshots } from '../db/schema';
import {
  ACTION_PROFILES, COMBINATION_CATALOG, CURRENT_MODEL, DATA_QUALITY_RULES, HOW_TO_KNOW, actionPriority, contextFromEmployee, detectCombinations, generateRecommendations, impactFor, natureOf, populationReason,
  type ActionNature, type ActionPriority, type EmployeeRiskResult, type PriorityBand, type Recommendation,
} from './engine';
import { BEHAVIOR_OF_FINDING, type BehaviorKey } from './engine/behaviors';
import { countIsRevealing } from './privacy-guard';
import { buildCoverageBlock, buildEffectsBlock } from './risk-presentation';
import { ExposureService } from '../exposure/exposure.service';
import { RiskQueryService, employeeFromRow } from './risk-query.service';
import { RiskRecommendationService } from './risk-recommendation.service';

const MODEL = CURRENT_MODEL.version;
const DAY_MS = 86_400_000;
const CHUNK = 500;
const CACHE_TTL_SECONDS = 300;
const RESOLVED_DAYS = 30;
/** Same quiet period as RiskRecommendationService.sync: a dismissed rule is not raised again before it ends. */
const SNOOZE_DAYS = 30;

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
  /** Why it matters, in a sentence (the rule's own description or the written justification of the combination). */
  why: string;
  /** How we will know it worked: what to look at, and when the finding resolves by itself. */
  howToKnow: string;
  /** What kind of finding it is (a behaviour to strengthen, the measure itself, an outside fact, good news). */
  nature: ActionNature;
  /** The behaviour this finding is about (none: it concerns the measure itself). */
  behavior: BehaviorKey | null;
  /** Opens the programme creation already filled for this behaviour (existing screen), when a training is the answer. */
  programHref: string | null;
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

/** A finding the administrator set aside for 30 days: NOT resolved — it comes back if the figures still justify it once the quiet period is over. */
export interface SnoozedAction {
  code: string;
  title: string;
  behavior: BehaviorKey | null;
  snoozedAt: Date;
  snoozedUntil: Date;
}

export interface ResolvedAction {
  title: string;
  closedAt: Date;
  ruleCode: string;
  behavior: BehaviorKey | null;
}

const BANDS: PriorityBand[] = ['CRITICAL', 'HIGH', 'MEDIUM', 'LOW'];

/**
 * The Action Center: a READ on the model's own outputs (the latest snapshots, the pure engine). Nothing here writes a score or changes the model, so HRM_V1 and its
 * history are untouched. (The « Et si… ? » simulator was removed: effects are now only observed after the fact — see `effects`.)
 */
@Injectable()
export class RiskInsightsService {
  constructor(
    private readonly database: DatabaseService,
    private readonly recommendations: RiskRecommendationService,
    private readonly query: RiskQueryService,
    private readonly cache: CacheService,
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

  /**
   * `canSeeIndividuals` opens the way to the people (« Voir les personnes », whose list the server scopes). `exactCounts` — false for a reader limited to some
   * groups — decides whether a small count about the WHOLE organisation may be shown as it is (individual-access.ts); it defaults to `canSeeIndividuals`.
   */
  async actionCenter(organizationId: string, canSeeIndividuals: boolean, exactCounts: boolean = canSeeIndividuals) {
    const key = `risk:organization:${organizationId}:action-center-v3`;
    let base = await this.cache.get<{ calculatedOn: string | null; population: number; measured: number; items: ActionItem[]; snoozed: SnoozedAction[]; resolved: ResolvedAction[] }>(key);
    if (!base) {
      base = await this.buildActionCenter(organizationId);
      await this.cache.set(key, base, CACHE_TTL_SECONDS);
    }
    const privacy = await this.query.privacyContext(organizationId);
    const minShown = privacy.minGroupSize;
    const orgHidden = privacy.org.verdict.suppressed;
    // Too few measured people: a reader who cannot see every named person of the organisation gets no finding — « 2 personnes ont… » would name them.
    const items = (orgHidden && !exactCounts ? [] : base.items).map((item) => {
      const hidden = !exactCounts && item.source !== 'ORGANIZATION' && item.affected !== null && countIsRevealing(item.affected, item.population, minShown);
      return { ...item, affected: hidden ? null : item.affected, affectedHidden: hidden, reviewHref: canSeeIndividuals ? item.reviewHref : null };
    });
    const bands = Object.fromEntries(BANDS.map((b) => [b, items.filter((i) => i.priority.band === b).length])) as Record<PriorityBand, number>;
    const summary = await this.query.interventionSummary(organizationId, 365);
    return {
      calculatedOn: base.calculatedOn,
      population: base.population,
      measured: orgHidden && !exactCounts ? null : base.measured,
      items,
      // Set aside by an administrator: neither active nor resolved. Titles only — no count, so nothing here can point at anybody.
      snoozed: orgHidden && !exactCounts ? [] : base.snoozed,
      resolved: base.resolved,
      bands,
      minGroupSize: minShown,
      suppressed: orgHidden,
      // The coverage of the measure belongs here, not in the ranking of actions.
      dataQuality: buildCoverageBlock({ total: base.population, measured: base.measured, measuredBy: privacy.org.measuredBy, minGroupSize: minShown, confidence: 100, daysSinceLastExposure: privacy.org.lastExposureDays }),
      // What was OBSERVED after past interventions — never extrapolated to people who have not followed one.
      effects: buildEffectsBlock({ measured: summary.measured, improved: summary.improved, averageReduction: summary.averageReduction, periodDays: 365, minGroupSize: minShown }),
    };
  }

  /** Drops what the previous calculation cached for the organisation (the dashboard and the action centre): called when a finding is set aside. */
  async invalidate(organizationId: string) {
    await this.cache.delByPrefix(`risk:organization:${organizationId}:`);
  }

  private guidance(code: string, actionType: string): Pick<ActionItem, 'howToKnow' | 'behavior' | 'programHref'> {
    const behavior = BEHAVIOR_OF_FINDING[code] ?? null;
    return {
      howToKnow: HOW_TO_KNOW[code] ?? 'Le constat se résout de lui-même quand les chiffres ne le justifient plus.',
      behavior,
      programHref: behavior && actionType === 'CREATE_TRAINING' ? `/programs?create=1&preset=${behavior}` : null,
    };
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
        nature: natureOf(code),
        reason: meta ? `${n} personne${n > 1 ? 's' : ''} concernée${n > 1 ? 's' : ''}. ${meta.justification}` : populationReason(code, n, population),
        action: combo ? { type: combo.type, label: combo.label, href: combo.href } : (b.first?.action ?? { type: 'REVIEW', label: 'Voir', href: '/risk' }),
        expectedOutcome: combo ? combo.expected : (b.first?.expectedOutcome ?? ''),
        why: meta ? meta.justification : (b.first?.description ?? ''),
        ...this.guidance(code, combo ? combo.type : (b.first?.action.type ?? 'REVIEW')),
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
      if (buckets.has(code) || DATA_QUALITY_RULES.has(code)) continue;
      const profile = ACTION_PROFILES[code];
      const affected = code === 'EXPAND_MEASUREMENT' ? Math.max(0, population - measured) : population;
      items.push({
        key: `org:${code}`,
        source: 'ORGANIZATION',
        code,
        title: rec.title,
        nature: natureOf(code),
        reason: rec.reason,
        action: rec.action as ActionItem['action'],
        expectedOutcome: rec.expectedOutcome,
        why: rec.description,
        ...this.guidance(code, (rec.action as ActionItem['action']).type),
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
        nature: natureOf('BREACHED_ACCOUNTS'),
        reason: `${breach.affected} collaborateur${breach.affected > 1 ? 's ont' : ' a'} une adresse retrouvée dans une fuite de données publique${breach.plainText > 0 ? `, dont ${breach.plainText} avec un mot de passe en clair exposé` : ''}. Ce n’est pas une faute : les fuites viennent des services tiers.`,
        action: { type: 'REVIEW', label: 'Voir les collaborateurs concernés', href: '/risk/exposure' },
        expectedOutcome: 'Des mots de passe renouvelés sur les services concernés et une authentification à deux facteurs activée.',
        why: 'Une adresse retrouvée dans une fuite publique expose les comptes de la personne ; c’est un fait venu de l’extérieur, hors du calcul de la maturité.',
        ...this.guidance('BREACHED_ACCOUNTS', 'REVIEW'),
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

    // A finding the administrator set aside is no longer an action to carry out (that is what « Ignorer 30 jours » says), and it is not a resolved one either.
    const snoozeSince = new Date(Date.now() - SNOOZE_DAYS * DAY_MS);
    const dismissed = await this.database.client
      .select({ ruleCode: riskRecommendations.ruleCode, title: riskRecommendations.title, closedAt: riskRecommendations.closedAt })
      .from(riskRecommendations)
      .where(and(eq(riskRecommendations.organizationId, organizationId), isNull(riskRecommendations.groupId), eq(riskRecommendations.status, 'DISMISSED'), gte(riskRecommendations.closedAt, snoozeSince)))
      .orderBy(desc(riskRecommendations.closedAt));
    const snoozedByCode = new Map<string, { title: string; closedAt: Date }>();
    for (const row of dismissed) if (row.closedAt && !snoozedByCode.has(row.ruleCode) && !orgByCode.has(row.ruleCode)) snoozedByCode.set(row.ruleCode, { title: row.title, closedAt: row.closedAt });
    const active = items.filter((i) => !snoozedByCode.has(i.code));
    const snoozed: SnoozedAction[] = items
      .filter((i) => snoozedByCode.has(i.code))
      .map((i) => { const d = snoozedByCode.get(i.code)!; return { code: i.code, title: i.title, behavior: i.behavior, snoozedAt: d.closedAt, snoozedUntil: new Date(d.closedAt.getTime() + SNOOZE_DAYS * DAY_MS) }; });

    const since = new Date(Date.now() - RESOLVED_DAYS * DAY_MS);
    const resolved = await this.database.client
      .select({ title: riskRecommendations.title, closedAt: riskRecommendations.closedAt, ruleCode: riskRecommendations.ruleCode })
      .from(riskRecommendations)
      .where(and(eq(riskRecommendations.organizationId, organizationId), eq(riskRecommendations.status, 'RESOLVED'), gte(riskRecommendations.closedAt, since)))
      .orderBy(desc(riskRecommendations.closedAt))
      .limit(5);
    return {
      calculatedOn: day,
      population,
      measured,
      items: active,
      snoozed,
      resolved: resolved.map((r): ResolvedAction => ({ title: r.title, closedAt: r.closedAt!, ruleCode: r.ruleCode, behavior: BEHAVIOR_OF_FINDING[r.ruleCode] ?? null })),
    };
  }

  /** The people behind an Action Center item ("Review users"). Recomputed here, never cached with identities. */
  async employeeIdsFor(organizationId: string, code: string): Promise<string[]> {
    const { people } = await this.latestEmployees(organizationId);
    return this.buckets(people).get(code)?.ids ?? [];
  }
}
