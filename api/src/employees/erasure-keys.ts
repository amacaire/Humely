// Pure module (Jest-testable): the opposition list of erased people.
//
// Decided on 2026-12-11. An erasure (GDPR, POST /employees/:id/erase) anonymises the person's row: name, address and directory identity are gone.
// The directory still holds them, so its import picker used to offer them as « Nouveau » — indistinguishable from a real newcomer — and an
// administrator could import them again without knowing. The row now keeps two one-way fingerprints, salted with the organisation (no name, no
// address, nothing that can be read back or matched across organisations): the directory identity and the address. The picker shows such a person as
// « données effacées » and the directory never imports them; adding them back by hand (form, CSV) stays possible when they really come back.

import { createHash } from 'node:crypto';

const fingerprint = (...parts: string[]) => createHash('sha256').update(parts.join('|')).digest('hex');

/** The fingerprint of a directory identity (Microsoft Entra object id, Google Workspace user id), in one organisation. */
export function directoryErasureKey(organizationId: string, provider: string, externalId: string): string {
  return fingerprint(organizationId, 'directory', provider, externalId);
}

/** The fingerprint of an address, in one organisation (case-insensitive). */
export function emailErasureKey(organizationId: string, email: string): string {
  return fingerprint(organizationId, 'email', email.trim().toLowerCase());
}

/** Whether a directory person matches an erased one of this organisation, by either fingerprint. */
export function isErasedPerson(organizationId: string, provider: string, person: { externalId: string; email: string }, erased: { directory: Set<string>; email: Set<string> }): boolean {
  return erased.directory.has(directoryErasureKey(organizationId, provider, person.externalId)) || erased.email.has(emailErasureKey(organizationId, person.email));
}
