import type { Correlation, Identity } from './types';

/**
 * Pairs cloud and local accounts on evidence. The technical identifiers written by synchronisation (source anchor, SID) can confirm. A shared UPN only makes a pair probable,
 * and only when the cloud account is declared synchronised; a display name never counts. Nothing is merged here: CONFIRMED is the only status the rest of the engine treats as one person.
 */

/** `onPremisesImmutableId` is the base64 of the AD objectGUID in its binary (little-endian .NET) form, when that is the source anchor. */
export function guidFromImmutableId(immutableId: string | null): string | null {
  if (!immutableId) return null;
  const bytes = Buffer.from(immutableId, 'base64');
  if (bytes.length !== 16 || bytes.toString('base64') !== immutableId) return null;
  const hex = (start: number, end: number, reverse = false) => {
    const part = [...bytes.subarray(start, end)];
    return (reverse ? part.reverse() : part).map((b) => b.toString(16).padStart(2, '0')).join('');
  };
  return `${hex(0, 4, true)}-${hex(4, 6, true)}-${hex(6, 8, true)}-${hex(8, 10)}-${hex(10, 16)}`;
}

export type CorrelationResult = {
  pairs: Correlation[];
  /** Cloud accounts declared synchronised from a collected domain, without any counterpart. */
  uncorrelatedCloud: string[];
  /** Synchronised from a domain no agent collects: not an inconsistency, only outside what can be checked. */
  outOfScopeCloud: string[];
};

type Decision = { cloudIdentityId: string; localIdentityId: string; adminDecision: 'CONFIRMED' | 'REJECTED' };

const lower = (value: string | null) => value?.toLowerCase() ?? null;

export function correlate(cloud: Identity[], local: Identity[], collectedDomains: string[], decisions: Decision[] = []): CorrelationResult {
  const localActive = local.filter((i) => !i.missingSince);
  const byGuid = new Map(localActive.map((i) => [i.sourceObjectId.toLowerCase(), i]));
  const bySid = new Map(localActive.filter((i) => i.sid).map((i) => [i.sid as string, i]));
  const byUpn = new Map<string, Identity[]>();
  for (const identity of localActive) {
    const upn = lower(identity.principalName);
    if (upn) byUpn.set(upn, [...(byUpn.get(upn) ?? []), identity]);
  }
  const domains = new Set(collectedDomains.map((d) => d.toLowerCase()));
  const decided = new Map(decisions.map((d) => [`${d.cloudIdentityId}|${d.localIdentityId}`, d.adminDecision]));
  const rejected = (cloudId: string, localId: string) => decided.get(`${cloudId}|${localId}`) === 'REJECTED';

  const pairs: Correlation[] = [];
  const uncorrelatedCloud: string[] = [];
  const outOfScopeCloud: string[] = [];

  for (const account of cloud.filter((i) => !i.missingSince && i.kind !== 'SERVICE_PRINCIPAL')) {
    const push = (localId: string, status: Correlation['status'], method: string, confidence: number, evidence: Record<string, unknown>) =>
      pairs.push({ cloudIdentityId: account.id, localIdentityId: localId, status, method, confidence, evidence, adminDecision: null });

    const anchorGuid = guidFromImmutableId(account.immutableId);
    const viaAnchor = anchorGuid ? byGuid.get(anchorGuid) : undefined;
    const viaSid = account.sid ? bySid.get(account.sid) : undefined;

    if (viaAnchor && viaSid && viaAnchor.id !== viaSid.id) {
      // Two technical identifiers contradict each other: nobody can tell which is right without looking.
      for (const candidate of [viaAnchor, viaSid]) if (!rejected(account.id, candidate.id)) push(candidate.id, 'AMBIGUOUS', 'CONFLICTING_IDENTIFIERS', 30, { anchorMatchesOther: true });
      continue;
    }
    const confirmed = viaAnchor ?? viaSid;
    if (confirmed && !rejected(account.id, confirmed.id)) {
      push(confirmed.id, 'CONFIRMED', viaAnchor && viaSid ? 'SOURCE_ANCHOR_AND_SID' : viaAnchor ? 'SOURCE_ANCHOR' : 'SID', viaAnchor && viaSid ? 100 : 95, { sourceAnchor: Boolean(viaAnchor), sid: Boolean(viaSid) });
      continue;
    }

    const upn = lower(account.principalName);
    const candidates = (upn ? byUpn.get(upn) ?? [] : []).filter((candidate) => !rejected(account.id, candidate.id));
    if (candidates.length > 1) {
      for (const candidate of candidates) push(candidate.id, 'AMBIGUOUS', 'SAME_UPN_SEVERAL_ACCOUNTS', 30, { sameUpn: true, candidates: candidates.length });
      continue;
    }
    if (candidates.length === 1) {
      // The same UPN on a cloud-only account may be a coincidence or an old unsynchronised duplicate.
      if (account.syncedFromOnPrem) push(candidates[0].id, 'PROBABLE', 'SAME_UPN_SYNCED', 70, { sameUpn: true, synced: true });
      else push(candidates[0].id, 'AMBIGUOUS', 'SAME_UPN_NOT_SYNCED', 40, { sameUpn: true, synced: false });
      continue;
    }

    if (account.syncedFromOnPrem) {
      if (account.onPremDomain && domains.has(account.onPremDomain)) uncorrelatedCloud.push(account.id);
      else outOfScopeCloud.push(account.id);
    }
  }

  // A pair the administrator confirmed stands, whatever the evidence says now, and is shown as their decision. A decision on a pair not found above is added back.
  // PERF-04: pairs indexed once, not searched for each decision.
  const pairByKey = new Map(pairs.map((p) => [`${p.cloudIdentityId}|${p.localIdentityId}`, p]));
  for (const decision of decisions.filter((d) => d.adminDecision === 'CONFIRMED')) {
    const existing = pairByKey.get(`${decision.cloudIdentityId}|${decision.localIdentityId}`);
    if (existing) {
      existing.status = 'CONFIRMED';
      existing.adminDecision = 'CONFIRMED';
    } else {
      pairs.push({ cloudIdentityId: decision.cloudIdentityId, localIdentityId: decision.localIdentityId, status: 'CONFIRMED', method: 'ADMIN_DECISION', confidence: 100, evidence: {}, adminDecision: 'CONFIRMED' });
    }
    const at = uncorrelatedCloud.indexOf(decision.cloudIdentityId);
    if (at >= 0) uncorrelatedCloud.splice(at, 1);
  }
  for (const decision of decisions.filter((d) => d.adminDecision === 'REJECTED')) {
    pairs.push({ cloudIdentityId: decision.cloudIdentityId, localIdentityId: decision.localIdentityId, status: 'REJECTED', method: 'ADMIN_DECISION', confidence: 0, evidence: {}, adminDecision: 'REJECTED' });
  }
  return { pairs, uncorrelatedCloud, outOfScopeCloud };
}
