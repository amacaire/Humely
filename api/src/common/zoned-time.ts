// Pure module (Jest-testable): calendar days and months in an IANA time zone, with `Intl` only (no date library).
// Reports count days and months in the ORGANISATION's time zone (organizations.timezone): a click at 00:30 in Paris on
// 1 November belongs to November and to that day — not to 31 October, as it did when everything was cut in UTC.

export type ZonedParts = { year: number; month: number; day: number; hour: number; minute: number; second: number };

const formatters = new Map<string, Intl.DateTimeFormat>();
function formatterFor(timeZone: string) {
  let formatter = formatters.get(timeZone);
  if (!formatter) {
    formatter = new Intl.DateTimeFormat('en-US', { timeZone, hour12: false, year: 'numeric', month: '2-digit', day: '2-digit', hour: '2-digit', minute: '2-digit', second: '2-digit' });
    formatters.set(timeZone, formatter);
  }
  return formatter;
}

export function isValidTimeZone(timeZone: unknown): timeZone is string {
  if (typeof timeZone !== 'string' || timeZone.length === 0) return false;
  try {
    formatterFor(timeZone);
    return true;
  } catch {
    return false;
  }
}

/** The organisation's zone when it is a real IANA zone, UTC otherwise — an unknown value must never break a report. */
export function safeTimeZone(timeZone: string | null | undefined): string {
  return isValidTimeZone(timeZone) ? timeZone : 'UTC';
}

/** A UTC instant read back as wall-clock numbers (month 1–12) in `timeZone`. */
export function getZonedParts(date: Date, timeZone: string): ZonedParts {
  const parts = Object.fromEntries(formatterFor(timeZone).formatToParts(date).map((part) => [part.type, part.value]));
  return {
    year: Number(parts.year),
    month: Number(parts.month),
    day: Number(parts.day),
    // Some engines render midnight as "24" rather than "00" with hour12:false.
    hour: parts.hour === '24' ? 0 : Number(parts.hour),
    minute: Number(parts.minute),
    second: Number(parts.second),
  };
}

/** "9:00 in Europe/Paris on this date" → the UTC instant it is. Guess-then-correct, applied twice so the offset used is the
 * one in force at the result itself (not at the first guess) — exact on daylight-saving days as well. Out-of-range numbers
 * roll over like Date.UTC does (month 13 = January of the next year). */
export function zonedWallClockToUtc(year: number, month: number, day: number, hour: number, minute: number, timeZone: string): Date {
  const target = Date.UTC(year, month - 1, day, hour, minute, 0);
  let result = target;
  for (let pass = 0; pass < 2; pass += 1) {
    const zoned = getZonedParts(new Date(result), timeZone);
    const zonedAsUtc = Date.UTC(zoned.year, zoned.month - 1, zoned.day, zoned.hour, zoned.minute, zoned.second);
    result += target - zonedAsUtc;
  }
  return new Date(result);
}

/** The first instant of a local calendar day (month 1–12; rolls over like Date.UTC). */
export function startOfLocalDay(year: number, month: number, day: number, timeZone: string): Date {
  return zonedWallClockToUtc(year, month, day, 0, 0, timeZone);
}

/** 'YYYY-MM-DD' of the local calendar day an instant falls on. */
export function localDay(date: Date | string, timeZone: string): string {
  const p = getZonedParts(new Date(date), timeZone);
  return `${p.year}-${String(p.month).padStart(2, '0')}-${String(p.day).padStart(2, '0')}`;
}

const QUARTER_HOUR_MS = 15 * 60 * 1000;

/**
 * `localDay` for many instants of one zone: Intl formatting costs ~40 µs a call (1.2 s for a report of 30 000 recipients),
 * so the day is computed once per quarter of an hour — every UTC offset in use is a whole number of quarter hours, so all
 * instants of the same UTC quarter hour fall on the same local day.
 */
export function localDayOf(timeZone: string): (date: Date | string) => string {
  const cache = new Map<number, string>();
  return (date) => {
    const ms = new Date(date).getTime();
    const slot = Math.floor(ms / QUARTER_HOUR_MS);
    let day = cache.get(slot);
    if (day === undefined) {
      day = localDay(new Date(slot * QUARTER_HOUR_MS), timeZone);
      cache.set(slot, day);
    }
    return day;
  };
}

const dateCaches = new Map<string, Map<number, { year: number; month: number; day: number }>>();

/**
 * The local calendar date (month 1–12) of an instant, cached per zone and per quarter of an hour (every UTC offset in use is a
 * whole number of quarter hours): hot paths — the Cyber League ranks thousands of events per request — stay cheap.
 */
export function localDateParts(date: Date, timeZone: string): { year: number; month: number; day: number } {
  let cache = dateCaches.get(timeZone);
  if (!cache) dateCaches.set(timeZone, (cache = new Map()));
  const slot = Math.floor(date.getTime() / QUARTER_HOUR_MS);
  let parts = cache.get(slot);
  if (!parts) {
    const p = getZonedParts(new Date(slot * QUARTER_HOUR_MS), timeZone);
    parts = { year: p.year, month: p.month, day: p.day };
    if (cache.size > 200_000) cache.clear();
    cache.set(slot, parts);
  }
  return parts;
}
