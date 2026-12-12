// Pure module (Jest-testable): where a person added by a member limited to some groups must land.
//
// Decided with the founder on 2026-12-11: a member limited to some groups only ever adds people INTO those groups — otherwise the person is
// created out of their sight (they can no longer see or manage them). The same rule for « Ajouter un employé », the restoration it may do, and
// every new line of an import:
//   • the person already lands in the scope when one of the chosen hand-managed groups is one of the member's groups, or when their department
//     puts them in one of the member's automatic (department) groups;
//   • otherwise, when the member has exactly ONE hand-managed group, the person is put in it (said to them);
//   • otherwise nothing is written: the member is told which of their groups to choose.

import { departmentKey } from '../groups/department-rules';

export type PlacementScope = {
  /** The member's hand-managed groups. */
  manual: Array<{ id: string; name: string }>;
  /** The member's automatic groups, by the department that fills them. */
  automatic: Array<{ id: string; name: string; departmentRule: string }>;
};

export type Placement =
  | { ok: true; groupIds: string[]; added: { id: string; name: string } | null }
  | { ok: false; choices: string[] };

export function placeInScope(person: { groupIds: string[]; department: string | null }, scope: PlacementScope): Placement {
  const manualIds = new Set(scope.manual.map((g) => g.id));
  const key = departmentKey(person.department);
  const inScope = person.groupIds.some((id) => manualIds.has(id)) || (key !== null && scope.automatic.some((g) => departmentKey(g.departmentRule) === key));
  if (inScope) return { ok: true, groupIds: person.groupIds, added: null };
  if (scope.manual.length === 1) {
    const only = scope.manual[0];
    return { ok: true, groupIds: [...person.groupIds, only.id], added: only };
  }
  return { ok: false, choices: [...scope.manual.map((g) => g.name), ...scope.automatic.map((g) => `${g.name} (département « ${g.departmentRule} »)`)] };
}

/** The sentence that tells the member what to do when a person cannot be placed. */
export function placementRefusal(choices: string[]): string {
  if (choices.length === 0) return 'Votre accès ne couvre aucun groupe : vous ne pouvez pas ajouter de personne. Demandez à un administrateur de l’organisation.';
  return `Votre accès est limité à certains groupes : placez la personne dans l’un d’eux (${choices.join(', ')}).`;
}
