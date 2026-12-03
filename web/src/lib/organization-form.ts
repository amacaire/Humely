// Pure (Vitest-testable): the rules of the "Créer une organisation" form — what is a valid name, where a new organisation is by default, how the
// time zone follows the country. The API validates the same things (api/src/organizations/dto.ts); this only spares a round trip.
import { COUNTRY_DEFAULT_TIME_ZONE, countryForTimeZone, isTimeZone } from './geo';
import { tr, tx } from './i18n';
import { fold } from './palette-match';

export const ORGANIZATION_NAME_MIN = 2;
export const ORGANIZATION_NAME_MAX = 120;

/** What is sent: inner runs of spaces collapsed, ends trimmed (the API does the same). */
export const normalizeOrganizationName = (raw: string): string => raw.replace(/\s+/g, ' ').trim();

export function organizationNameError(raw: string): string | null {
  const name = normalizeOrganizationName(raw);
  if (name.length === 0) return tr('Donnez un nom à l’organisation.');
  if (name.length < ORGANIZATION_NAME_MIN) return tr('Le nom doit contenir au moins {min} caractères.', { min: ORGANIZATION_NAME_MIN });
  if (name.length > ORGANIZATION_NAME_MAX) return tr('Le nom ne doit pas dépasser {max} caractères.', { max: ORGANIZATION_NAME_MAX });
  return null;
}

export type Location = { country: string; timezone: string };
const FALLBACK: Location = { country: 'FR', timezone: 'Europe/Paris' };

/**
 * Where a new organisation is, until the person says otherwise: the browser's own zone WHEN it belongs to a country we know (the pair is then
 * coherent), else France — the product's home market. A browser in UTC, or in a zone with no country in the table, never gives "France + UTC".
 */
export function defaultLocation(browserZone: string | null | undefined): Location {
  if (browserZone && isTimeZone(browserZone)) {
    const country = countryForTimeZone(browserZone);
    if (country) return { country, timezone: browserZone };
  }
  return FALLBACK;
}

/** The zone after the country changed: the country's usual one, unless the person chose a zone by hand (then theirs stays). */
export function timezoneAfterCountry(country: string, current: string, chosenByHand: boolean): string {
  if (chosenByHand) return current;
  return COUNTRY_DEFAULT_TIME_ZONE[country] ?? current;
}

export const timezoneError = (zone: string): string | null => (isTimeZone(zone) ? null : tr('Choisissez un fuseau de la liste (ex. Europe/Paris).'));

/** The owner's address: same shape the invitation accepts (no list, no display name). Empty is fine: the invitation is optional. */
const OWNER_EMAIL = /^[^\s@,;<>"]+@[^\s@,;<>"]+\.[^\s@,;<>"]{2,}$/;
export const ownerEmailValid = (raw: string): boolean => OWNER_EMAIL.test(raw.trim().toLowerCase());
export const ownerEmailError = (raw: string): string | null => (raw.trim() && !ownerEmailValid(raw) ? tr('Adresse e-mail illisible.') : null);

/** The countries matching what was typed (name, accents and case aside — "cote" finds "Côte d’Ivoire"); the whole list when nothing is typed. */
export function filterCountries<T extends { label: string }>(options: T[], query: string): T[] {
  const needle = fold(query.trim());
  return needle ? options.filter((o) => fold(o.label).includes(needle)) : options;
}

/**
 * What "reprendre les réglages d'un client" brings, and what it never does — the two lists the form shows, mirroring the API's allow-list
 * (api/src/organizations/organization-template.ts: buildTemplatePatch). A setting the model has left at its defaults is not copied either.
 */
export const TEMPLATE_COPIED: string[] = [
  tx('Horaires d’envoi'),
  tx('Formation (sans les cours obligatoires)'),
  tx('Confidentialité des chiffres'),
  tx('Cyber League'),
  tx('Double authentification'),
  tx('Assistant Humely'),
];
export const TEMPLATE_NEVER: string[] = [
  tx('Employés'),
  tx('Accès et membres'),
  tx('Contacts'),
  tx('Réglages d’envoi (SMTP)'),
  tx('Annuaires connectés'),
  tx('Campagnes et contenus'),
];
