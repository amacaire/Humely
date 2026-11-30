/**
 * The filters of the audit log, read from the query string and made safe — no database in here, so they can be tested alone. Everything is optional;
 * anything unusable (an unknown shape, an impossible date) is ignored rather than refused, so a stale link still opens the log.
 */
import { containsPattern } from '../notifications/notification-rules';

export const AUDIT_ACTOR_MAX = 120;
export const AUDIT_ACTION_CODES_MAX = 60;
/** The platform's own work (recalculations, schedules…) is recorded under this actor: "automatic events". */
export const AUTOMATIC_ACTOR_PREFIX = 'system@';

export type AuditFilters = {
  /** LIKE pattern on the actor's address. */
  actor?: string;
  /** Exact action codes (the action filter). */
  actions: string[];
  /** Free text: matches the actor, or any of the action codes whose label contains it (the labels live in the interface, so it names the codes). */
  text?: { pattern: string; actions: string[] };
  /** Inclusive lower bound / exclusive upper bound. */
  from?: Date;
  to?: Date;
  /** false: leave out the platform's automatic events. */
  automatic: boolean;
};

export type AuditFilterQuery = { actor?: string; actions?: string; q?: string; qActions?: string; from?: string; to?: string; automatic?: string };

const CODE = /^[A-Z][A-Z0-9_]{0,79}$/;

/** A comma-separated list of action codes: only well-formed ones, each once, at most AUDIT_ACTION_CODES_MAX. */
export function parseActionCodes(value: string | undefined): string[] {
  if (!value) return [];
  const out: string[] = [];
  for (const raw of value.split(',')) {
    const code = raw.trim();
    if (CODE.test(code) && !out.includes(code)) out.push(code);
    if (out.length >= AUDIT_ACTION_CODES_MAX) break;
  }
  return out;
}

function parseDate(value: string | undefined): Date | undefined {
  if (!value) return undefined;
  const date = new Date(value);
  // Bounded to a sane range: an absurd year is a typo, not a request.
  return Number.isNaN(date.getTime()) || date.getUTCFullYear() < 2000 || date.getUTCFullYear() > 2100 ? undefined : date;
}

export function parseAuditFilters(query: AuditFilterQuery): AuditFilters {
  const actor = containsPattern((query.actor ?? '').slice(0, AUDIT_ACTOR_MAX));
  const text = containsPattern(query.q);
  let from = parseDate(query.from);
  let to = parseDate(query.to);
  if (from && to && from > to) [from, to] = [to, from];
  return {
    actor: actor ?? undefined,
    actions: parseActionCodes(query.actions),
    text: text ? { pattern: text, actions: parseActionCodes(query.qActions) } : undefined,
    from,
    to,
    automatic: !(query.automatic === 'false' || query.automatic === '0'),
  };
}

/** Whether any filter narrows the log (what the interface says as "filtered"). */
export const isFiltered = (f: AuditFilters) => Boolean(f.actor || f.actions.length || f.text || f.from || f.to || !f.automatic);
