// Pure module (Jest-testable): a person's name, as typed in two parts and composed for display.

/** Each part's maximum: two of them and the space between always fit `users.name` (varchar 255). */
export const NAME_PART_MAX = 120;

/** Trims and collapses inner runs of spaces — "  Marie   Claire " is "Marie Claire". Non-strings pass through untouched
 * (the validator reports them). Used as a class-transformer @Transform on every DTO that carries a name part. */
export function normalizeNamePart(value: unknown): unknown {
  return typeof value === 'string' ? value.replace(/\s+/g, ' ').trim() : value;
}

/** The full name everything displays: "first last", or the only part there is. */
export function fullName(firstName: string, lastName: string): string {
  return `${firstName} ${lastName}`.trim();
}

/** A name typed in ONE field (the signup form): its first word is the first name, the rest the last name. Only a starting
 * point — the person corrects it in their profile, where each part is then stored as typed. */
export function splitFullName(name: string): { firstName: string; lastName: string } {
  const normalized = String(normalizeNamePart(name));
  const space = normalized.indexOf(' ');
  const firstName = (space === -1 ? normalized : normalized.slice(0, space)).slice(0, NAME_PART_MAX);
  const lastName = (space === -1 ? '' : normalized.slice(space + 1)).slice(0, NAME_PART_MAX);
  return { firstName, lastName };
}
