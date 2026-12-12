/**
 * One person as a directory describes them, whatever the directory (Microsoft Entra, Google Workspace). The single shape the
 * employee writer (DirectoryPeopleService) understands: a provider's mapper turns its own record into this, and nothing else of
 * the record goes further.
 */
export type DirectoryPerson = {
  externalId: string;
  email: string;
  firstName: string;
  lastName: string;
  /** False for an account the directory says is off (Entra: disabled; Google: suspended or archived). */
  active: boolean;
  jobTitle: string | null;
  company: string | null;
  department: string | null;
  /** Google Workspace organisational unit ("/Ventes/Paris"). Microsoft has none. */
  orgUnitPath?: string | null;
};

/** Counters of one import or synchronisation run. `held`: people missing from the directory that were NOT deactivated because the disappearance looked abnormal. */
export type SyncCounts = { fetched: number; created: number; updated: number; linked: number; deactivated: number; skipped: number; missing: number; errors: number; held: number };
export const emptyCounts = (): SyncCounts => ({ fetched: 0, created: 0, updated: 0, linked: 0, deactivated: 0, skipped: 0, missing: 0, errors: 0, held: 0 });

export type JobKind = 'SYNC' | 'IMPORT';

/** What importing a directory person would do, shown in the picker. */
export type PickerStatus = 'NEW' | 'ALREADY_IN_HUMELY' | 'REMOVED_IN_HUMELY' | 'ERASED' | 'SAME_EMAIL_EXISTS' | 'DISABLED' | 'NO_EMAIL';

/** The picker rule, shared by every directory: only a new person, or one removed in Humely, can be imported. */
export function pickerStatus(person: { externalId: string; email: string; active: boolean }, known: { active: Set<string>; removed: Set<string>; emailTaken: Set<string>; erased?: Set<string> }): PickerStatus {
  if (known.active.has(person.externalId)) return 'ALREADY_IN_HUMELY';
  if (known.removed.has(person.externalId)) return 'REMOVED_IN_HUMELY';
  // Erased at their request (opposition list, employees/erasure-keys.ts): never offered again (decision of 2026-12-11).
  if (known.erased?.has(person.externalId)) return 'ERASED';
  if (!person.active) return 'DISABLED';
  if (known.emailTaken.has(person.email)) return 'SAME_EMAIL_EXISTS';
  return 'NEW';
}

export const isImportable = (status: PickerStatus) => status === 'NEW' || status === 'REMOVED_IN_HUMELY';

/** The directory a synchronised person comes from, in words (for the messages that say where to change their data). */
export function directoryName(provider: string | null | undefined): string {
  if (provider === 'GOOGLE_WORKSPACE') return 'Google Workspace';
  if (provider === 'MICROSOFT_ENTRA') return 'Microsoft Entra';
  return 'votre annuaire';
}
