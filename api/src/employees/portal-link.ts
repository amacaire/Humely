// Pure module (Jest-testable): the rules of "Mon espace" links — how long each kind lives and when a person may ask for another.

/** A link sent to the person's own address lives long enough for an occasional visit. */
export const EMAIL_LINK_DAYS = 90;
/** A link minted without that proof (from a course or a recap e-mail, which can be forwarded) only carries the person through. */
export const HOP_LINK_DAYS = 7;
/** Requests per person and per hour: the form must not become a way to flood someone's inbox. */
export const MAX_LINK_REQUESTS_PER_HOUR = 3;
/** One address can exist in several organisations; each gets its own link, within this cap. */
export const MAX_ORGANISATIONS_PER_REQUEST = 5;

/** EMAIL_INVITE: links once embedded in course e-mails, which now point to the entry page instead; existing rows stay valid until they expire. */
export type PortalLinkSource = 'EMAIL_INVITE' | 'EMAIL_REQUEST' | 'COURSE' | 'RECAP' | 'MIGRATED';

const HOP_SOURCES: readonly PortalLinkSource[] = ['COURSE', 'RECAP'];

export const isHopSource = (source: string) => HOP_SOURCES.includes(source as PortalLinkSource);

export function linkExpiry(source: PortalLinkSource, now: Date): Date {
  const days = isHopSource(source) ? HOP_LINK_DAYS : EMAIL_LINK_DAYS;
  return new Date(now.getTime() + days * 86_400_000);
}

export function linkState(link: { expiresAt: Date; revokedAt: Date | null }, now: Date): 'ACTIVE' | 'EXPIRED' | 'REVOKED' {
  if (link.revokedAt) return 'REVOKED';
  return link.expiresAt.getTime() <= now.getTime() ? 'EXPIRED' : 'ACTIVE';
}

export const normalizeEmail = (value: string) => value.trim().toLowerCase();
