import { normalizeDepartment } from '../../groups/department-rules';

/**
 * Maps a Microsoft Graph user to the minimal set of fields Humely needs. Nothing else from Graph is read or kept:
 * no mailbox, files, Teams, calendars, phone numbers or photos (data minimisation).
 */
export type GraphUser = {
  id?: string | null;
  displayName?: string | null;
  givenName?: string | null;
  surname?: string | null;
  mail?: string | null;
  userPrincipalName?: string | null;
  accountEnabled?: boolean | null;
  jobTitle?: string | null;
  companyName?: string | null;
  department?: string | null;
  /** Secondary addresses. For a guest, this is where the address he was invited with is kept. */
  otherMails?: string[] | null;
  /** Sign-in identities. An `emailAddress` identity carries the address itself. */
  identities?: Array<{ signInType?: string | null; issuerAssignedId?: string | null }> | null;
};

export type DirectoryPerson = {
  externalId: string;
  email: string;
  firstName: string;
  lastName: string;
  active: boolean;
  jobTitle: string | null;
  company: string | null;
  department: string | null;
};

/** The fields requested from Graph. Keep this list in sync with the documentation of the data processed. */
export const GRAPH_USER_SELECT = ['id', 'displayName', 'givenName', 'surname', 'mail', 'otherMails', 'identities', 'userPrincipalName', 'accountEnabled', 'jobTitle', 'companyName', 'department'].join(',');

const EMAIL = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

/**
 * Guest accounts (B2B invitations) carry a sign-in name such as `name_domain.com#EXT#@tenant.onmicrosoft.com`. That is an
 * identifier, not a mailbox: it must never be stored as an address. The original address cannot be reliably rebuilt either.
 */
export function isGuestIdentifier(value: string): boolean {
  return value.toLowerCase().includes('#ext#');
}

export function normalizeEmail(value: string | null | undefined): string | null {
  const email = value?.trim().toLowerCase() ?? '';
  if (isGuestIdentifier(email)) return null;
  return EMAIL.test(email) ? email : null;
}

/** Returns null for records that cannot become a Humely person (no stable id, no usable address). */
export function toDirectoryPerson(user: GraphUser): DirectoryPerson | null {
  const externalId = user.id?.trim();
  if (!externalId) return null;
  // Business mailbox first; then, for guests, the address they were invited with (otherMails, then an emailAddress identity).
  // The sign-in name is only used when it is a real address, never a guest identifier.
  const email =
    normalizeEmail(user.mail)
    ?? (user.otherMails ?? []).map(normalizeEmail).find((value): value is string => value !== null)
    ?? (user.identities ?? []).filter((identity) => identity.signInType === 'emailAddress').map((identity) => normalizeEmail(identity.issuerAssignedId)).find((value): value is string => value !== null)
    ?? normalizeEmail(user.userPrincipalName);
  if (!email) return null;

  const parts = (user.displayName ?? '').trim().split(/\s+/).filter(Boolean);
  const firstName = user.givenName?.trim() || parts[0] || '—';
  const lastName = user.surname?.trim() || parts.slice(1).join(' ') || '—';

  return {
    externalId,
    email,
    firstName,
    lastName,
    active: user.accountEnabled !== false,
    jobTitle: user.jobTitle?.trim() || null,
    company: user.companyName?.trim() || null,
    department: normalizeDepartment(user.department),
  };
}
