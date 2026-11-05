// Pure (Jest-testable): the rules every GROUPED action of the portfolio shares — inviting, removing, suspending, applying settings, exporting or
// pushing library content to N clients at once.
//
// The principle: a grouped action is N ordinary actions, never one privileged one. For each organisation the service re-reads the caller's
// own membership and effective permissions there, runs the same checks as the single action, and records its own result — so one refusal
// (a missing right, a last owner, a suspended client) never blocks the others, and nothing is "all or nothing". This module holds what does
// not need the database: how a selection is cleaned, how outcomes are told, and what an audit entry of a batch carries.

import { randomUUID } from 'crypto';

export const BULK_ACTIONS = ['INVITE', 'REMOVE_MEMBER', 'SET_STATUS', 'APPLY_SETTINGS', 'EXPORT', 'PUSH_LIBRARY', 'SET_BRAND'] as const;
export type BulkActionKind = (typeof BULK_ACTIONS)[number];

/** One grouped action never reaches more clients than this: each is checked and audited one by one. */
export const MAX_BULK_ORGANIZATIONS = 200;

/**
 * OK — done (or, in a preview, would be done). SKIPPED — nothing to do (already a member, already in that status, already copied…).
 * REFUSED — not allowed here: a missing right, the hierarchy, the last owner, a suspended client… FAILED — an unexpected error.
 */
export type BulkOutcome = 'OK' | 'SKIPPED' | 'REFUSED' | 'FAILED';

export type BulkResult = {
  organizationId: string;
  organizationName: string;
  outcome: BulkOutcome;
  /** In the reseller's words — why it was refused or skipped, or what was (or would be) done. */
  message: string;
  /** What the action produced beyond the message (an invitation count, the fields changed, the ids of copies). */
  detail?: Record<string, unknown>;
};

export type BulkSummary = { total: number; ok: number; skipped: number; refused: number; failed: number };

export function summarizeBulk(results: Array<Pick<BulkResult, 'outcome'>>): BulkSummary {
  const count = (o: BulkOutcome) => results.filter((r) => r.outcome === o).length;
  return { total: results.length, ok: count('OK'), skipped: count('SKIPPED'), refused: count('REFUSED'), failed: count('FAILED') };
}

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/;

/** The ids of a selection: well-formed ids only, the same id once, in the order given, at most `max`. `tooMany` says the cap cut the list. */
export function cleanSelection(input: unknown, max: number = MAX_BULK_ORGANIZATIONS): { ids: string[]; tooMany: boolean } {
  if (!Array.isArray(input)) return { ids: [], tooMany: false };
  const seen = new Set<string>();
  for (const value of input) if (typeof value === 'string' && UUID.test(value.trim().toLowerCase())) seen.add(value.trim().toLowerCase());
  const all = [...seen];
  return { ids: all.slice(0, max), tooMany: all.length > max };
}

/** Invitations e-mail third parties: one grouped action never sends more than this many in all (addresses × organisations). */
export const MAX_BULK_INVITATIONS = 200;

/**
 * The reseller reaches a client they do not sign in to: the client's own MFA policy still applies to what they do there. A client that
 * requires MFA only lets in (and lets be acted upon) an account that has it — the same rule `switchOrganization` applies to entering.
 */
export function mfaRefusal(organization: { requireMfa: boolean }, accountHasMfa: boolean): string | null {
  return organization.requireMfa && !accountHasMfa ? 'Cette organisation exige la double authentification : activez-la sur votre compte pour y agir.' : null;
}

export const newBatchId = (): string => randomUUID();

/** What the extra audit entry of an organisation carries: one per organisation touched, all tied together by the batch id. */
export function bulkAuditMetadata(batchId: string, action: BulkActionKind, result: Pick<BulkResult, 'outcome' | 'message'>, extra: Record<string, unknown> = {}) {
  return { batchId, bulkAction: action, outcome: result.outcome, message: result.message.slice(0, 300), ...extra };
}

/** The sentence a thrown error becomes for the reseller. Duck-typed (an HttpException answers getResponse()), so this stays free of the framework. */
export function reasonOf(error: unknown): { message: string; refused: boolean } {
  const e = error as { getStatus?: () => number; getResponse?: () => unknown; message?: string } | null;
  if (e && typeof e.getResponse === 'function') {
    const body = e.getResponse();
    const raw = typeof body === 'string' ? body : (body as { message?: unknown } | null)?.message;
    const message = Array.isArray(raw) ? raw.join(' ') : typeof raw === 'string' ? raw : e.message ?? 'Action refusée.';
    const status = typeof e.getStatus === 'function' ? e.getStatus() : 500;
    // 4xx is a decision (the rules said no); anything else is a fault.
    return { message, refused: status >= 400 && status < 500 };
  }
  return { message: 'Une erreur est survenue sur cette organisation.', refused: false };
}

/** Why a preview says "nothing was changed", in one line for the top of the result. */
export function previewHeadline(summary: BulkSummary, dryRun: boolean): string {
  if (summary.total === 0) return 'Aucune organisation sélectionnée.';
  const noun = (n: number) => `${n} organisation${n > 1 ? 's' : ''}`;
  // The verb agrees with the count ("1 organisation serait modifiée", "2 organisations seraient modifiées").
  const many = (n: number) => n > 1;
  const parts = [
    summary.ok ? `${noun(summary.ok)} ${dryRun ? (many(summary.ok) ? 'seraient modifiées' : 'serait modifiée') : many(summary.ok) ? 'modifiées' : 'modifiée'}` : null,
    summary.skipped ? `${noun(summary.skipped)} ${dryRun ? (many(summary.skipped) ? 'n’auraient rien à changer' : 'n’aurait rien à changer') : 'sans changement'}` : null,
    summary.refused ? `${noun(summary.refused)} ${dryRun ? (many(summary.refused) ? 'refuseraient' : 'refuserait') : many(summary.refused) ? 'refusées' : 'refusée'}` : null,
    summary.failed ? `${noun(summary.failed)} en erreur` : null,
  ].filter(Boolean);
  return `${dryRun ? 'Aperçu — rien n’a été modifié. ' : ''}${parts.join(' · ')}.`;
}
