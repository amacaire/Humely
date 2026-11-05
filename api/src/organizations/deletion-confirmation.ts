// Pure module (Jest-testable): the typed confirmation of an organisation's deletion request.

const normalise = (value: string) => value.normalize('NFC').replace(/\s+/g, ' ').trim().toLocaleLowerCase('fr');

/** The name typed matches the organisation's — ignoring case and surrounding/duplicated spaces, never a partial match. */
export function deletionNameMatches(typed: unknown, organizationName: string): boolean {
  if (typeof typed !== 'string') return false;
  const expected = normalise(organizationName);
  return expected.length > 0 && normalise(typed) === expected;
}
