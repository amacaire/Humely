/** What the guided tour remembers about one account (table user_product_tours). Pure, so its rules are testable without a database. */

export const TOUR_STATUSES = ['IN_PROGRESS', 'COMPLETED', 'DISMISSED'] as const;
export type TourStatus = (typeof TOUR_STATUSES)[number];

export type TourRow = { status: TourStatus; stepId: string | null };
export type TourView = {
  /** `NOT_STARTED` = the account was never offered the tour (no row). */
  status: TourStatus | 'NOT_STARTED';
  stepId: string | null;
  /** The tour opens by itself: only for an account that was never offered it. Quitting or finishing it never brings it back by itself. */
  autoStart: boolean;
  /** Left half-way (closed, or the tab closed): the interface offers to pick it up again, without forcing it. */
  resumable: boolean;
};

export function tourView(row: TourRow | undefined): TourView {
  if (!row) return { status: 'NOT_STARTED', stepId: null, autoStart: true, resumable: false };
  return { status: row.status, stepId: row.stepId, autoStart: false, resumable: row.status !== 'COMPLETED' && row.stepId !== null };
}

/** A finished tour has no step to come back to; the others keep the one they stopped on. */
export function stepToStore(status: TourStatus, stepId: string | undefined): string | null {
  return status === 'COMPLETED' ? null : (stepId ?? null);
}
