import type { ControlResult, FindingDraft, FindingState } from './types';

export type ExistingFinding = { id: string; fingerprint: string; ruleId: string; connectionId: string | null; identityId: string | null; state: FindingState; severity: string; reopenCount: number };
export type FindingEvent = 'DETECTED' | 'RESOLVED' | 'REOPENED' | 'NOT_VERIFIABLE' | 'VERIFIABLE_AGAIN' | 'SEVERITY_CHANGED';

export type Reconciliation = {
  inserts: FindingDraft[];
  /** Observed again: evidence and date refreshed, plus a state change when there is one. */
  observed: Array<{ existing: ExistingFinding; draft: FindingDraft; state: FindingState; event: FindingEvent | null }>;
  /** Not observed this time, and the run allows saying so. */
  changed: Array<{ existing: ExistingFinding; state: FindingState; event: FindingEvent }>;
  /** Left exactly as they were, the run having no standing to conclude. */
  untouched: ExistingFinding[];
};

const subjectId = (finding: ExistingFinding) => finding.fingerprint.slice(finding.fingerprint.lastIndexOf(':') + 1);

/**
 * What one analysis changes about what was known. The heart of "a failed collection never resolves anything": an open finding only becomes RESOLVED if the control ran conclusively on complete
 * data, and could decide about this very subject. A lasting limit (permission, licence) turns it into NOT_VERIFIABLE; an accident (error, stale data, partial collection) leaves it open.
 */
export function reconcile(existing: ExistingFinding[], controls: ControlResult[], drafts: FindingDraft[]): Reconciliation {
  const controlOf = new Map(controls.map((c) => [`${c.ruleId}|${c.scopeKey}`, c]));
  const draftBy = new Map(drafts.map((d) => [d.fingerprint, d]));
  const known = new Set(existing.map((f) => f.fingerprint));

  const out: Reconciliation = { inserts: drafts.filter((d) => !known.has(d.fingerprint)), observed: [], changed: [], untouched: [] };

  for (const finding of existing) {
    const draft = draftBy.get(finding.fingerprint);
    if (draft) {
      const event: FindingEvent | null = finding.state === 'RESOLVED' ? 'REOPENED' : finding.state === 'NOT_VERIFIABLE' ? 'VERIFIABLE_AGAIN' : finding.severity !== draft.severity ? 'SEVERITY_CHANGED' : null;
      out.observed.push({ existing: finding, draft, state: 'OPEN', event });
      continue;
    }
    if (finding.state === 'RESOLVED') continue;
    const control = controlOf.get(`${finding.ruleId}|${finding.connectionId ?? 'HYBRID'}`);
    if (!control && finding.connectionId === null && finding.state === 'OPEN') {
      // FUN-10: a hybrid control only runs while both sources are connected. Its absence means one side is gone: what it said can no longer be checked.
      out.changed.push({ existing: finding, state: 'NOT_VERIFIABLE', event: 'NOT_VERIFIABLE' });
    } else if (!control) {
      out.untouched.push(finding);
    } else if (control.unverifiable) {
      if (finding.state === 'OPEN') out.changed.push({ existing: finding, state: 'NOT_VERIFIABLE', event: 'NOT_VERIFIABLE' });
      else out.untouched.push(finding);
    } else if (!control.conclusive) {
      out.untouched.push(finding);
    } else if (control.undeterminedSubjects.includes(subjectId(finding))) {
      if (finding.state === 'OPEN') out.changed.push({ existing: finding, state: 'NOT_VERIFIABLE', event: 'NOT_VERIFIABLE' });
      else out.untouched.push(finding);
    } else {
      out.changed.push({ existing: finding, state: 'RESOLVED', event: 'RESOLVED' });
    }
  }
  return out;
}
