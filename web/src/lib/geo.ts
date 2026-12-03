// Countries and time zones offered by Paramètres → Général — mirror of api/src/common/geo.ts (the API validates the same lists).

export const ISO_COUNTRIES = [
  'AD', 'AE', 'AF', 'AG', 'AI', 'AL', 'AM', 'AO', 'AQ', 'AR', 'AS', 'AT', 'AU', 'AW', 'AX', 'AZ', 'BA', 'BB', 'BD', 'BE', 'BF', 'BG', 'BH', 'BI', 'BJ', 'BL', 'BM', 'BN', 'BO', 'BQ',
  'BR', 'BS', 'BT', 'BV', 'BW', 'BY', 'BZ', 'CA', 'CC', 'CD', 'CF', 'CG', 'CH', 'CI', 'CK', 'CL', 'CM', 'CN', 'CO', 'CR', 'CU', 'CV', 'CW', 'CX', 'CY', 'CZ', 'DE', 'DJ', 'DK', 'DM',
  'DO', 'DZ', 'EC', 'EE', 'EG', 'EH', 'ER', 'ES', 'ET', 'FI', 'FJ', 'FK', 'FM', 'FO', 'FR', 'GA', 'GB', 'GD', 'GE', 'GF', 'GG', 'GH', 'GI', 'GL', 'GM', 'GN', 'GP', 'GQ', 'GR', 'GS',
  'GT', 'GU', 'GW', 'GY', 'HK', 'HM', 'HN', 'HR', 'HT', 'HU', 'ID', 'IE', 'IL', 'IM', 'IN', 'IO', 'IQ', 'IR', 'IS', 'IT', 'JE', 'JM', 'JO', 'JP', 'KE', 'KG', 'KH', 'KI', 'KM', 'KN',
  'KP', 'KR', 'KW', 'KY', 'KZ', 'LA', 'LB', 'LC', 'LI', 'LK', 'LR', 'LS', 'LT', 'LU', 'LV', 'LY', 'MA', 'MC', 'MD', 'ME', 'MF', 'MG', 'MH', 'MK', 'ML', 'MM', 'MN', 'MO', 'MP', 'MQ',
  'MR', 'MS', 'MT', 'MU', 'MV', 'MW', 'MX', 'MY', 'MZ', 'NA', 'NC', 'NE', 'NF', 'NG', 'NI', 'NL', 'NO', 'NP', 'NR', 'NU', 'NZ', 'OM', 'PA', 'PE', 'PF', 'PG', 'PH', 'PK', 'PL', 'PM',
  'PN', 'PR', 'PS', 'PT', 'PW', 'PY', 'QA', 'RE', 'RO', 'RS', 'RU', 'RW', 'SA', 'SB', 'SC', 'SD', 'SE', 'SG', 'SH', 'SI', 'SJ', 'SK', 'SL', 'SM', 'SN', 'SO', 'SR', 'SS', 'ST', 'SV',
  'SX', 'SY', 'SZ', 'TC', 'TD', 'TF', 'TG', 'TH', 'TJ', 'TK', 'TL', 'TM', 'TN', 'TO', 'TR', 'TT', 'TV', 'TW', 'TZ', 'UA', 'UG', 'UM', 'US', 'UY', 'UZ', 'VA', 'VC', 'VE', 'VG', 'VI',
  'VN', 'VU', 'WF', 'WS', 'YE', 'YT', 'ZA', 'ZM', 'ZW',
] as const;

export const COUNTRY_DEFAULT_TIME_ZONE: Record<string, string> = {
  FR: 'Europe/Paris', MC: 'Europe/Monaco', BE: 'Europe/Brussels', LU: 'Europe/Luxembourg', CH: 'Europe/Zurich', DE: 'Europe/Berlin', ES: 'Europe/Madrid',
  IT: 'Europe/Rome', PT: 'Europe/Lisbon', NL: 'Europe/Amsterdam', GB: 'Europe/London', IE: 'Europe/Dublin', AT: 'Europe/Vienna', PL: 'Europe/Warsaw',
  SE: 'Europe/Stockholm', DK: 'Europe/Copenhagen', NO: 'Europe/Oslo', FI: 'Europe/Helsinki', GR: 'Europe/Athens', RO: 'Europe/Bucharest', CZ: 'Europe/Prague',
  CA: 'America/Toronto', US: 'America/New_York', BR: 'America/Sao_Paulo', MX: 'America/Mexico_City',
  MA: 'Africa/Casablanca', DZ: 'Africa/Algiers', TN: 'Africa/Tunis', SN: 'Africa/Dakar', CI: 'Africa/Abidjan', CM: 'Africa/Douala', MG: 'Indian/Antananarivo',
  MU: 'Indian/Mauritius', GP: 'America/Guadeloupe', MQ: 'America/Martinique', GF: 'America/Cayenne', RE: 'Indian/Reunion', YT: 'Indian/Mayotte',
  NC: 'Pacific/Noumea', PF: 'Pacific/Tahiti', PM: 'America/Miquelon', WF: 'Pacific/Wallis', BL: 'America/St_Barthelemy', MF: 'America/Marigot',
  IL: 'Asia/Jerusalem', AE: 'Asia/Dubai', IN: 'Asia/Kolkata', SG: 'Asia/Singapore', JP: 'Asia/Tokyo', CN: 'Asia/Shanghai', AU: 'Australia/Sydney',
};

const COUNTRY_SET = new Set<string>(ISO_COUNTRIES);
export const isCountryCode = (value: string) => COUNTRY_SET.has(value);

/** The country a browser time zone most likely means (reverse of the table above). */
export function countryForTimeZone(timeZone: string): string | null {
  const hit = Object.entries(COUNTRY_DEFAULT_TIME_ZONE).find(([, tz]) => tz === timeZone);
  return hit ? hit[0] : null;
}

/** Countries with their name in the interface language (French by default), sorted alphabetically (France first: the product's home market). */
export function countryOptions(language: 'fr' | 'en' = 'fr'): { value: string; label: string }[] {
  let names: Intl.DisplayNames | null = null;
  try { names = new Intl.DisplayNames([language], { type: 'region' }); } catch { names = null; }
  const label = (code: string) => names?.of(code) ?? code;
  const all = ISO_COUNTRIES.map((value) => ({ value, label: label(value) })).sort((a, b) => a.label.localeCompare(b.label, language));
  const france = all.find((c) => c.value === 'FR')!;
  return [france, ...all.filter((c) => c.value !== 'FR')];
}

/** Every IANA zone the browser knows (plus UTC). */
export function timeZoneIds(): string[] {
  const intl = Intl as unknown as { supportedValuesOf?: (key: string) => string[] };
  const ids = intl.supportedValuesOf ? intl.supportedValuesOf('timeZone') : Object.values(COUNTRY_DEFAULT_TIME_ZONE);
  return [...new Set([...ids, 'UTC'])];
}

export function isTimeZone(value: string): boolean {
  if (!value || value.length > 60) return false;
  try { new Intl.DateTimeFormat('en-US', { timeZone: value }); return true; } catch { return false; }
}

/** "UTC+01:00" for a zone right now (DST included). */
export function utcOffsetLabel(timeZone: string, at = new Date()): string {
  try {
    const part = new Intl.DateTimeFormat('en-US', { timeZone, timeZoneName: 'longOffset' }).formatToParts(at).find((p) => p.type === 'timeZoneName')?.value ?? 'GMT';
    return part === 'GMT' ? 'UTC+00:00' : part.replace('GMT', 'UTC');
  } catch {
    return '';
  }
}

/** Whether the zone changes its offset during the year (summer time): its "UTC+01:00" is then true for part of the year only. */
export function zoneObservesDst(timeZone: string, year = new Date().getFullYear()): boolean {
  return utcOffsetLabel(timeZone, new Date(Date.UTC(year, 0, 15))) !== utcOffsetLabel(timeZone, new Date(Date.UTC(year, 6, 15)));
}

/** The browser's own zone (what a new administrator most likely means). */
export function browserTimeZone(): string | null {
  try { return Intl.DateTimeFormat().resolvedOptions().timeZone || null; } catch { return null; }
}

/** Offset (minutes) of `timeZone` from UTC at the instant `at`. */
function offsetMinutes(timeZone: string, at: Date): number {
  const parts = new Intl.DateTimeFormat('en-US', { timeZone, hourCycle: 'h23', year: 'numeric', month: '2-digit', day: '2-digit', hour: '2-digit', minute: '2-digit', second: '2-digit' }).formatToParts(at);
  const get = (t: string) => Number(parts.find((p) => p.type === t)?.value);
  const asUtc = Date.UTC(get('year'), get('month') - 1, get('day'), get('hour'), get('minute'), get('second'));
  return Math.round((asUtc - at.getTime()) / 60_000);
}

/**
 * A wall-clock time typed in a <input type="datetime-local"> ("2026-11-02T09:00"), read in the ORGANISATION's time zone rather
 * than the browser's, as a UTC instant. Two passes so that a date on the other side of a DST change gets the right offset.
 */
export function wallTimeInZoneToUtc(local: string, timeZone: string): Date {
  const m = /^(\d{4})-(\d{2})-(\d{2})T(\d{2}):(\d{2})/.exec(local);
  if (!m || !isTimeZone(timeZone)) return new Date(local);
  const naive = Date.UTC(Number(m[1]), Number(m[2]) - 1, Number(m[3]), Number(m[4]), Number(m[5]));
  let guess = naive - offsetMinutes(timeZone, new Date(naive)) * 60_000;
  guess = naive - offsetMinutes(timeZone, new Date(guess)) * 60_000;
  return new Date(guess);
}

/** The current wall-clock time in `timeZone`, formatted for a datetime-local input's `min`. */
export function nowInZoneForInput(timeZone: string, at = new Date()): string {
  const local = new Date(at.getTime() + offsetMinutes(isTimeZone(timeZone) ? timeZone : 'UTC', at) * 60_000);
  return local.toISOString().slice(0, 16);
}

/** Short city label of a zone for help texts ("Europe/Paris" → "Paris"). */
export const zoneCity = (timeZone: string) => (timeZone.split('/').pop() ?? timeZone).replace(/_/g, ' ');
