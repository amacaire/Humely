// Pure (no Nest / DB / network): how a data-breach lookup is described, sent and read. The network call itself lives in
// hackmyip-breach.provider.ts; everything decidable is here so it can be tested without a network.

/**
 * EXPOSURE_V1 — parameters of the breach monitoring. HackMyIP is a free wrapper over XposedOrNot with a rate limit (60–100 requests a
 * minute, no SLA): the scan is therefore slow on purpose, resumable, and never treats "unavailable" as "clean".
 */
export const EXPOSURE_V1 = {
  version: 'EXPOSURE_V1',
  /** A result is refreshed after this many days (new leaks appear over time). */
  recheckDays: 30,
  /** People checked per job, spaced by `spacingMs` (≈ 35 requests a minute, under the provider's limit). */
  chunkSize: 25,
  spacingMs: 1700,
  requestTimeoutMs: 8000,
  /** After this many consecutive failures the job stops and comes back later, instead of hammering a provider that is down. */
  maxConsecutiveFailures: 4,
  retryAfterFailureMinutes: 30,
  /** After a failed lookup for one person, do not retry before this delay. */
  retryPerPersonMinutes: 60,
  /** Only the first N service names are kept (data minimisation): enough to say what to change. */
  servicesKept: 20,
  // The count threshold is the organisation's confidentiality threshold (privacy-settings.ts), not a constant of this module.
} as const;

export type ExposureLevel = 'NONE' | 'LOW' | 'MEDIUM' | 'HIGH' | 'CRITICAL';
export const EXPOSURE_LEVELS: ExposureLevel[] = ['NONE', 'LOW', 'MEDIUM', 'HIGH', 'CRITICAL'];

export interface PasswordExposure {
  plainText: number;
  weakHash: number;
  strongHash: number;
  unknown: number;
  total: number;
}

export type LookupResult =
  | { outcome: 'CHECKED'; breaches: number; services: string[]; level: ExposureLevel; score: number | null; passwords: PasswordExposure | null }
  /** The provider (or its upstream) could not answer: NOT "no breach". */
  | { outcome: 'UNAVAILABLE'; reason: string }
  | { outcome: 'RATE_LIMITED'; retryAfterSeconds: number }
  /** The address itself was refused (malformed): nothing to retry. */
  | { outcome: 'INVALID' };

const EMAIL = /^[^\s@]{1,64}@[^\s@]{1,255}\.[^\s@]{2,}$/;

/** Only well-formed addresses are ever sent to a third party. */
export const isCheckableEmail = (email: string): boolean => email.length <= 320 && EMAIL.test(email.trim());

export function buildLookupUrl(baseUrl: string, email: string): string {
  return `${baseUrl.replace(/\/+$/, '')}/api/breach?email=${encodeURIComponent(email.trim().toLowerCase())}`;
}

const asCount = (value: unknown): number => (typeof value === 'number' && Number.isFinite(value) && value >= 0 ? Math.floor(value) : 0);

/** The provider's own grading when it is one we know; otherwise derived from its score, then from the number of breaches. */
export function levelOf(apiLevel: unknown, score: number | null, breaches: number): ExposureLevel {
  const known = typeof apiLevel === 'string' ? (apiLevel.toUpperCase() as ExposureLevel) : null;
  if (known && (EXPOSURE_LEVELS as string[]).includes(known)) return breaches === 0 ? 'NONE' : known === 'NONE' ? 'LOW' : known;
  if (breaches === 0) return 'NONE';
  if (score !== null) return score >= 85 ? 'CRITICAL' : score >= 65 ? 'HIGH' : score >= 35 ? 'MEDIUM' : 'LOW';
  return breaches >= 10 ? 'HIGH' : breaches >= 3 ? 'MEDIUM' : 'LOW';
}

function passwordsOf(raw: unknown): PasswordExposure | null {
  if (!raw || typeof raw !== 'object') return null;
  const p = raw as Record<string, unknown>;
  return { plainText: asCount(p.plain_text), weakHash: asCount(p.weak_hash), strongHash: asCount(p.strong_hash), unknown: asCount(p.unknown), total: asCount(p.total) };
}

/**
 * Reads one HTTP answer. The rule that matters: ONLY a well-formed `status: "checked"` answer with a numeric breach count is a result.
 * A 503, an "unavailable" body, a `null` count, a malformed body or a timeout are all UNAVAILABLE — never a reassuring zero.
 */
export function parseLookup(httpStatus: number, body: unknown, retryAfterHeader?: string | null): LookupResult {
  if (httpStatus === 429) {
    const seconds = Number(retryAfterHeader);
    return { outcome: 'RATE_LIMITED', retryAfterSeconds: Number.isFinite(seconds) && seconds > 0 ? Math.min(3600, Math.ceil(seconds)) : 60 };
  }
  if (httpStatus === 400) return { outcome: 'INVALID' };
  if (httpStatus !== 200) return { outcome: 'UNAVAILABLE', reason: `HTTP_${httpStatus}` };
  if (!body || typeof body !== 'object') return { outcome: 'UNAVAILABLE', reason: 'MALFORMED' };
  const root = body as { success?: unknown; data?: unknown };
  const data = root.data && typeof root.data === 'object' ? (root.data as Record<string, unknown>) : null;
  if (root.success !== true || !data) return { outcome: 'UNAVAILABLE', reason: 'MALFORMED' };
  if (data.status !== 'checked') return { outcome: 'UNAVAILABLE', reason: 'UPSTREAM_UNAVAILABLE' };
  if (typeof data.breaches !== 'number' || !Number.isFinite(data.breaches) || data.breaches < 0) return { outcome: 'UNAVAILABLE', reason: 'MALFORMED' };

  const breaches = Math.floor(data.breaches);
  const risk = data.risk && typeof data.risk === 'object' ? (data.risk as Record<string, unknown>) : {};
  const score = typeof risk.score === 'number' && Number.isFinite(risk.score) ? Math.min(100, Math.max(0, Math.round(risk.score))) : null;
  const services = (Array.isArray(data.services) ? data.services : [])
    .filter((s): s is string => typeof s === 'string' && s.length > 0)
    .map((s) => s.slice(0, 80))
    .slice(0, EXPOSURE_V1.servicesKept);
  return { outcome: 'CHECKED', breaches, services, level: levelOf(risk.level, score, breaches), score, passwords: passwordsOf(data.passwords) };
}

// ---------------------------------------------------------------------------------------------
// Settings (per organisation) — the transfer of e-mail addresses to a third party is an explicit, recorded opt-in
// ---------------------------------------------------------------------------------------------

export interface ExposureSettings {
  enabled: boolean;
  /** The administrator acknowledged that addresses are sent to a third-party provider (recorded with who and when). */
  acknowledgedAt: string | null;
  acknowledgedBy: string | null;
}
export const DEFAULT_EXPOSURE_SETTINGS: ExposureSettings = { enabled: false, acknowledgedAt: null, acknowledgedBy: null };

/** Never trusts stored JSON: an enabled flag without a recorded acknowledgement is not enabled. */
export function sanitizeExposureSettings(raw: unknown): ExposureSettings {
  const src = raw && typeof raw === 'object' && !Array.isArray(raw) ? (raw as Record<string, unknown>) : {};
  const acknowledgedAt = typeof src.acknowledgedAt === 'string' && !Number.isNaN(Date.parse(src.acknowledgedAt)) ? src.acknowledgedAt : null;
  const acknowledgedBy = typeof src.acknowledgedBy === 'string' ? src.acknowledgedBy.slice(0, 255) : null;
  return { enabled: src.enabled === true && acknowledgedAt !== null, acknowledgedAt, acknowledgedBy };
}

// ---------------------------------------------------------------------------------------------
// Scheduling decisions
// ---------------------------------------------------------------------------------------------

export interface CheckState {
  status: 'CHECKED' | 'UNAVAILABLE' | 'INVALID';
  emailHash: string;
  checkedAt: Date;
  nextCheckAt: Date | null;
}

/** Who must be (re)checked now: never checked, address changed, refresh date reached, or a failed attempt whose retry delay has passed. */
export function isDue(existing: CheckState | undefined, emailHash: string, now: Date): boolean {
  if (!existing) return true;
  if (existing.emailHash !== emailHash) return true;
  if (existing.status === 'INVALID') return false;
  return existing.nextCheckAt === null || existing.nextCheckAt.getTime() <= now.getTime();
}

export const nextCheckAfter = (result: LookupResult, now: Date): Date | null => {
  const ms = (minutes: number) => now.getTime() + minutes * 60_000;
  if (result.outcome === 'CHECKED') return new Date(ms(EXPOSURE_V1.recheckDays * 24 * 60));
  if (result.outcome === 'INVALID') return null;
  if (result.outcome === 'RATE_LIMITED') return new Date(now.getTime() + result.retryAfterSeconds * 1000);
  return new Date(ms(EXPOSURE_V1.retryPerPersonMinutes));
};

/** Sorting of affected people: worst level, then the presence of a plain-text password, then the number of breaches; ties by id. */
export function compareExposure(a: { level: ExposureLevel; plainText: number; breaches: number; id: string }, b: typeof a): number {
  return EXPOSURE_LEVELS.indexOf(b.level) - EXPOSURE_LEVELS.indexOf(a.level) || Math.min(1, b.plainText) - Math.min(1, a.plainText) || b.breaches - a.breaches || a.id.localeCompare(b.id);
}
