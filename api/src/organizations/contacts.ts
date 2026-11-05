// Pure module (Jest-testable): the organisation's contacts (organizations.contacts). Free text for the security contact (an
// address, a phone extension, a team name), an e-mail for the DPO. Never invented by the product: absent = not shown.

export interface OrganizationContacts {
  /** How employees reach the security team, e.g. "securite@acme.fr" or "Équipe SSI, poste 4242". */
  securityContact?: string;
  /** The DPO / GDPR contact's e-mail. */
  dpoContact?: string;
}

export const CONTACT_MAX = 200;

const clean = (v: unknown) => (typeof v === 'string' ? v.replace(/[\u0000-\u001f\u007f]/g, ' ').replace(/\s+/g, ' ').trim() : '');

/** What is stored: known keys only, cleaned, bounded; anything else dropped. */
export function sanitizeContacts(raw: unknown): OrganizationContacts {
  const src = raw && typeof raw === 'object' && !Array.isArray(raw) ? (raw as Record<string, unknown>) : {};
  const out: OrganizationContacts = {};
  const security = clean(src.securityContact).slice(0, CONTACT_MAX);
  const dpo = clean(src.dpoContact).slice(0, CONTACT_MAX);
  if (security) out.securityContact = security;
  if (dpo) out.dpoContact = dpo;
  return out;
}
