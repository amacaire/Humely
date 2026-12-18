import { RULES, type Rule, type RuleContext } from './rules';
import type { AnalysisInput, ConnectionState, ControlResult, Coverage, DatasetKey, FindingDraft, Identity, Privilege } from './types';

/**
 * The truth gate. A rule is run only when its data allows it, and the status it gets says what could be concluded: a failed collection never reads as a success, an absent dataset
 * never as an absence of risk, and only a run on complete, recent data is allowed to resolve anything (`conclusive`).
 */
export type Evaluation = { controls: ControlResult[]; findings: FindingDraft[] };

type Gate = { status: ControlResult['status'] | 'RUN'; conclusive: boolean; unverifiable: boolean; detail: string | null };

function gateFor(rule: Rule, coverages: Coverage[], now: Date, staleAfterHours: number): Gate {
  const statuses = rule.requires.map((key) => ({ key, cov: mergedCoverage(coverages, key) }));
  const missing = statuses.find((s) => !s.cov || s.cov.status === 'NOT_COLLECTED');
  const limited = statuses.find((s) => s.cov?.status === 'DENIED' || s.cov?.status === 'LICENSE_REQUIRED');
  if (limited) return { status: 'NOT_VERIFIABLE', conclusive: false, unverifiable: true, detail: limited.cov?.status ?? null };
  const failed = statuses.find((s) => s.cov?.status === 'ERROR');
  if (failed) return { status: 'COLLECTION_ERROR', conclusive: false, unverifiable: false, detail: failed.cov?.errorCode ?? null };
  if (missing) return { status: 'NOT_RUN', conclusive: false, unverifiable: false, detail: missing.key };
  const old = statuses.find((s) => {
    const when = s.cov?.collectedAt ? new Date(s.cov.collectedAt).getTime() : 0;
    return now.getTime() - when > staleAfterHours * 3_600_000;
  });
  if (old) return { status: 'STALE', conclusive: false, unverifiable: false, detail: old.key };
  const partial = statuses.find((s) => s.cov?.status === 'PARTIAL');
  if (partial) return { status: 'RUN', conclusive: false, unverifiable: false, detail: partial.key };
  return { status: 'RUN', conclusive: true, unverifiable: false, detail: null };
}

/** Across sources the weakest status decides: one tenant failing is enough to withhold a hybrid conclusion. */
function mergedCoverage(coverages: Coverage[], key: DatasetKey) {
  const present = coverages.map((c) => c[key]).filter((c) => c !== undefined);
  if (present.length === 0) return undefined;
  const rank = ['DENIED', 'LICENSE_REQUIRED', 'ERROR', 'NOT_COLLECTED', 'PARTIAL', 'COMPLETE'];
  return [...present].sort((a, b) => rank.indexOf(a.status) - rank.indexOf(b.status))[0];
}

export function fingerprintOf(ruleId: string, connectionId: string | null, subjectId: string): string {
  return `${ruleId}:${connectionId ?? 'HYBRID'}:${subjectId}`;
}

function collectedAtOf(rule: Rule, coverages: Coverage[]): Date | null {
  const dates = rule.requires.flatMap((key) => coverages.map((c) => c[key]?.collectedAt)).filter((d): d is string => Boolean(d)).map((d) => new Date(d).getTime());
  return dates.length > 0 ? new Date(Math.min(...dates)) : null;
}

export function evaluate(input: AnalysisInput & { uncorrelatedCloud?: string[] }): Evaluation {
  const active = input.connections.filter((c) => c.status === 'ACTIVE');
  const allIdentities = new Map<string, Identity>(input.identities.map((i) => [i.id, i]));
  const present = input.identities.filter((i) => !i.missingSince);
  const presentIds = new Set(present.map((i) => i.id));
  const privileges = input.privileges.filter((p) => presentIds.has(p.identityId));
  const privilegesByIdentity = new Map<string, Privilege[]>();
  // PERF-04: appended in place; copying the list at each privilege was quadratic for an account holding many.
  for (const privilege of privileges) {
    const list = privilegesByIdentity.get(privilege.identityId);
    if (list) list.push(privilege);
    else privilegesByIdentity.set(privilege.identityId, [privilege]);
  }
  const privilegesOf = (id: string) => privilegesByIdentity.get(id) ?? [];

  const controls: ControlResult[] = [];
  const findings: FindingDraft[] = [];

  const run = (rule: Rule, scopeKey: string, connection: ConnectionState | null, coverages: Coverage[], identities: Identity[], scopePrivileges: Privilege[]) => {
    const base = { ruleId: rule.id, ruleVersion: rule.version, scopeKey };
    if (rule.neverVerifiable) {
      const has = rule.requires.some((key) => coverages.some((c) => c[key]?.status === 'COMPLETE' || c[key]?.status === 'PARTIAL'));
      controls.push({ ...base, status: has ? 'NOT_VERIFIABLE' : 'NOT_RUN', affected: 0, undetermined: identities.length, detail: has ? 'NO_SOURCE_OF_PROOF' : null, conclusive: false, unverifiable: has, undeterminedSubjects: [] });
      return;
    }
    const gate: Gate = rule.aboutCollection
      ? (connection?.lastSuccessAt || Object.keys(connection?.coverage ?? {}).length > 0 ? { status: 'RUN', conclusive: true, unverifiable: false, detail: null } : { status: 'NOT_RUN', conclusive: false, unverifiable: false, detail: null })
      : gateFor(rule, coverages, input.now, input.thresholds.staleAfterHours);
    if (gate.status !== 'RUN') {
      controls.push({ ...base, status: gate.status, affected: 0, undetermined: 0, detail: gate.detail, conclusive: false, unverifiable: gate.unverifiable, undeterminedSubjects: [] });
      return;
    }
    const ctx: RuleContext = { now: input.now, thresholds: input.thresholds, connection, identities, privileges: scopePrivileges, privilegesOf, allIdentities, correlations: input.correlations, uncorrelatedCloud: input.uncorrelatedCloud ?? [] };
    const { hits, undetermined } = rule.evaluate(ctx);
    const status: ControlResult['status'] = hits.length > 0 ? 'RISK' : undetermined.length > 0 || !gate.conclusive ? 'INSUFFICIENT_DATA' : 'PASS';
    controls.push({ ...base, status, affected: hits.length, undetermined: undetermined.length, detail: gate.detail, conclusive: gate.conclusive, unverifiable: false, undeterminedSubjects: undetermined });
    const collectedAt = collectedAtOf(rule, coverages);
    for (const hit of hits) {
      findings.push({ ...hit, fingerprint: fingerprintOf(rule.id, hit.connectionId, hit.subjectId), ruleId: rule.id, ruleVersion: rule.version, severity: hit.severity ?? rule.severity, collectedAt, duplicateOfFingerprint: null });
    }
  };

  for (const rule of RULES) {
    if (rule.aboutCollection) {
      for (const connection of active) run(rule, connection.id, connection, [connection.coverage], [], []);
    } else if (rule.environment === 'HYBRID') {
      const hasBoth = active.some((c) => c.kind === 'ENTRA') && active.some((c) => c.kind === 'AD');
      if (!hasBoth) continue;
      const scope = active.flatMap((c) => c.kind === 'ENTRA' ? [c] : c.kind === 'AD' ? [c] : []);
      const activeIds = new Set(scope.map((c) => c.id));
      run(rule, 'HYBRID', null, scope.map((c) => c.coverage), present.filter((i) => activeIds.has(i.connectionId) && i.kind !== 'SERVICE_PRINCIPAL'), privileges.filter((p) => activeIds.has(p.connectionId)));
    } else {
      for (const connection of active.filter((c) => c.kind === rule.environment)) {
        run(rule, connection.id, connection, [connection.coverage], present.filter((i) => i.connectionId === connection.id && i.kind !== 'SERVICE_PRINCIPAL'), privileges.filter((p) => p.connectionId === connection.id));
      }
    }
  }

  markSameRiskAcrossSources(findings, input);
  return { controls, findings };
}

/** One person, confirmed in both sources, with the same kind of risk in each: both findings are kept with their own evidence, the local one no longer counts separately. */
function markSameRiskAcrossSources(findings: FindingDraft[], input: AnalysisInput) {
  const familyOf = new Map(RULES.filter((r) => r.family).map((r) => [r.id, r.family as string]));
  const cloudOf = new Map(input.correlations.filter((c) => c.status === 'CONFIRMED').map((c) => [c.localIdentityId, c.cloudIdentityId]));
  const byKey = new Map<string, FindingDraft>();
  for (const finding of findings) {
    const family = familyOf.get(finding.ruleId);
    if (family && finding.identityId && finding.subjectScope === 'CLOUD') byKey.set(`${family}|${finding.identityId}`, finding);
  }
  for (const finding of findings) {
    const family = familyOf.get(finding.ruleId);
    if (!family || !finding.identityId || finding.subjectScope !== 'LOCAL') continue;
    const cloudId = cloudOf.get(finding.identityId);
    const twin = cloudId ? byKey.get(`${family}|${cloudId}`) : undefined;
    if (!twin) continue;
    finding.duplicateOfFingerprint = twin.fingerprint;
    finding.subjectScope = 'HYBRID';
    twin.subjectScope = 'HYBRID';
  }
}
