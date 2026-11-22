import { normalizeDepartment } from '../../groups/department-rules';
import type { DirectoryPerson } from '../directory/directory-person';

/**
 * Maps a Google Directory API user to the minimal set of fields Humely needs. Nothing else is requested (the `fields` parameter below):
 * no phone numbers, addresses, photos, recovery e-mail, custom schemas, login times or 2-Step Verification state (data minimisation).
 */
export type GoogleUser = {
  id?: string | null;
  primaryEmail?: string | null;
  name?: { givenName?: string | null; familyName?: string | null; fullName?: string | null } | null;
  suspended?: boolean | null;
  archived?: boolean | null;
  orgUnitPath?: string | null;
  customerId?: string | null;
  organizations?: Array<{ title?: string | null; department?: string | null; name?: string | null; primary?: boolean | null }> | null;
};

/** The user fields requested from Google (partial response). Keep in sync with docs/integrations/google-workspace.md, section 5. */
export const GOOGLE_USER_FIELDS = 'id,primaryEmail,name(givenName,familyName,fullName),suspended,archived,orgUnitPath,customerId,organizations(title,department,name,primary)';

const EMAIL = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

export function normalizeGoogleEmail(value: string | null | undefined): string | null {
  const email = value?.trim().toLowerCase() ?? '';
  return EMAIL.test(email) ? email : null;
}

const clip = (value: string | null | undefined, max: number) => {
  const text = value?.trim();
  return text ? text.slice(0, max) : null;
};

/** Returns null for records that cannot become a Humely person (no stable id, no usable address). */
export function toDirectoryPerson(user: GoogleUser): DirectoryPerson | null {
  const externalId = user.id?.trim();
  if (!externalId || !/^\d{1,32}$/.test(externalId)) return null;
  const email = normalizeGoogleEmail(user.primaryEmail);
  if (!email) return null;

  const parts = (user.name?.fullName ?? '').trim().split(/\s+/).filter(Boolean);
  const firstName = clip(user.name?.givenName, 120) ?? parts[0] ?? '—';
  const lastName = clip(user.name?.familyName, 120) ?? (parts.slice(1).join(' ') || '—');
  // The primary organisation entry carries the job title, department and company; otherwise the first one.
  const organization = user.organizations?.find((entry) => entry?.primary) ?? user.organizations?.[0] ?? null;

  return {
    externalId,
    email,
    firstName,
    lastName,
    // A suspended account (blocked by an administrator) and an archived one (former employee, licence released) are no longer in the company.
    active: user.suspended !== true && user.archived !== true,
    jobTitle: clip(organization?.title, 255),
    company: clip(organization?.name, 255),
    department: normalizeDepartment(organization?.department ?? null),
    orgUnitPath: clip(user.orgUnitPath, 255),
  };
}
