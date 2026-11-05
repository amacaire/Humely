import { BadRequestException, ConflictException, ForbiddenException, HttpException, Injectable, Logger, NotFoundException } from '@nestjs/common';
import * as bcrypt from 'bcryptjs';
import { and, desc, eq, gt, isNull, sql } from 'drizzle-orm';
import { DatabaseService } from '../db/database.service';
import { customRoles, organizationInvitations, organizationMembers, organizations, users } from '../db/schema';
import { AuditService } from '../audit/audit.service';
import { EmailService } from '../campaigns/email.service';
import { generateSecureToken, hashToken } from '../common/tokens';
import type { Role } from '../auth/permissions';
import { AcceptInvitationDto, CreateInvitationsDto } from './dto';
import { UsersService, type ActingUser } from './users.service';
import { roleChangeViolation } from './user-authorization-rules';
import { renderInvitationEmail } from './invitation-email';
import { INVITATION_VALID_DAYS, MAX_INVITATIONS_PER_DAY, MAX_INVITATION_SENDS, acceptanceOutcome, invitationExpiry, invitationState, isInvitableEmail, normalizeInvitationEmail } from './invitations';
import { fullName } from './person-name';

const appBase = () => (process.env.APP_URL ?? 'http://localhost:3000').replace(/\/+$/, '');
const ROLE_LABEL: Record<Role, string> = { OWNER: 'Propriétaire', ADMIN: 'Administrateur', ANALYST: 'Analyste' };
/** One answer for every way a link can be unusable (unknown, used, withdrawn, expired): it never says which. */
const INVALID_LINK = 'Cette invitation n’est plus valable : elle a déjà servi, a expiré ou a été annulée. Demandez à la personne qui vous a invité de vous en envoyer une nouvelle.';

export type InvitationResult =
  | { email: string; status: 'SENT' | 'REFRESHED' | 'NOT_SENT'; invitationId: string; _devAcceptUrl?: string }
  | { email: string; status: 'ALREADY_MEMBER' | 'INVALID' | 'TOO_MANY_SENDS' };

type InvitationRow = typeof organizationInvitations.$inferSelect;

/**
 * Adding people to an organisation: an e-mail with a one-time, expiring link — never a password chosen by an administrator. Only the
 * SHA-256 of the token is stored. The access an invitation grants (role, custom role, adjustments, group scope) is checked when it is
 * SENT, by the same rules as editing a member, and again when it is re-sent by someone else. Accepting needs the link AND, for an account
 * that already exists, its own password: an address alone never attaches an existing account to an organisation.
 * Inviting says nothing about accounts elsewhere (an address unknown or known gives the same answer to the inviter).
 */
@Injectable()
export class InvitationsService {
  private readonly logger = new Logger(InvitationsService.name);

  constructor(
    private readonly database: DatabaseService,
    private readonly users: UsersService,
    private readonly audit: AuditService,
    private readonly email: EmailService,
  ) {}

  private toView(row: InvitationRow, now = new Date()) {
    return {
      id: row.id,
      email: row.email,
      role: row.role as Role,
      customRoleId: row.customRoleId,
      state: invitationState(row, now),
      invitedByName: row.invitedByName,
      expiresAt: row.expiresAt.toISOString(),
      lastSentAt: row.lastSentAt.toISOString(),
      sendCount: row.sendCount,
      canResend: row.sendCount < MAX_INVITATION_SENDS,
      createdAt: row.createdAt.toISOString(),
    };
  }

  /** The organisation's invitations still open or expired (accepted and withdrawn ones are history, in the audit log). */
  async list(organizationId: string) {
    const rows = await this.database.client
      .select()
      .from(organizationInvitations)
      .where(and(eq(organizationInvitations.organizationId, organizationId), isNull(organizationInvitations.acceptedAt), isNull(organizationInvitations.revokedAt)))
      .orderBy(desc(organizationInvitations.createdAt));
    const now = new Date();
    return rows.map((row) => this.toView(row, now));
  }

  async invite(organizationId: string, actor: ActingUser, input: CreateInvitationsDto): Promise<{ results: InvitationResult[] }> {
    // The access first: nothing is sent when the actor may not hand it out.
    const { scopedGroupIds } = await this.users.prepareAccessGrant(organizationId, actor, input);
    const [inviter] = await this.database.client.select({ name: users.name }).from(users).where(eq(users.id, actor.sub));
    const [organization] = await this.database.client.select({ name: organizations.name }).from(organizations).where(eq(organizations.id, organizationId));
    if (!organization) throw new NotFoundException('Organisation introuvable.');
    const roleLabel = await this.roleLabel(organizationId, input.role, input.customRoleId);

    // A daily ceiling per organisation (counting what was already created in the last 24 h): invitations send e-mail to third parties.
    const [recent] = await this.database.client
      .select({ count: sql<number>`count(*)` })
      .from(organizationInvitations)
      .where(and(eq(organizationInvitations.organizationId, organizationId), gt(organizationInvitations.createdAt, new Date(Date.now() - 24 * 60 * 60 * 1000))));
    if (Number(recent?.count ?? 0) + input.emails.length > MAX_INVITATIONS_PER_DAY) {
      throw new HttpException(`Limite atteinte : ${MAX_INVITATIONS_PER_DAY} invitations par jour et par organisation. Réessayez demain.`, 429);
    }

    const results: InvitationResult[] = [];
    const seen = new Set<string>();
    for (const raw of input.emails) {
      const email = normalizeInvitationEmail(raw);
      if (seen.has(email)) continue;
      seen.add(email);
      if (!isInvitableEmail(email)) { results.push({ email: raw.trim(), status: 'INVALID' }); continue; }
      if (await this.isActiveMember(organizationId, email)) { results.push({ email, status: 'ALREADY_MEMBER' }); continue; }

      const token = generateSecureToken();
      const now = new Date();
      const fields = {
        role: input.role,
        customRoleId: input.customRoleId ?? null,
        permissionGrants: input.permissionGrants ?? [],
        permissionRevokes: input.permissionRevokes ?? [],
        scopedGroupIds,
        tokenHash: hashToken(token),
        invitedBy: actor.sub,
        invitedByName: inviter?.name ?? actor.email,
        expiresAt: invitationExpiry(now),
        lastSentAt: now,
      };
      const [live] = await this.database.client
        .select()
        .from(organizationInvitations)
        .where(and(eq(organizationInvitations.organizationId, organizationId), sql`lower(${organizationInvitations.email}) = ${email}`, isNull(organizationInvitations.acceptedAt), isNull(organizationInvitations.revokedAt)));
      let row: InvitationRow;
      let refreshed = false;
      if (live) {
        if (live.sendCount >= MAX_INVITATION_SENDS) { results.push({ email, status: 'TOO_MANY_SENDS' }); continue; }
        // Inviting again refreshes the live invitation: a new link, the old one is void.
        [row] = await this.database.client.update(organizationInvitations).set({ ...fields, sendCount: live.sendCount + 1 }).where(eq(organizationInvitations.id, live.id)).returning();
        refreshed = true;
      } else {
        [row] = await this.database.client.insert(organizationInvitations).values({ organizationId, email, ...fields }).returning();
      }
      await this.audit.record({ organizationId, actorEmail: actor.email, action: 'MEMBER_INVITED', resourceType: 'invitation', resourceId: row.id, metadata: { role: row.role, customRoleId: row.customRoleId, refreshed, expiresAt: row.expiresAt.toISOString() } });

      const delivered = await this.send(organizationId, email, token, { organizationName: organization.name, inviterName: inviter?.name ?? '', roleLabel });
      results.push({ email, invitationId: row.id, status: delivered ? (refreshed ? 'REFRESHED' : 'SENT') : 'NOT_SENT', ...this.devLink(token) });
    }
    return { results };
  }

  /**
   * What `invite()` WOULD answer for each address, without writing, sending or recording anything (a preview is not an attempt). Same order of
   * checks: the right to hand out this role first (a refusal throws exactly as invite() does, minus the denial entry), then each address.
   */
  async previewInvite(organizationId: string, actor: ActingUser, input: { emails: string[]; role: Role }): Promise<{ results: Array<{ email: string; status: 'WOULD_SEND' | 'WOULD_REFRESH' | 'ALREADY_MEMBER' | 'INVALID' | 'TOO_MANY_SENDS' }> }> {
    const violation = roleChangeViolation(actor, input.role);
    if (violation) throw new ForbiddenException(violation);
    const results: Array<{ email: string; status: 'WOULD_SEND' | 'WOULD_REFRESH' | 'ALREADY_MEMBER' | 'INVALID' | 'TOO_MANY_SENDS' }> = [];
    const seen = new Set<string>();
    for (const raw of input.emails) {
      const email = normalizeInvitationEmail(raw);
      if (seen.has(email)) continue;
      seen.add(email);
      if (!isInvitableEmail(email)) { results.push({ email: raw.trim(), status: 'INVALID' }); continue; }
      if (await this.isActiveMember(organizationId, email)) { results.push({ email, status: 'ALREADY_MEMBER' }); continue; }
      const [live] = await this.database.client.select({ sendCount: organizationInvitations.sendCount }).from(organizationInvitations)
        .where(and(eq(organizationInvitations.organizationId, organizationId), sql`lower(${organizationInvitations.email}) = ${email}`, isNull(organizationInvitations.acceptedAt), isNull(organizationInvitations.revokedAt)));
      results.push({ email, status: live ? (live.sendCount >= MAX_INVITATION_SENDS ? 'TOO_MANY_SENDS' : 'WOULD_REFRESH') : 'WOULD_SEND' });
    }
    return { results };
  }

  /** A new link for an open or expired invitation. Re-checked against the RESENDER's own authority: an invitation made by an owner is not
   * a way for someone with less scope to hand out the same access. */
  async resend(organizationId: string, actor: ActingUser, id: string): Promise<InvitationResult> {
    const live = await this.findLive(organizationId, id);
    if (live.sendCount >= MAX_INVITATION_SENDS) throw new ConflictException('Cette invitation a déjà été renvoyée plusieurs fois : annulez-la et créez-en une nouvelle si besoin.');
    await this.users.prepareAccessGrant(organizationId, actor, { role: live.role as Role, permissionGrants: live.permissionGrants as string[], permissionRevokes: live.permissionRevokes as string[], customRoleId: live.customRoleId, scopedGroupIds: live.scopedGroupIds as string[] | null });
    if (await this.isActiveMember(organizationId, live.email)) throw new ConflictException('Cette personne est déjà membre de l’organisation.');

    const token = generateSecureToken();
    const now = new Date();
    const [row] = await this.database.client
      .update(organizationInvitations)
      .set({ tokenHash: hashToken(token), expiresAt: invitationExpiry(now), lastSentAt: now, sendCount: live.sendCount + 1 })
      .where(eq(organizationInvitations.id, live.id))
      .returning();
    await this.audit.record({ organizationId, actorEmail: actor.email, action: 'MEMBER_INVITATION_RESENT', resourceType: 'invitation', resourceId: row.id, metadata: { sendCount: row.sendCount } });
    const [organization] = await this.database.client.select({ name: organizations.name }).from(organizations).where(eq(organizations.id, organizationId));
    const delivered = await this.send(organizationId, row.email, token, { organizationName: organization?.name ?? '', inviterName: row.invitedByName, roleLabel: await this.roleLabel(organizationId, row.role as Role, row.customRoleId) });
    return { email: row.email, invitationId: row.id, status: delivered ? 'SENT' : 'NOT_SENT', ...this.devLink(token) };
  }

  async revoke(organizationId: string, actor: ActingUser, id: string) {
    const live = await this.findLive(organizationId, id);
    await this.database.client.update(organizationInvitations).set({ revokedAt: new Date() }).where(eq(organizationInvitations.id, live.id));
    await this.audit.record({ organizationId, actorEmail: actor.email, action: 'MEMBER_INVITATION_REVOKED', resourceType: 'invitation', resourceId: live.id, metadata: { role: live.role } });
    return { id: live.id, revoked: true };
  }

  // --- Public side (no session: the link is the secret) -------------------------------------------------------------------------

  /** What the page behind the link shows before anything is typed. Nothing but what the recipient needs; an unusable link says one thing. */
  async preview(token: string) {
    const invitation = await this.usable(token);
    const [organization] = await this.database.client.select({ name: organizations.name }).from(organizations).where(eq(organizations.id, invitation.organizationId));
    const [account] = await this.database.client.select({ id: users.id }).from(users).where(eq(users.email, invitation.email));
    return {
      organizationName: organization?.name ?? '',
      email: invitation.email,
      inviterName: invitation.invitedByName,
      roleLabel: await this.roleLabel(invitation.organizationId, invitation.role as Role, invitation.customRoleId),
      expiresAt: invitation.expiresAt.toISOString(),
      accountExists: Boolean(account),
    };
  }

  async accept(token: string, input: AcceptInvitationDto) {
    const invitation = await this.usable(token);
    const [account] = await this.database.client.select().from(users).where(eq(users.email, invitation.email));
    let newPasswordHash: string | null = null;
    if (account) {
      if (!account.isActive) throw new BadRequestException({ code: 'INVITATION_INVALID', message: INVALID_LINK });
      // 403, not 401: a 401 makes the app drop a session — a mistyped password must not sign anyone out.
      if (!(await bcrypt.compare(input.password, account.passwordHash))) throw new ForbiddenException({ code: 'INVALID_PASSWORD', message: 'Mot de passe incorrect.' });
    } else {
      if (!input.firstName?.trim() || !input.lastName?.trim()) throw new BadRequestException('Indiquez votre prénom et votre nom.');
      newPasswordHash = await bcrypt.hash(input.password, 10);
    }

    const done = await this.database.client.transaction(async (tx) => {
      // The invitation is claimed under a row lock: two tabs using the same link cannot both create the access.
      const [locked] = await tx.select().from(organizationInvitations).where(eq(organizationInvitations.id, invitation.id)).for('update');
      if (!locked || invitationState(locked) !== 'PENDING') throw new BadRequestException({ code: 'INVITATION_INVALID', message: INVALID_LINK });

      let userId = account?.id ?? null;
      let membership: 'NONE' | 'ACTIVE' | 'REMOVED' = 'NONE';
      if (userId) {
        const [existing] = await tx.select({ status: organizationMembers.status }).from(organizationMembers).where(and(eq(organizationMembers.userId, userId), eq(organizationMembers.organizationId, locked.organizationId)));
        if (existing) membership = existing.status;
      }
      const outcome = acceptanceOutcome({ exists: Boolean(account) }, membership);

      const access = { role: locked.role, permissionGrants: locked.permissionGrants as string[], permissionRevokes: locked.permissionRevokes as string[], customRoleId: locked.customRoleId, scopedGroupIds: locked.scopedGroupIds as string[] | null };
      if (outcome === 'CREATE_ACCOUNT') {
        try {
          const [created] = await tx.insert(users).values({
            organizationId: locked.organizationId,
            email: locked.email,
            firstName: input.firstName!.trim(),
            lastName: input.lastName!.trim(),
            name: fullName(input.firstName!.trim(), input.lastName!.trim()),
            passwordHash: newPasswordHash!,
            role: locked.role,
          }).returning({ id: users.id });
          userId = created.id;
        } catch (error) {
          if ((error as { cause?: { code?: string }; code?: string }).cause?.code === '23505' || (error as { code?: string }).code === '23505') throw new ConflictException('Un compte existe déjà avec cette adresse : ouvrez de nouveau le lien pour confirmer avec votre mot de passe.');
          throw error;
        }
        await tx.insert(organizationMembers).values({ organizationId: locked.organizationId, userId, ...access });
      } else if (outcome === 'JOIN') {
        await tx.insert(organizationMembers).values({ organizationId: locked.organizationId, userId: userId!, ...access });
      } else if (outcome === 'REJOIN') {
        await tx.update(organizationMembers).set({ status: 'ACTIVE', removedAt: null, ...access }).where(and(eq(organizationMembers.userId, userId!), eq(organizationMembers.organizationId, locked.organizationId)));
      }
      // ALREADY_MEMBER: nothing changes — an invitation never alters an existing, active membership (it could raise one's own role).
      await tx.update(organizationInvitations).set({ acceptedAt: new Date(), acceptedBy: userId }).where(eq(organizationInvitations.id, locked.id));
      return { outcome, organizationId: locked.organizationId, userId: userId!, role: locked.role };
    });

    await this.audit.record({ organizationId: done.organizationId, actorEmail: invitation.email, action: 'MEMBER_INVITATION_ACCEPTED', resourceType: 'user', resourceId: done.userId, metadata: { outcome: done.outcome, role: done.role } });
    const [organization] = await this.database.client.select({ name: organizations.name }).from(organizations).where(eq(organizations.id, done.organizationId));
    return { email: invitation.email, organizationName: organization?.name ?? '', accountCreated: done.outcome === 'CREATE_ACCOUNT', alreadyMember: done.outcome === 'ALREADY_MEMBER' };
  }

  // --- helpers --------------------------------------------------------------------------------------------------------------------

  /** The invitation behind a link, only while it is usable — and only while its organisation exists and is not being erased. */
  private async usable(token: string): Promise<InvitationRow> {
    if (typeof token !== 'string' || token.length < 20 || token.length > 200) throw new BadRequestException({ code: 'INVITATION_INVALID', message: INVALID_LINK });
    const [invitation] = await this.database.client.select().from(organizationInvitations).where(eq(organizationInvitations.tokenHash, hashToken(token)));
    if (!invitation || invitationState(invitation) !== 'PENDING') throw new BadRequestException({ code: 'INVITATION_INVALID', message: INVALID_LINK });
    const [organization] = await this.database.client.select({ deletionRequestedAt: organizations.deletionRequestedAt }).from(organizations).where(eq(organizations.id, invitation.organizationId));
    if (!organization || organization.deletionRequestedAt) throw new BadRequestException({ code: 'INVITATION_INVALID', message: INVALID_LINK });
    return invitation;
  }

  private async findLive(organizationId: string, id: string): Promise<InvitationRow> {
    const [row] = await this.database.client
      .select()
      .from(organizationInvitations)
      .where(and(eq(organizationInvitations.id, id), eq(organizationInvitations.organizationId, organizationId), isNull(organizationInvitations.acceptedAt), isNull(organizationInvitations.revokedAt)));
    if (!row) throw new NotFoundException('Invitation introuvable.');
    return row;
  }

  private async isActiveMember(organizationId: string, email: string): Promise<boolean> {
    const [row] = await this.database.client
      .select({ id: organizationMembers.id })
      .from(organizationMembers)
      .innerJoin(users, eq(users.id, organizationMembers.userId))
      .where(and(eq(organizationMembers.organizationId, organizationId), eq(organizationMembers.status, 'ACTIVE'), eq(users.email, email)));
    return Boolean(row);
  }

  private async roleLabel(organizationId: string, role: Role, customRoleId?: string | null): Promise<string> {
    if (customRoleId) {
      const [custom] = await this.database.client.select({ name: customRoles.name }).from(customRoles).where(and(eq(customRoles.id, customRoleId), eq(customRoles.organizationId, organizationId)));
      if (custom) return custom.name;
    }
    return ROLE_LABEL[role];
  }

  /** Whether the mail was handed to a transport. Never throws: an invitation that could not be e-mailed stays open and can be re-sent. */
  private async send(organizationId: string, to: string, token: string, context: { organizationName: string; inviterName: string; roleLabel: string }): Promise<boolean> {
    try {
      const [account] = await this.database.client.select({ id: users.id }).from(users).where(eq(users.email, to));
      const mail = renderInvitationEmail({ url: `${appBase()}/invitation?token=${encodeURIComponent(token)}`, days: INVITATION_VALID_DAYS, accountExists: Boolean(account), ...context });
      return (await this.email.sendTransactional({ organizationId, to, subject: mail.subject, html: mail.html, text: mail.text })).delivered;
    } catch (error) {
      this.logger.warn(`invitation e-mail not sent (org=${organizationId}): ${(error as Error).message}`);
      return false;
    }
  }

  /** Development and tests only (same convention as a campaign's `_devTrackingUrls`): the link, so a test can accept without a mailbox.
   * Never present in production — otherwise the inviter would hold the key to the invitee's account. */
  private devLink(token: string): { _devAcceptUrl?: string } {
    return process.env.NODE_ENV !== 'production' ? { _devAcceptUrl: `${appBase()}/invitation?token=${encodeURIComponent(token)}` } : {};
  }
}
