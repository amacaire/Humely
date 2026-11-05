// Invitations to join an organisation — the pure rules (Jest-testable, no Nest import): how long a link works, what state an invitation is
// in, how addresses are cleaned and how a batch is split. The service (invitations.service.ts) does the database and the e-mail.

/** A link works for a week: long enough for someone on leave, short enough that a forgotten invitation does not stay open for ever. */
export const INVITATION_VALID_DAYS = 7;
/** Addresses accepted in one batch ("Inviter plusieurs personnes"). */
export const MAX_INVITATIONS_PER_BATCH = 25;
/** Invitations one organisation may create per day: sending mail to third parties must not be a way to spam through Humely. */
export const MAX_INVITATIONS_PER_DAY = 200;
/** How many times one invitation can be re-sent (a flood of e-mails to a third party is a harassment channel). */
export const MAX_INVITATION_SENDS = 5;

export type InvitationState = 'PENDING' | 'EXPIRED' | 'ACCEPTED' | 'REVOKED';

export type InvitationLike = { expiresAt: Date; acceptedAt: Date | null; revokedAt: Date | null };

export function invitationState(invitation: InvitationLike, now: Date = new Date()): InvitationState {
  if (invitation.acceptedAt) return 'ACCEPTED';
  if (invitation.revokedAt) return 'REVOKED';
  return invitation.expiresAt.getTime() <= now.getTime() ? 'EXPIRED' : 'PENDING';
}

export function invitationExpiry(from: Date = new Date()): Date {
  return new Date(from.getTime() + INVITATION_VALID_DAYS * 24 * 60 * 60 * 1000);
}

const EMAIL_SHAPE = /^[^\s@,;<>"]+@[^\s@,;<>"]+\.[^\s@,;<>"]{2,}$/;

export function normalizeInvitationEmail(value: string): string {
  return value.trim().toLowerCase();
}

export function isInvitableEmail(value: string): boolean {
  const email = normalizeInvitationEmail(value);
  return email.length <= 255 && EMAIL_SHAPE.test(email);
}

/** Splits what was typed or pasted (one per line, or separated by commas, semicolons, spaces) into distinct, cleaned addresses. */
export function splitInvitationEmails(raw: string): { valid: string[]; invalid: string[] } {
  const seen = new Set<string>();
  const valid: string[] = [];
  const invalid: string[] = [];
  for (const piece of raw.split(/[\s,;]+/)) {
    const email = normalizeInvitationEmail(piece.replace(/^<|>$/g, ''));
    if (!email || seen.has(email)) continue;
    seen.add(email);
    (isInvitableEmail(email) ? valid : invalid).push(email);
  }
  return { valid, invalid };
}

/** What accepting an invitation does, given the account (if any) and its membership here (if any). A membership that is already ACTIVE is
 * NEVER changed by an invitation: re-using a link must not be a way to raise one's own role. */
export type AcceptanceOutcome = 'CREATE_ACCOUNT' | 'JOIN' | 'REJOIN' | 'ALREADY_MEMBER';
export function acceptanceOutcome(account: { exists: boolean }, membership: 'NONE' | 'ACTIVE' | 'REMOVED'): AcceptanceOutcome {
  if (!account.exists) return 'CREATE_ACCOUNT';
  if (membership === 'ACTIVE') return 'ALREADY_MEMBER';
  return membership === 'REMOVED' ? 'REJOIN' : 'JOIN';
}
