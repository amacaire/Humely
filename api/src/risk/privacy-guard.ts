/**
 * Protection of COLLECTIVE figures — pure, so it can be tested alone and applied by every reader (screens, exports, the assistant, the dashboard).
 *
 * Two rules, both decided on the server from the people actually measured, never in the interface:
 *
 *  1. TOO_FEW — an aggregate (the organisation, or a group) built on fewer measured people than the organisation's threshold shows nothing. The organisation is
 *     no exception: with 1 measured person, the « organisation score » IS that person's score.
 *
 *  2. COMPLEMENT — protection against deduction by difference. Showing two aggregates can reveal a third that is hidden:
 *       - nested sets (a group inside the organisation, or inside a bigger group): the figures of the larger minus the figures of the smaller are the figures of the
 *         people in the larger only — if there are fewer of them than the threshold, that is a group below the threshold, rebuilt by subtraction;
 *       - two sets that together make up a third (A ∪ B = the organisation, or any displayed set): inclusion–exclusion gives A ∩ B, then A − B and B − A.
 *     Whenever such a leftover is smaller than the threshold (and not empty), one of the two aggregates is hidden. The organisation is never the one hidden by
 *     this rule (it is the headline, and its own rule is TOO_FEW); between two groups, the smaller goes, the identifier breaks ties — so the result is stable
 *     from one request to the next. The check runs again after every hiding, until nothing left to deduce.
 *
 * What it does not cover (documented in the delivery report): several unrelated figures combined with outside knowledge of who belongs where.
 */

export const ORGANIZATION_ID = '@organization';

export type AggregateMembers = { id: string; members: ReadonlySet<string> };

export type SuppressionReason = 'TOO_FEW' | 'COMPLEMENT';
export type SuppressionVerdict = { suppressed: boolean; reason: SuppressionReason | null };

const sizeOfDifference = (a: ReadonlySet<string>, b: ReadonlySet<string>) => {
  let n = 0;
  for (const id of a) if (!b.has(id)) n += 1;
  return n;
};

const isSubset = (inner: ReadonlySet<string>, outer: ReadonlySet<string>) => {
  for (const id of inner) if (!outer.has(id)) return false;
  return true;
};

const sameSet = (a: ReadonlySet<string>, b: ReadonlySet<string>) => a.size === b.size && isSubset(a, b);

const unionOf = (a: ReadonlySet<string>, b: ReadonlySet<string>): Set<string> => new Set([...a, ...b]);

/**
 * `organization`: everyone measured. `groups`: the measured members of each group (a person may belong to several). `minSize`: the organisation's threshold.
 * Returns a verdict for the organisation (id ORGANIZATION_ID) and for every group.
 */
export function evaluateSuppression(organization: AggregateMembers, groups: AggregateMembers[], minSize: number): Map<string, SuppressionVerdict> {
  const verdicts = new Map<string, SuppressionVerdict>();
  const all: AggregateMembers[] = [organization, ...groups];

  for (const aggregate of all) {
    verdicts.set(aggregate.id, aggregate.members.size < minSize ? { suppressed: true, reason: 'TOO_FEW' } : { suppressed: false, reason: null });
  }

  const visible = () => all.filter((a) => !verdicts.get(a.id)!.suppressed);
  const hide = (a: AggregateMembers, b: AggregateMembers) => {
    // Never the organisation; between two groups, the smaller, then the greater identifier.
    if (a.id === ORGANIZATION_ID) return b;
    if (b.id === ORGANIZATION_ID) return a;
    if (a.members.size !== b.members.size) return a.members.size < b.members.size ? a : b;
    return a.id > b.id ? a : b;
  };
  const leaks = (a: AggregateMembers, b: AggregateMembers, pool: AggregateMembers[]): boolean => {
    const small = (n: number) => n > 0 && n < minSize;
    const aOnly = sizeOfDifference(a.members, b.members);
    const bOnly = sizeOfDifference(b.members, a.members);
    // Nested: the larger minus the smaller.
    if (isSubset(b.members, a.members) && small(aOnly)) return true;
    if (isSubset(a.members, b.members) && small(bOnly)) return true;
    // Union of the two is another displayed set: inclusion–exclusion exposes both leftovers.
    const union = unionOf(a.members, b.members);
    if ((small(aOnly) || small(bOnly)) && pool.some((c) => c.id !== a.id && c.id !== b.id && sameSet(c.members, union))) return true;
    return false;
  };

  for (let guard = 0; guard < all.length * all.length + 1; guard += 1) {
    const pool = visible();
    let changed = false;
    outer: for (let i = 0; i < pool.length; i += 1) {
      for (let j = i + 1; j < pool.length; j += 1) {
        if (leaks(pool[i], pool[j], pool)) {
          verdicts.set(hide(pool[i], pool[j]).id, { suppressed: true, reason: 'COMPLEMENT' });
          changed = true;
          break outer;
        }
      }
    }
    if (!changed) break;
  }
  return verdicts;
}

/** A count of people a reader may see: hidden when it is below the threshold, and also when the rest of the population is (1..threshold−1 people left over). */
export function countIsRevealing(count: number, population: number, minSize: number): boolean {
  if (count <= 0 || population <= 0) return false;
  const rest = population - count;
  return count < minSize || (rest > 0 && rest < minSize);
}

/**
 * Read-time guard for a stored aggregate row (partner portfolio, shares, any reader that does not go through RiskQueryService): the stored flag, OR too few
 * measured people for the CURRENT threshold (the threshold may have been raised since the row was calculated).
 */
export function isBelowThreshold(row: { suppressed?: boolean | null; measuredCount: number }, minSize: number): boolean {
  return Boolean(row.suppressed) || row.measuredCount < minSize;
}
