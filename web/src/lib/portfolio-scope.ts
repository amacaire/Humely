// Pure (Vitest-testable): the SCOPE of the portfolio pages — which clients they look at — and how it travels in the URL.
//
// A scope is a FILTER OF WHAT IS SHOWN. It is not a switch of organisation, it grants nothing (the API intersects it with the clients the person already belongs
// to, so an id that is not theirs is simply absent), and it writes nothing. Two ways to say it: a private tag, or an explicit list of clients (at most 50, so it fits
// in a link). It lives in the URL (`?tag=` or `?clients=`): shareable, back-button friendly, no hidden state — and the pages' links carry it so that moving from
// one page to the next keeps what you were looking at.

export const MAX_SCOPE_CLIENTS = 50;
export type Scope = { tag: string | null; ids: string[] };
export const ALL: Scope = { tag: null, ids: [] };
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/;

export const isAll = (s: Scope): boolean => !s.tag && s.ids.length === 0;

/** Reads the scope from URL parameters; whatever is malformed is ignored (the page then shows everything — never an error, never a wider access). */
export function scopeFromParams(params: { get(name: string): string | null }): Scope {
  const ids = [...new Set((params.get('clients') ?? '').split(',').map((v) => v.trim().toLowerCase()).filter((v) => UUID.test(v)))].slice(0, MAX_SCOPE_CLIENTS);
  const tag = (params.get('tag') ?? '').trim().slice(0, 30);
  // An explicit list wins over a tag (the same rule as the API).
  return ids.length > 0 ? { tag: null, ids } : { tag: tag || null, ids: [] };
}

/** The scope as URL parameters, added to (or removed from) a copy of `base`: other parameters are kept as they are. */
export function scopeToParams(scope: Scope, base: URLSearchParams = new URLSearchParams()): URLSearchParams {
  const next = new URLSearchParams(base);
  next.delete('tag'); next.delete('clients');
  if (scope.ids.length > 0) next.set('clients', scope.ids.slice(0, MAX_SCOPE_CLIENTS).join(','));
  else if (scope.tag) next.set('tag', scope.tag);
  return next;
}

/** A link to another page that keeps the scope. */
export function withScope(href: string, scope: Scope): string {
  const q = scopeToParams(scope).toString();
  return q ? `${href}?${q}` : href;
}

/** The parameters the API takes (`ids`, `tag`) — the same meaning, the API's own names. */
export function apiScopeParams(scope: Scope): Record<string, string> {
  return scope.ids.length > 0 ? { ids: scope.ids.join(',') } : scope.tag ? { tag: scope.tag } : {};
}
/** The body fields for the POST routes (report). */
export function apiScopeBody(scope: Scope): { ids?: string[]; tag?: string } {
  return scope.ids.length > 0 ? { ids: scope.ids } : scope.tag ? { tag: scope.tag } : {};
}

/** In words: what the page is looking at. `total` is how many clients the person has in all (for "tous"). */
export function scopeLabel(scope: Scope, total: number | null): string {
  if (scope.ids.length > 0) return `${scope.ids.length} client${scope.ids.length > 1 ? 's' : ''} choisi${scope.ids.length > 1 ? 's' : ''}`;
  if (scope.tag) return `Clients étiquetés « ${scope.tag} »`;
  return total === null ? 'Tous vos clients' : `Tous vos clients (${total})`;
}
