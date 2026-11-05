// Pure module (Jest-testable): the countries and time zones an organisation can choose, shared by the API validation and,
// mirrored in web/src/lib/geo.ts, by the settings form. A country is an ISO 3166-1 alpha-2 code (the column is varchar(2));
// a time zone is an IANA identifier the runtime knows (Intl), never free text.

/** ISO 3166-1 alpha-2 codes (officially assigned). */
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

const COUNTRY_SET = new Set<string>(ISO_COUNTRIES);
export const isCountryCode = (value: unknown): value is string => typeof value === 'string' && COUNTRY_SET.has(value);

/**
 * The time zone proposed when a country is picked (its capital's, or the most populated one for countries spanning several:
 * the administrator can always choose another). Countries absent here get no suggestion.
 */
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

/** The country a browser time zone most likely means (reverse of the table above; first country wins). */
export function countryForTimeZone(timeZone: string): string | null {
  const hit = Object.entries(COUNTRY_DEFAULT_TIME_ZONE).find(([, tz]) => tz === timeZone);
  return hit ? hit[0] : null;
}

let zones: Set<string> | null = null;
/** Every IANA time zone the runtime knows, plus 'UTC' (not always listed by Intl but always accepted by it). */
export function knownTimeZones(): Set<string> {
  if (!zones) {
    const intl = Intl as unknown as { supportedValuesOf?: (key: string) => string[] };
    zones = new Set([...(intl.supportedValuesOf ? intl.supportedValuesOf('timeZone') : []), 'UTC']);
  }
  return zones;
}

/** A valid IANA identifier: listed by the runtime, or at least accepted by Intl (aliases such as 'Europe/Kiev'). */
export function isTimeZone(value: unknown): value is string {
  if (typeof value !== 'string' || value.length === 0 || value.length > 60) return false;
  if (knownTimeZones().has(value)) return true;
  try {
    new Intl.DateTimeFormat('en-US', { timeZone: value });
    return true;
  } catch {
    return false;
  }
}
