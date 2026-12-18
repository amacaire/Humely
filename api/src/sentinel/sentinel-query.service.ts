import { HttpStatus, Injectable } from '@nestjs/common';
import { and, asc, count, desc, eq, exists, ilike, inArray, isNull, lte, or, sql, type SQL } from 'drizzle-orm';
import { AuditService } from '../audit/audit.service';
import { AppException } from '../common/app-exception';
import { csvCell } from '../common/csv';
import { DatabaseService } from '../db/database.service';
import { sentinelConnections, sentinelControlResults, sentinelCorrelations, sentinelFindingEvents, sentinelFindings, sentinelIdentities, sentinelPrivileges, sentinelRecommendationEvents, sentinelRecommendationStates, sentinelSettings } from '../db/schema';
import { AD_UNCOVERED_AREAS, METRIC_DEFINITIONS } from './engine/metrics';
import { priorityLabel, priorityOrder, RECOMMENDATION_STATUSES, recommendationByKey, supportFrom, type RecommendationStatus } from './engine/recommendations';
import { publicRule, ruleById, ruleConfidence, ruleIdsNamed, RULES } from './engine/rules';
import { isStale, topSeverity } from './engine/run-health';
import { DEFAULT_SETTINGS, SentinelAnalysisService } from './sentinel-analysis.service';

const escapeLike = (term: string) => `%${term.replace(/[%_\\]/g, (m) => `\\${m}`)}%`;
const SEVERITY_ORDER = sql`case ${sentinelFindings.severity} when 'CRITICAL' then 0 when 'HIGH' then 1 when 'MEDIUM' then 2 when 'LOW' then 3 else 4 end`;
const clampPage = (page?: number) => Math.max(1, Math.floor(page ?? 1));
const clampLimit = (limit?: number) => Math.min(100, Math.max(1, Math.floor(limit ?? 25)));
const EXPORT_LIMIT = 20_000;
const NEW_WINDOW_MS = 7 * 86_400_000;

export type IdentityFilters = { search?: string; source?: string; kind?: string; mfa?: string; enabled?: string; privileged?: string; serviceAccount?: string; connectionId?: string; includeMissing?: string; page?: number; limit?: number };
export type FindingFilters = { search?: string; state?: string; severity?: string; ruleId?: string; category?: string; scope?: string; connectionId?: string; identityId?: string; includeDuplicates?: string; page?: number; limit?: number };

/** Everything the interface reads. Every query filters on the organisation given by the session, including on secondary lookups; numbers come from the stored analysis, never recomputed here. */
@Injectable()
export class SentinelQueryService {
  constructor(
    private readonly database: DatabaseService,
    private readonly analysis: SentinelAnalysisService,
    private readonly audit: AuditService,
  ) {}

  private get db() {
    return this.database.client;
  }

  async overview(organizationId: string) {
    const [snapshot, connections, controls, recommendations] = await Promise.all([
      this.analysis.latestMetrics(organizationId),
      this.db.select({ id: sentinelConnections.id, kind: sentinelConnections.kind, label: sentinelConnections.label, syncStatus: sentinelConnections.syncStatus, lastRunAt: sentinelConnections.lastRunAt, lastRunStatus: sentinelConnections.lastRunStatus, lastErrorCode: sentinelConnections.lastErrorCode, lastSuccessAt: sentinelConnections.lastSuccessAt, coverage: sentinelConnections.coverage }).from(sentinelConnections).where(and(eq(sentinelConnections.organizationId, organizationId), eq(sentinelConnections.status, 'ACTIVE'))).orderBy(asc(sentinelConnections.createdAt)),
      this.controls(organizationId),
      this.recommendations(organizationId),
    ]);
    const settings = await this.analysis.settings(organizationId);
    const now = Date.now();
    return {
      metrics: snapshot?.metrics ?? null,
      computedAt: snapshot?.takenAt ?? null,
      definitions: METRIC_DEFINITIONS,
      adUncoveredAreas: AD_UNCOVERED_AREAS,
      connections: connections.map((c) => ({ ...c, stale: isStale(c.lastSuccessAt, settings.staleAfterHours, now) })),
      limitedControls: controls.filter((c) => c.status !== 'RISK' && c.status !== 'PASS').map((c) => ({ ruleId: c.ruleId, name: c.name, status: c.status, detail: c.detail, scopeKey: c.scopeKey })),
      topRecommendations: recommendations.items.filter((r) => r.status === 'OPEN' || r.status === 'IN_PROGRESS').slice(0, 5),
    };
  }

  /** Daily points of the indicators, oldest first. */
  async history(organizationId: string, days = 90) {
    const since = new Date(Date.now() - Math.min(730, Math.max(1, days)) * 86_400_000);
    const rows = await this.db.execute<{ day: string; taken_at: string; metrics: Record<string, never> }>(sql`select distinct on (date_trunc('day', taken_at)) to_char(taken_at, 'YYYY-MM-DD') as day, taken_at, metrics from sentinel_metric_snapshots where organization_id = ${organizationId} and taken_at >= ${since.toISOString()} order by date_trunc('day', taken_at), taken_at desc`);
    return { points: [...rows].map((row) => ({ day: row.day, metrics: row.metrics })) };
  }

  async controls(organizationId: string) {
    const rows = await this.db.select().from(sentinelControlResults).where(eq(sentinelControlResults.organizationId, organizationId));
    const labels = await this.connectionLabels(organizationId);
    return rows.map((row) => {
      const rule = ruleById(row.ruleId);
      return { ...row, name: rule?.name ?? row.ruleId, category: rule?.category ?? null, environment: rule?.environment ?? null, scopeLabel: row.scopeKey === 'HYBRID' ? 'Hybride' : labels.get(row.scopeKey) ?? row.scopeKey, limits: rule?.limits ?? null, conclusions: rule?.conclusions ?? null };
    }).sort((a, b) => a.name.localeCompare(b.name, 'fr'));
  }

  rules() {
    return { rules: RULES.map(publicRule) };
  }

  private async connectionLabels(organizationId: string) {
    const rows = await this.db.select({ id: sentinelConnections.id, label: sentinelConnections.label }).from(sentinelConnections).where(eq(sentinelConnections.organizationId, organizationId));
    return new Map(rows.map((row) => [row.id, row.label]));
  }

  async identities(organizationId: string, filters: IdentityFilters) {
    const page = clampPage(filters.page);
    const limit = clampLimit(filters.limit);
    const conditions: SQL[] = [eq(sentinelIdentities.organizationId, organizationId)];
    if (filters.includeMissing !== 'true') conditions.push(isNull(sentinelIdentities.missingSince));
    if (filters.source) conditions.push(eq(sentinelIdentities.source, filters.source));
    if (filters.kind) conditions.push(eq(sentinelIdentities.kind, filters.kind));
    if (filters.mfa) conditions.push(eq(sentinelIdentities.mfaStatus, filters.mfa));
    if (filters.serviceAccount) conditions.push(eq(sentinelIdentities.serviceAccount, filters.serviceAccount));
    if (filters.connectionId) conditions.push(eq(sentinelIdentities.connectionId, filters.connectionId));
    if (filters.enabled === 'true' || filters.enabled === 'false') conditions.push(eq(sentinelIdentities.enabled, filters.enabled === 'true'));
    if (filters.search) {
      const term = escapeLike(filters.search.trim());
      conditions.push(or(ilike(sentinelIdentities.displayName, term), ilike(sentinelIdentities.principalName, term), ilike(sentinelIdentities.accountName, term)) as SQL);
    }
    const privileged = exists(this.db.select({ one: sql`1` }).from(sentinelPrivileges).where(and(eq(sentinelPrivileges.organizationId, organizationId), eq(sentinelPrivileges.identityId, sentinelIdentities.id))));
    if (filters.privileged === 'true') conditions.push(privileged);
    const where = and(...conditions);
    const [rows, [{ total }]] = await Promise.all([
      this.db.select().from(sentinelIdentities).where(where).orderBy(asc(sentinelIdentities.displayName), asc(sentinelIdentities.id)).limit(limit).offset((page - 1) * limit),
      this.db.select({ total: count() }).from(sentinelIdentities).where(where),
    ]);
    const ids = rows.map((row) => row.id);
    const [privileges, openFindings, pairs] = ids.length === 0 ? [[], [], []] : await Promise.all([
      this.db.select({ identityId: sentinelPrivileges.identityId, name: sentinelPrivileges.name, tier: sentinelPrivileges.tier, assignment: sentinelPrivileges.assignment, via: sentinelPrivileges.via }).from(sentinelPrivileges).where(and(eq(sentinelPrivileges.organizationId, organizationId), inArray(sentinelPrivileges.identityId, ids))),
      this.db.select({ identityId: sentinelFindings.identityId, severity: sentinelFindings.severity }).from(sentinelFindings).where(and(eq(sentinelFindings.organizationId, organizationId), eq(sentinelFindings.state, 'OPEN'), inArray(sentinelFindings.identityId, ids))),
      this.db.select({ cloud: sentinelCorrelations.cloudIdentityId, local: sentinelCorrelations.localIdentityId, status: sentinelCorrelations.status }).from(sentinelCorrelations).where(and(eq(sentinelCorrelations.organizationId, organizationId), or(inArray(sentinelCorrelations.cloudIdentityId, ids), inArray(sentinelCorrelations.localIdentityId, ids)))),
    ]);
    const labels = await this.connectionLabels(organizationId);
    return {
      total, page, limit,
      data: rows.map((row) => ({
        ...this.identityView(row),
        environment: labels.get(row.connectionId) ?? null,
        privileges: privileges.filter((p) => p.identityId === row.id),
        openFindings: openFindings.filter((f) => f.identityId === row.id).length,
        // Additive: the highest severity among those same open findings (null when there are none), so the inventory can say which accounts come first.
        openFindingsTop: topSeverity(openFindings.filter((f) => f.identityId === row.id).map((f) => f.severity)),
        correlation: pairs.find((p) => (p.cloud === row.id || p.local === row.id) && p.status !== 'REJECTED')?.status ?? null,
      })),
    };
  }

  private identityView(row: typeof sentinelIdentities.$inferSelect) {
    return {
      id: row.id, connectionId: row.connectionId, source: row.source, sourceObjectId: row.sourceObjectId, kind: row.kind, displayName: row.displayName, principalName: row.principalName, accountName: row.accountName, enabled: row.enabled,
      syncedFromOnPrem: row.syncedFromOnPrem, onPremDomain: row.onPremDomain, createdAtSource: row.createdAtSource, lastActivityAt: row.lastActivityAt, lastActivitySource: row.lastActivitySource, activityObservedAt: row.activityObservedAt,
      mfaStatus: row.mfaStatus, mfaCapable: row.mfaCapable, mfaMethods: row.mfaMethods, mfaObservedAt: row.mfaObservedAt, signals: row.signals, serviceAccount: row.serviceAccount, firstSeenAt: row.firstSeenAt, lastSeenAt: row.lastSeenAt, missingSince: row.missingSince,
    };
  }

  async identity(organizationId: string, id: string) {
    const [row] = await this.db.select().from(sentinelIdentities).where(and(eq(sentinelIdentities.id, id), eq(sentinelIdentities.organizationId, organizationId)));
    if (!row) throw new AppException('IDENTITY_NOT_FOUND', 'Compte introuvable.', HttpStatus.NOT_FOUND);
    const [privileges, findings, pairs, labels] = await Promise.all([
      this.db.select().from(sentinelPrivileges).where(and(eq(sentinelPrivileges.organizationId, organizationId), eq(sentinelPrivileges.identityId, id))).orderBy(asc(sentinelPrivileges.tier), asc(sentinelPrivileges.name)),
      this.db.select().from(sentinelFindings).where(and(eq(sentinelFindings.organizationId, organizationId), eq(sentinelFindings.identityId, id))).orderBy(SEVERITY_ORDER, desc(sentinelFindings.lastObservedAt)),
      this.db.select().from(sentinelCorrelations).where(and(eq(sentinelCorrelations.organizationId, organizationId), or(eq(sentinelCorrelations.cloudIdentityId, id), eq(sentinelCorrelations.localIdentityId, id)))),
      this.connectionLabels(organizationId),
    ]);
    const otherIds = pairs.map((p) => (p.cloudIdentityId === id ? p.localIdentityId : p.cloudIdentityId));
    const others = otherIds.length === 0 ? [] : await this.db.select({ id: sentinelIdentities.id, displayName: sentinelIdentities.displayName, principalName: sentinelIdentities.principalName, source: sentinelIdentities.source }).from(sentinelIdentities).where(and(eq(sentinelIdentities.organizationId, organizationId), inArray(sentinelIdentities.id, otherIds)));
    return {
      ...this.identityView(row),
      environment: labels.get(row.connectionId) ?? null,
      privileges: privileges.map((p) => ({ name: p.name, tier: p.tier, assignment: p.assignment, via: p.via, scope: p.scope, firstSeenAt: p.firstSeenAt, lastSeenAt: p.lastSeenAt, type: p.privilegeType })),
      findings: findings.map((f) => this.findingView(f, labels)),
      correlations: pairs.map((p) => ({ id: p.id, status: p.status, method: p.method, confidence: p.confidence, adminDecision: p.adminDecision, other: others.find((o) => o.id === (p.cloudIdentityId === id ? p.localIdentityId : p.cloudIdentityId)) ?? null })),
    };
  }

  private findingView(f: typeof sentinelFindings.$inferSelect, labels: Map<string, string>) {
    const rule = ruleById(f.ruleId);
    const isNew = f.state === 'OPEN' && Date.now() - f.firstDetectedAt.getTime() < NEW_WINDOW_MS;
    return {
      id: f.id, ruleId: f.ruleId, ruleVersion: f.ruleVersion, ruleName: rule?.name ?? f.ruleId, category: rule?.category ?? null, connectionId: f.connectionId, environment: f.connectionId ? labels.get(f.connectionId) ?? null : 'Hybride',
      identityId: f.identityId, subjectScope: f.subjectScope, subjectLabel: f.subjectLabel, severity: f.severity, state: f.state, evidence: f.evidence, isDuplicate: Boolean(f.duplicateOfFingerprint), collectedAt: f.collectedAt, firstDetectedAt: f.firstDetectedAt, lastObservedAt: f.lastObservedAt, resolvedAt: f.resolvedAt, reopenCount: f.reopenCount,
      trend: f.state === 'RESOLVED' ? 'RESOLVED' : f.state === 'NOT_VERIFIABLE' ? 'NOT_VERIFIABLE' : f.reopenCount > 0 && isNew ? 'REOPENED' : f.reopenCount > 0 ? 'REOPENED' : isNew ? 'NEW' : 'STILL_PRESENT',
      confidence: ruleConfidence(f.ruleId),
      exception: f.exceptionUntil ? { reason: f.exceptionReason, by: f.exceptionBy, at: f.exceptionAt, until: f.exceptionUntil, active: f.exceptionUntil.getTime() > Date.now() } : null,
    };
  }

  private findingConditions(organizationId: string, filters: FindingFilters): SQL | undefined {
    const conditions: SQL[] = [eq(sentinelFindings.organizationId, organizationId)];
    conditions.push(eq(sentinelFindings.state, filters.state || 'OPEN'));
    if (filters.severity) conditions.push(eq(sentinelFindings.severity, filters.severity));
    if (filters.ruleId) conditions.push(eq(sentinelFindings.ruleId, filters.ruleId));
    if (filters.category) {
      const ids = RULES.filter((r) => r.category === filters.category).map((r) => r.id);
      if (ids.length > 0) conditions.push(inArray(sentinelFindings.ruleId, ids));
    }
    if (filters.scope) conditions.push(eq(sentinelFindings.subjectScope, filters.scope));
    if (filters.connectionId) conditions.push(eq(sentinelFindings.connectionId, filters.connectionId));
    if (filters.identityId) conditions.push(eq(sentinelFindings.identityId, filters.identityId));
    if (filters.includeDuplicates !== 'true') conditions.push(isNull(sentinelFindings.duplicateOfFingerprint));
    if (filters.search) {
      // A subject (name, account) or a control by its name: both read the same box, and the export follows the list.
      const named = ruleIdsNamed(filters.search);
      const bySubject = ilike(sentinelFindings.subjectLabel, escapeLike(filters.search.trim()));
      conditions.push(named.length > 0 ? (or(bySubject, inArray(sentinelFindings.ruleId, named)) as SQL) : bySubject);
    }
    return and(...conditions);
  }

  async findings(organizationId: string, filters: FindingFilters) {
    const page = clampPage(filters.page);
    const limit = clampLimit(filters.limit);
    const where = this.findingConditions(organizationId, filters);
    const [rows, [{ total }], labels] = await Promise.all([
      this.db.select().from(sentinelFindings).where(where).orderBy(SEVERITY_ORDER, desc(sentinelFindings.lastObservedAt), asc(sentinelFindings.id)).limit(limit).offset((page - 1) * limit),
      this.db.select({ total: count() }).from(sentinelFindings).where(where),
      this.connectionLabels(organizationId),
    ]);
    return { total, page, limit, data: rows.map((row) => this.findingView(row, labels)) };
  }

  async finding(organizationId: string, id: string) {
    const [row] = await this.db.select().from(sentinelFindings).where(and(eq(sentinelFindings.id, id), eq(sentinelFindings.organizationId, organizationId)));
    if (!row) throw new AppException('FINDING_NOT_FOUND', 'Constat introuvable.', HttpStatus.NOT_FOUND);
    const [events, labels] = await Promise.all([
      this.db.select({ event: sentinelFindingEvents.event, at: sentinelFindingEvents.at }).from(sentinelFindingEvents).where(and(eq(sentinelFindingEvents.organizationId, organizationId), eq(sentinelFindingEvents.findingId, id))).orderBy(desc(sentinelFindingEvents.at)).limit(50),
      this.connectionLabels(organizationId),
    ]);
    const rule = ruleById(row.ruleId);
    return { ...this.findingView(row, labels), events, rule: rule ? publicRule(rule) : null, recommendation: rule ? recommendationByKey(rule.recommendation) ?? null : null };
  }

  /** CSV of findings, with the same filters and the same scope as the list. Cells are neutralised against spreadsheet formulas by csvCell. */
  async exportFindings(organizationId: string, filters: FindingFilters, actorEmail: string) {
    const where = this.findingConditions(organizationId, filters);
    const [rows, labels] = await Promise.all([this.db.select().from(sentinelFindings).where(where).orderBy(SEVERITY_ORDER, desc(sentinelFindings.lastObservedAt)).limit(EXPORT_LIMIT), this.connectionLabels(organizationId)]);
    await this.audit.record({ organizationId, actorEmail, action: 'SENTINEL_FINDINGS_EXPORTED', resourceType: 'sentinel_finding', metadata: { rows: rows.length, state: filters.state ?? 'OPEN' } });
    const header = ['Sévérité', 'Contrôle', 'Version', 'Sujet', 'Périmètre', 'Environnement', 'État', 'Détecté le', 'Dernière observation', 'Date de collecte'];
    const body = rows.map((f) => [f.severity, ruleById(f.ruleId)?.name ?? f.ruleId, f.ruleVersion, f.subjectLabel, f.subjectScope, f.connectionId ? labels.get(f.connectionId) ?? '' : 'Hybride', f.state, f.firstDetectedAt.toISOString(), f.lastObservedAt.toISOString(), f.collectedAt?.toISOString() ?? ''].map((cell) => csvCell(cell, ';')).join(';'));
    return `﻿${[header.join(';'), ...body].join('\r\n')}`;
  }

  /** Recommendations supported by a real open finding, in processing order, each with its declared status. */
  async recommendations(organizationId: string) {
    const [open, states, privileged] = await Promise.all([
      // A finding under a running exception supports no recommendation (P2-9).
      this.db.select({ ruleId: sentinelFindings.ruleId, severity: sentinelFindings.severity, identityId: sentinelFindings.identityId }).from(sentinelFindings).where(and(eq(sentinelFindings.organizationId, organizationId), eq(sentinelFindings.state, 'OPEN'), isNull(sentinelFindings.duplicateOfFingerprint), or(isNull(sentinelFindings.exceptionUntil), lte(sentinelFindings.exceptionUntil, new Date())) as SQL)),
      this.db.select().from(sentinelRecommendationStates).where(eq(sentinelRecommendationStates.organizationId, organizationId)),
      this.db.selectDistinct({ identityId: sentinelPrivileges.identityId }).from(sentinelPrivileges).where(eq(sentinelPrivileges.organizationId, organizationId)),
    ]);
    const isPrivileged = new Set(privileged.map((p) => p.identityId));
    const support = supportFrom(open.map((f) => ({ ...f, privileged: f.identityId ? isPrivileged.has(f.identityId) : false })));
    const items = support.flatMap((entry) => {
      const recommendation = recommendationByKey(entry.key);
      if (!recommendation) return [];
      const state = states.find((s) => s.recommendationKey === entry.key);
      return [{ ...recommendation, ...entry, priority: priorityLabel(entry.maxSeverity), order: priorityOrder(entry), status: (state?.status ?? 'OPEN') as RecommendationStatus, statusNote: state?.note ?? null, statusBy: state?.updatedBy ?? null, statusAt: state?.updatedAt ?? null, controls: entry.ruleIds.map((id) => ({ id, name: ruleById(id)?.name ?? id })) }];
    }).sort((a, b) => b.order - a.order);
    return { items, ordering: 'Ordre de traitement fondé sur la sévérité, les comptes privilégiés et le nombre de comptes. Ce n’est pas un score de risque validé.' };
  }

  async recommendationHistory(organizationId: string, key: string) {
    return this.db.select({ fromStatus: sentinelRecommendationEvents.fromStatus, toStatus: sentinelRecommendationEvents.toStatus, note: sentinelRecommendationEvents.note, actor: sentinelRecommendationEvents.actor, at: sentinelRecommendationEvents.at }).from(sentinelRecommendationEvents).where(and(eq(sentinelRecommendationEvents.organizationId, organizationId), eq(sentinelRecommendationEvents.recommendationKey, key))).orderBy(desc(sentinelRecommendationEvents.at)).limit(50);
  }

  /** A declaration about the work, with its author and date. It touches no finding and no control. */
  async setRecommendationStatus(organizationId: string, key: string, status: RecommendationStatus, note: string | undefined, actorEmail: string) {
    if (!recommendationByKey(key)) throw new AppException('RECOMMENDATION_NOT_FOUND', 'Recommandation inconnue.', HttpStatus.NOT_FOUND);
    if (!RECOMMENDATION_STATUSES.includes(status)) throw new AppException('INVALID_STATUS', 'Statut inconnu.', HttpStatus.BAD_REQUEST);
    const now = new Date();
    const [before] = await this.db.select({ status: sentinelRecommendationStates.status }).from(sentinelRecommendationStates).where(and(eq(sentinelRecommendationStates.organizationId, organizationId), eq(sentinelRecommendationStates.recommendationKey, key)));
    await this.db.insert(sentinelRecommendationStates).values({ organizationId, recommendationKey: key, status, note: note ?? null, updatedBy: actorEmail, updatedAt: now }).onConflictDoUpdate({ target: [sentinelRecommendationStates.organizationId, sentinelRecommendationStates.recommendationKey], set: { status, note: note ?? null, updatedBy: actorEmail, updatedAt: now } });
    await this.db.insert(sentinelRecommendationEvents).values({ organizationId, recommendationKey: key, fromStatus: before?.status ?? null, toStatus: status, note: note ?? null, actor: actorEmail, at: now });
    await this.audit.record({ organizationId, actorEmail, action: 'SENTINEL_RECOMMENDATION_STATUS_CHANGED', resourceType: 'sentinel_recommendation', resourceId: key, metadata: { from: before?.status ?? null, to: status } });
    return { key, status };
  }

  async correlations(organizationId: string, filters: { status?: string; page?: number; limit?: number }) {
    const page = clampPage(filters.page);
    const limit = clampLimit(filters.limit);
    const conditions: SQL[] = [eq(sentinelCorrelations.organizationId, organizationId)];
    if (filters.status) conditions.push(eq(sentinelCorrelations.status, filters.status));
    const where = and(...conditions);
    const [rows, [{ total }], staleness] = await Promise.all([
      this.db.select().from(sentinelCorrelations).where(where).orderBy(asc(sentinelCorrelations.confidence), desc(sentinelCorrelations.updatedAt)).limit(limit).offset((page - 1) * limit),
      this.db.select({ total: count() }).from(sentinelCorrelations).where(where),
      this.db.select({ status: sentinelCorrelations.status, total: count() }).from(sentinelCorrelations).where(eq(sentinelCorrelations.organizationId, organizationId)).groupBy(sentinelCorrelations.status),
    ]);
    const ids = [...new Set(rows.flatMap((r) => [r.cloudIdentityId, r.localIdentityId]))];
    const identities = ids.length === 0 ? [] : await this.db.select({ id: sentinelIdentities.id, displayName: sentinelIdentities.displayName, principalName: sentinelIdentities.principalName, accountName: sentinelIdentities.accountName, enabled: sentinelIdentities.enabled, lastSeenAt: sentinelIdentities.lastSeenAt }).from(sentinelIdentities).where(and(eq(sentinelIdentities.organizationId, organizationId), inArray(sentinelIdentities.id, ids)));
    const byId = new Map(identities.map((i) => [i.id, i]));
    return {
      total, page, limit,
      counts: Object.fromEntries(staleness.map((row) => [row.status, row.total])),
      data: rows.map((r) => ({ id: r.id, status: r.status, method: r.method, confidence: r.confidence, evidence: r.evidence, adminDecision: r.adminDecision, decidedBy: r.decidedBy, decidedAt: r.decidedAt, cloud: byId.get(r.cloudIdentityId) ?? null, local: byId.get(r.localIdentityId) ?? null })),
    };
  }

  /** The administrative correction: authorised, recorded, reversible (`decision: null` hands the pair back to the evidence). */
  async decideCorrelation(organizationId: string, id: string, decision: 'CONFIRMED' | 'REJECTED' | null, actorEmail: string) {
    const [row] = await this.db.update(sentinelCorrelations).set({ adminDecision: decision, decidedBy: decision ? actorEmail : null, decidedAt: decision ? new Date() : null, updatedAt: new Date() }).where(and(eq(sentinelCorrelations.id, id), eq(sentinelCorrelations.organizationId, organizationId))).returning({ id: sentinelCorrelations.id });
    if (!row) throw new AppException('CORRELATION_NOT_FOUND', 'Corrélation introuvable.', HttpStatus.NOT_FOUND);
    await this.audit.record({ organizationId, actorEmail, action: 'SENTINEL_CORRELATION_DECIDED', resourceType: 'sentinel_correlation', resourceId: id, metadata: { decision } });
    await this.analysis.analyse(organizationId);
    return { id, decision };
  }

  /**
   * P2-9: documents an exception on one finding: a justification, an author, an end date within a year. The finding keeps its state and history; while the
   * exception runs it is left out of the indicators, the posture and the recommendations. Replacing or removing it is recorded too.
   */
  async setFindingException(organizationId: string, id: string, reason: string, until: Date, actorEmail: string) {
    const now = new Date();
    const text = reason.trim();
    if (text.length < 10) throw new AppException('EXCEPTION_REASON_REQUIRED', 'Expliquez en quelques mots pourquoi ce constat est accepté.', HttpStatus.BAD_REQUEST);
    if (!(until.getTime() > now.getTime()) || until.getTime() > now.getTime() + 366 * 86_400_000) throw new AppException('EXCEPTION_DATE_INVALID', 'Une exception se termine dans le futur, au plus tard dans un an.', HttpStatus.BAD_REQUEST);
    const [row] = await this.db.update(sentinelFindings).set({ exceptionReason: text.slice(0, 500), exceptionBy: actorEmail, exceptionAt: now, exceptionUntil: until, updatedAt: now }).where(and(eq(sentinelFindings.id, id), eq(sentinelFindings.organizationId, organizationId))).returning({ id: sentinelFindings.id, ruleId: sentinelFindings.ruleId });
    if (!row) throw new AppException('FINDING_NOT_FOUND', 'Constat introuvable.', HttpStatus.NOT_FOUND);
    await this.audit.record({ organizationId, actorEmail, action: 'SENTINEL_FINDING_EXCEPTION_SET', resourceType: 'sentinel_finding', resourceId: id, metadata: { ruleId: row.ruleId, until: until.toISOString() } });
    return this.finding(organizationId, id);
  }

  async clearFindingException(organizationId: string, id: string, actorEmail: string) {
    const [row] = await this.db.update(sentinelFindings).set({ exceptionReason: null, exceptionBy: null, exceptionAt: null, exceptionUntil: null, updatedAt: new Date() }).where(and(eq(sentinelFindings.id, id), eq(sentinelFindings.organizationId, organizationId))).returning({ id: sentinelFindings.id, ruleId: sentinelFindings.ruleId });
    if (!row) throw new AppException('FINDING_NOT_FOUND', 'Constat introuvable.', HttpStatus.NOT_FOUND);
    await this.audit.record({ organizationId, actorEmail, action: 'SENTINEL_FINDING_EXCEPTION_CLEARED', resourceType: 'sentinel_finding', resourceId: id, metadata: { ruleId: row.ruleId } });
    return this.finding(organizationId, id);
  }

  async getSettings(organizationId: string) {
    const settings = await this.analysis.settings(organizationId);
    return { inactivityDays: settings.inactivityDays, staleAfterHours: settings.staleAfterHours, retentionDays: settings.retentionDays, defaults: DEFAULT_SETTINGS };
  }

  async updateSettings(organizationId: string, body: { inactivityDays: number; staleAfterHours: number; retentionDays: number }, actorEmail: string) {
    const now = new Date();
    await this.db.insert(sentinelSettings).values({ organizationId, ...body, updatedAt: now }).onConflictDoUpdate({ target: sentinelSettings.organizationId, set: { ...body, updatedAt: now } });
    await this.audit.record({ organizationId, actorEmail, action: 'SENTINEL_SETTINGS_CHANGED', resourceType: 'sentinel_settings', metadata: body });
    await this.analysis.analyse(organizationId);
    return this.getSettings(organizationId);
  }
}
