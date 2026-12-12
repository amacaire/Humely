// Pure module (Jest-testable): the query-string values of the Employees routes, checked before they reach a query.
//
// Audit of 2026-12-10: a malformed `groupId` or `ids` went straight into a query on a uuid column and came back as a 500 (five routes); `page=abc`
// answered a page « null ». A wrong value is now a 400 that says which one, and an unreadable page or size falls back to the defaults.

/** A value of the query string that cannot be used; the controller answers it as a 400 (kept free of Nest so Jest can load this module). */
export class QueryParamError extends Error {}

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
export const MAX_IDS_IN_QUERY = 5000;

/** A group filter: a group id, « none » (people in no group), or nothing. */
export function parseGroupFilter(raw: string | undefined): string | undefined {
  if (raw === undefined || raw === '') return undefined;
  if (raw === 'none' || UUID.test(raw)) return raw;
  throw new QueryParamError('Groupe invalide.');
}

/** A comma-separated list of employee ids: every value must be an id (a typo is said, never silently dropped from an export), at most MAX_IDS_IN_QUERY. */
export function parseIdList(raw: string | undefined): string[] | undefined {
  if (raw === undefined || raw === '') return undefined;
  const ids = raw.split(',').map((id) => id.trim()).filter(Boolean);
  if (ids.some((id) => !UUID.test(id))) throw new QueryParamError('Identifiant d’employé invalide.');
  if (ids.length > MAX_IDS_IN_QUERY) throw new QueryParamError(`${MAX_IDS_IN_QUERY} employés au plus.`);
  return [...new Set(ids)];
}

/** A page number or a page size: a positive integer, else the fallback (never NaN, never 0 or negative). */
export function positiveInt(raw: string | undefined, fallback: number, max = Number.MAX_SAFE_INTEGER): number {
  const value = Number(raw);
  if (raw === undefined || raw === '' || !Number.isInteger(value) || value < 1) return fallback;
  return Math.min(max, value);
}
