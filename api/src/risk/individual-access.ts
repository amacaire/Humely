// Pure module (Jest-testable): what a reader may learn about NAMED people in Human Risk, from two facts the server already holds — the individual
// permission (`risk.individual.view`) and the group scope of their membership (employees/employee-scope.ts).
//
// Audit of 2026-12-10: the people list and the profile honoured the group scope, but the other ways to named or near-named data did not — the list of
// interventions (names), the data-breach list (names), and the exact small counts of the Action Center (« 2 personnes ») about people outside the reader's
// groups. One rule for all of them, decided here:
//   • a NAMED row is shown only for a person inside the scope (no scope = the whole organisation);
//   • an EXACT small count about the whole organisation is shown only to a reader who may see every named person of it — individual permission AND no
//     group scope. Anyone else gets the same protected count as a reader without the individual permission.

export interface IndividualAccess {
  /** May open named lists and profiles at all (within `scopedIds`). */
  canSeeIndividuals: boolean;
  /** `null` = every person of the organisation; an array (possibly empty) = only these people. */
  scopedIds: string[] | null;
  /** May read exact small counts computed over the WHOLE organisation (they could point at people outside the scope otherwise). */
  exactCounts: boolean;
}

export function individualAccessOf(input: { hasIndividualPermission: boolean; isPlatformAdmin: boolean; scopedIds: string[] | null }): IndividualAccess {
  const canSeeIndividuals = input.isPlatformAdmin || input.hasIndividualPermission;
  const scopedIds = input.isPlatformAdmin ? null : input.scopedIds;
  return { canSeeIndividuals, scopedIds, exactCounts: canSeeIndividuals && scopedIds === null };
}

/** Keeps the named rows the reader may see: all of them without a scope, only the people of the scope otherwise. */
export function withinScope<T extends { employeeId: string }>(rows: T[], scopedIds: string[] | null): T[] {
  if (scopedIds === null) return rows;
  const allowed = new Set(scopedIds);
  return rows.filter((row) => allowed.has(row.employeeId));
}
