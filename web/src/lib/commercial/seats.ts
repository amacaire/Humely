/* eslint-disable */
// GENERATED FILE — DO NOT EDIT. Copy of api/src/commercial/seats.ts, written by api/scripts/sync-commercial.mjs.
// Change the API file, then run `npm --prefix api run commercial:sync`. A Jest test fails when this copy is stale.
// Pure rules for "who counts as a billable collaborator" and what an addition does to the limit. The database enforces the cap (a trigger created by
// migration 0098, which implements the SAME predicate); this module is what the interface, the quote and the tests reason with.

/** An employee suffix produced by erasure / retention (employees.service eraseData, privacy/results-retention.service.ts): such a row is a tombstone, not a person. */
export const ERASED_EMAIL_SUFFIX = '@deleted.invalid';

/**
 * BILLABLE COLLABORATOR — the single commercial definition. A person counts when they are:
 *   - ACTIVE (not deactivated by an administrator or by a directory sync),
 *   - not archived (no `deleted_at`),
 *   - not an erased / pseudonymised tombstone.
 * They do NOT count: deactivated, archived or erased people; administrators and other members of the organisation (they are accounts, not collaborators:
 * an administrator who must also be trained is simply added as a collaborator); technical or service accounts (Humely has none in this table);
 * external or invited users (employees have no account). Coming back (reactivating, restoring) counts again from that moment.
 */
export function isBillableEmployee(e: { status: string; deletedAt: Date | null; email: string }): boolean {
  return e.status === 'ACTIVE' && e.deletedAt === null && !e.email.endsWith(ERASED_EMAIL_SUFFIX);
}

export type SeatStatus = {
  billable: number;
  /** The cap enforced by the database, or null (none). */
  limit: number | null;
  /** People who can still be added before the cap; null when there is none. */
  available: number | null;
  overLimit: boolean;
  /** Share of the cap used, 0–100, for a progress bar (null without a cap). */
  usedPercent: number | null;
};

export function seatStatus(billable: number, limit: number | null): SeatStatus {
  if (limit === null) return { billable, limit: null, available: null, overLimit: false, usedPercent: null };
  return { billable, limit, available: Math.max(0, limit - billable), overLimit: billable > limit, usedPercent: limit === 0 ? 100 : Math.min(100, Math.round((billable / limit) * 100)) };
}

/** Can `adding` more people be added without crossing the cap? */
export function canAdd(billable: number, limit: number | null, adding: number): boolean {
  return limit === null || billable + adding <= limit;
}

/** How many people short the request is (0 when it fits). */
export function shortfall(billable: number, limit: number | null, adding: number): number {
  return limit === null ? 0 : Math.max(0, billable + adding - limit);
}

/** The Postgres error code the seat trigger raises (SQLSTATE class HM = Humely). Mapped to a 409 with a clear message by the global exception filter. */
export const SEAT_LIMIT_SQLSTATE = 'HM402';
export function isSeatLimitError(error: unknown): boolean {
  const e = error as { code?: string; cause?: { code?: string } } | null;
  return e?.code === SEAT_LIMIT_SQLSTATE || e?.cause?.code === SEAT_LIMIT_SQLSTATE;
}
