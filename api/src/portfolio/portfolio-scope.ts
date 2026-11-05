// Pure (Jest-testable): the SCOPE of a portfolio view — which clients a page looks at.
//
// A scope is a FILTER OF WHAT IS SHOWN, never a grant: it can only narrow the clients the caller already belongs to (every service intersects it with the
// caller's own memberships), it changes no session and writes nothing. An id the caller does not belong to is simply absent from the result, exactly as if it
// did not exist. Two ways to say it: a private tag (every client carrying it), or an explicit list of clients (at most MAX_SCOPE_IDS, so a scope fits in a URL).

export const MAX_SCOPE_IDS = 50;
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/;
const norm = (v: string) => v.normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase();

export type Scope = { ids: string[] | null; tag: string | null };
export const ALL_CLIENTS: Scope = { ids: null, tag: null };

/** From a query string's raw values: ids as an array or a comma-separated string; well-formed, distinct, at most MAX_SCOPE_IDS. Anything else is ignored (never an error). */
export function parseScope(raw: { ids?: unknown; tag?: unknown }): Scope {
  const list = Array.isArray(raw.ids) ? raw.ids : typeof raw.ids === 'string' ? raw.ids.split(',') : [];
  const seen = new Set<string>();
  for (const value of list) { if (typeof value === 'string') { const id = value.trim().toLowerCase(); if (UUID.test(id)) seen.add(id); } }
  const ids = seen.size > 0 ? [...seen].slice(0, MAX_SCOPE_IDS) : null;
  const tag = typeof raw.tag === 'string' && raw.tag.trim() ? raw.tag.trim().slice(0, 30) : null;
  // A tag and a list together would be ambiguous: the explicit list wins.
  return { ids, tag: ids ? null : tag };
}

export const isAllClients = (scope: Scope): boolean => scope.ids === null && scope.tag === null;

export function inScope(item: { id: string; tags?: string[] }, scope: Scope): boolean {
  if (scope.ids) return scope.ids.includes(item.id);
  if (scope.tag) return (item.tags ?? []).some((t) => norm(t) === norm(scope.tag!));
  return true;
}

/** The items inside the scope, in their order. `items` is always the CALLER's own list: the scope can only narrow it. */
export function applyScope<T extends { id: string; tags?: string[] }>(items: T[], scope: Scope): T[] {
  return isAllClients(scope) ? items : items.filter((i) => inScope(i, scope));
}
