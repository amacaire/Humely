import { INVITATION_VALID_DAYS, MAX_INVITATIONS_PER_BATCH, acceptanceOutcome, invitationExpiry, invitationState, isInvitableEmail, normalizeInvitationEmail, splitInvitationEmails } from './invitations';
import { renderInvitationEmail } from './invitation-email';
import { hierarchyViolation, lastOwnerViolation } from './user-authorization-rules';
import { needsStripeCancellation } from '../billing/erasure';
import { DELETION_GRACE_PERIOD_DAYS, computeScheduledDeletionAt } from '../organizations/deletion-schedule';

const NOW = new Date('2026-11-04T10:00:00Z');
const inv = (over: Partial<{ expiresAt: Date; acceptedAt: Date | null; revokedAt: Date | null }> = {}) => ({ expiresAt: new Date(NOW.getTime() + 3600_000), acceptedAt: null, revokedAt: null, ...over });

describe('invitationState', () => {
  it('is PENDING until it expires', () => {
    expect(invitationState(inv(), NOW)).toBe('PENDING');
    expect(invitationState(inv({ expiresAt: new Date(NOW.getTime() - 1) }), NOW)).toBe('EXPIRED');
    expect(invitationState(inv({ expiresAt: NOW }), NOW)).toBe('EXPIRED');
  });
  it('an accepted or withdrawn invitation is never usable again, expired or not', () => {
    expect(invitationState(inv({ acceptedAt: NOW }), NOW)).toBe('ACCEPTED');
    expect(invitationState(inv({ revokedAt: NOW }), NOW)).toBe('REVOKED');
    expect(invitationState(inv({ acceptedAt: NOW, expiresAt: new Date(0) }), NOW)).toBe('ACCEPTED');
  });
  it('lasts exactly INVITATION_VALID_DAYS', () => {
    expect(invitationExpiry(NOW).getTime() - NOW.getTime()).toBe(INVITATION_VALID_DAYS * 86_400_000);
  });
});

describe('invitation addresses', () => {
  it('normalises case and spaces', () => {
    expect(normalizeInvitationEmail('  Marie.Dupont@Exemple.FR ')).toBe('marie.dupont@exemple.fr');
  });
  it('accepts ordinary addresses and rejects the rest', () => {
    expect(isInvitableEmail('a@b.fr')).toBe(true);
    for (const bad of ['', 'a', 'a@b', 'a b@c.fr', 'a@b,c.fr', '<a@b.fr>x', 'a@@b.fr', `${'x'.repeat(251)}@b.fr`]) expect(isInvitableEmail(bad)).toBe(false);
  });
  it('splits pasted text on lines, commas, semicolons and spaces, de-duplicates and keeps the invalid apart', () => {
    const { valid, invalid } = splitInvitationEmails('a@x.fr, B@X.fr;\nc@x.fr  a@x.fr nope <d@x.fr>');
    expect(valid).toEqual(['a@x.fr', 'b@x.fr', 'c@x.fr', 'd@x.fr']);
    expect(invalid).toEqual(['nope']);
  });
  it('a batch is capped', () => {
    expect(MAX_INVITATIONS_PER_BATCH).toBeGreaterThan(1);
  });
});

describe('acceptanceOutcome — what a link may do', () => {
  it('creates an account only when none exists', () => {
    expect(acceptanceOutcome({ exists: false }, 'NONE')).toBe('CREATE_ACCOUNT');
  });
  it('attaches an existing account, or brings back a removed member', () => {
    expect(acceptanceOutcome({ exists: true }, 'NONE')).toBe('JOIN');
    expect(acceptanceOutcome({ exists: true }, 'REMOVED')).toBe('REJOIN');
  });
  it('NEVER touches an active membership — re-using a link cannot raise one’s own role', () => {
    expect(acceptanceOutcome({ exists: true }, 'ACTIVE')).toBe('ALREADY_MEMBER');
  });
});

describe('hierarchyViolation — nobody acts on a member ranked above them', () => {
  it('lets an OWNER act on anyone and peers act on each other', () => {
    expect(hierarchyViolation('OWNER', 'OWNER')).toBeNull();
    expect(hierarchyViolation('OWNER', 'ADMIN')).toBeNull();
    expect(hierarchyViolation('ADMIN', 'ADMIN')).toBeNull();
    expect(hierarchyViolation('ADMIN', 'ANALYST')).toBeNull();
    expect(hierarchyViolation('ANALYST', 'ANALYST')).toBeNull();
  });
  it('an ADMIN cannot touch an OWNER (the audit’s S2)', () => {
    expect(hierarchyViolation('ADMIN', 'OWNER')).toMatch(/propriétaire/);
  });
  it('an ANALYST holding a custom "users.edit" cannot touch an ADMIN or an OWNER', () => {
    expect(hierarchyViolation('ANALYST', 'ADMIN')).toMatch(/supérieur/);
    expect(hierarchyViolation('ANALYST', 'OWNER')).toMatch(/propriétaire/);
  });
});

describe('last owner (per organisation)', () => {
  it('still refuses when nobody else would be an owner', () => {
    expect(lastOwnerViolation(true, 0)).toMatch(/seule propriétaire/);
    expect(lastOwnerViolation(true, 1)).toBeNull();
  });
});

describe('needsStripeCancellation — erasing an organisation must not leave it billed (the audit’s S4)', () => {
  it('no subscription, nothing to do', () => {
    expect(needsStripeCancellation(null, null)).toBe(false);
    expect(needsStripeCancellation(undefined, 'active')).toBe(false);
  });
  it('every live status needs it, including past_due and unknown cache', () => {
    for (const status of ['active', 'trialing', 'past_due', 'unpaid', 'incomplete', 'paused', null]) expect(needsStripeCancellation('sub_1', status)).toBe(true);
  });
  it('an already ended subscription does not', () => {
    expect(needsStripeCancellation('sub_1', 'canceled')).toBe(false);
    expect(needsStripeCancellation('sub_1', 'incomplete_expired')).toBe(false);
  });
});

describe('deletion schedule', () => {
  it('is the request date plus the grace period', () => {
    expect(computeScheduledDeletionAt(NOW).getTime() - NOW.getTime()).toBe(DELETION_GRACE_PERIOD_DAYS * 86_400_000);
  });
});

describe('renderInvitationEmail', () => {
  const base = { url: 'https://app.example.com/invitation?token=abc', organizationName: 'Acme SAS', inviterName: 'Clara Martin', roleLabel: 'Analyste', days: 7, accountExists: false };
  it('says who invites, where, with which role and for how long', () => {
    const mail = renderInvitationEmail(base);
    expect(mail.subject).toContain('Clara Martin');
    expect(mail.subject).toContain('Acme SAS');
    expect(mail.text).toContain('Analyste');
    expect(mail.text).toContain('7 jours');
    expect(mail.text).toContain(base.url);
    expect(mail.html).toContain(`href="${base.url}"`);
  });
  it('tells an existing account that its usual password will be asked', () => {
    expect(renderInvitationEmail({ ...base, accountExists: true }).text).toMatch(/mot de passe habituel/);
    expect(renderInvitationEmail(base).text).toMatch(/choisir votre mot de passe/);
  });
  it('escapes what a malicious organisation or inviter name could inject, and keeps header text on one line', () => {
    const mail = renderInvitationEmail({ ...base, organizationName: '<script>alert(1)</script>\nBcc: x@y.z', inviterName: '"><img src=x>' });
    expect(mail.html).not.toContain('<script>');
    expect(mail.html).not.toMatch(/<img src=x/i);
    expect(mail.html.match(/<img[^>]*src="(?!cid:humely-logo@humely")/gi)).toBeNull();
    expect(mail.subject).not.toMatch(/[\r\n]/);
  });
  it('refuses a non-http(s) link', () => {
    expect(() => renderInvitationEmail({ ...base, url: 'javascript:alert(1)' })).toThrow();
  });
});
