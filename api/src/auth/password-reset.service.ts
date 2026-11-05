import { BadRequestException, Injectable, Logger } from '@nestjs/common';
import * as bcrypt from 'bcryptjs';
import { and, eq, isNull } from 'drizzle-orm';
import { DatabaseService } from '../db/database.service';
import { organizationMembers, passwordResetTokens, users } from '../db/schema';
import { generateSecureToken, hashToken } from '../common/tokens';
import { EmailService } from '../campaigns/email.service';
import { AuditService } from '../audit/audit.service';
import { renderPasswordChangedEmail, renderPasswordResetEmail } from './password-reset-email';

/** How long a link works. Short: it opens the account to whoever reads the mailbox. */
export const RESET_LINK_MINUTES = 30;
/** The same answer whatever the address — never says whether an account exists. */
export const RESET_REQUESTED_MESSAGE = 'Si un compte Humely existe pour cette adresse, un e-mail vient de lui être envoyé avec un lien pour choisir un nouveau mot de passe.';
const INVALID_LINK = 'Ce lien n’est plus valable : il a déjà servi, a expiré ou a été remplacé par une demande plus récente. Demandez-en un nouveau.';

const appBase = () => (process.env.APP_URL ?? 'http://localhost:3000').replace(/\/+$/, '');

/**
 * "Mot de passe oublié". A one-time, expiring link sent to the account's address; only its SHA-256 is stored. Using it sets the
 * new password, voids every other link and ENDS EVERY OPEN SESSION (`users.sessionsValidAfter`) — whoever was signed in with the
 * old password is out. It never bypasses two-factor authentication: signing in afterwards still asks for the code.
 */
@Injectable()
export class PasswordResetService {
  private readonly logger = new Logger(PasswordResetService.name);

  constructor(
    private readonly database: DatabaseService,
    private readonly email: EmailService,
    private readonly audit: AuditService,
  ) {}

  /** Answers at once and identically for any address; the link (if there is an active account) is prepared and sent after the
   * answer, so neither the message nor the response time tells whether the account exists. */
  requestReset(email: string): { message: string } {
    void this.issue(email.trim().toLowerCase()).catch((error: Error) => this.logger.error(`password reset not issued: ${error.message}`));
    return { message: RESET_REQUESTED_MESSAGE };
  }

  private async issue(email: string) {
    const [user] = await this.database.client
      .select({ id: users.id, email: users.email, isActive: users.isActive, organizationId: users.organizationId, lastOrganizationId: users.lastOrganizationId })
      .from(users)
      .where(eq(users.email, email));
    if (!user || !user.isActive) return;
    const token = generateSecureToken();
    const now = new Date();
    await this.database.client.transaction(async (tx) => {
      // Asking again voids the previous links: only the latest e-mail works.
      await tx.update(passwordResetTokens).set({ usedAt: now }).where(and(eq(passwordResetTokens.userId, user.id), isNull(passwordResetTokens.usedAt)));
      await tx.insert(passwordResetTokens).values({ userId: user.id, tokenHash: hashToken(token), expiresAt: new Date(now.getTime() + RESET_LINK_MINUTES * 60_000) });
    });
    const mail = renderPasswordResetEmail({ url: `${appBase()}/reset-password?token=${encodeURIComponent(token)}`, minutes: RESET_LINK_MINUTES });
    // Sent through the organisation the person last worked in (its own sending server when it has one).
    await this.email.sendTransactional({ organizationId: user.lastOrganizationId ?? user.organizationId, to: user.email, subject: mail.subject, html: mail.html, text: mail.text });
  }

  async resetPassword(token: string, newPassword: string): Promise<{ message: string }> {
    const now = new Date();
    const [link] = await this.database.client.select().from(passwordResetTokens).where(eq(passwordResetTokens.tokenHash, hashToken(token)));
    if (!link || link.usedAt || link.expiresAt.getTime() <= now.getTime()) throw new BadRequestException({ code: 'RESET_LINK_INVALID', message: INVALID_LINK });
    const [user] = await this.database.client.select({ id: users.id, email: users.email, isActive: users.isActive, organizationId: users.organizationId, lastOrganizationId: users.lastOrganizationId }).from(users).where(eq(users.id, link.userId));
    if (!user || !user.isActive) throw new BadRequestException({ code: 'RESET_LINK_INVALID', message: INVALID_LINK });

    const passwordHash = await bcrypt.hash(newPassword, 10);
    const claimed = await this.database.client.transaction(async (tx) => {
      // Claimed atomically: two tabs using the same link cannot both set a password.
      const [won] = await tx.update(passwordResetTokens).set({ usedAt: now }).where(and(eq(passwordResetTokens.id, link.id), isNull(passwordResetTokens.usedAt))).returning({ id: passwordResetTokens.id });
      if (!won) return false;
      await tx.update(passwordResetTokens).set({ usedAt: now }).where(and(eq(passwordResetTokens.userId, user.id), isNull(passwordResetTokens.usedAt)));
      await tx.update(users).set({ passwordHash, sessionsValidAfter: now }).where(eq(users.id, user.id));
      return true;
    });
    if (!claimed) throw new BadRequestException({ code: 'RESET_LINK_INVALID', message: INVALID_LINK });

    const memberships = await this.database.client.select({ organizationId: organizationMembers.organizationId }).from(organizationMembers)
      .where(and(eq(organizationMembers.userId, user.id), eq(organizationMembers.status, 'ACTIVE')));
    for (const { organizationId } of memberships) {
      await this.audit.record({ organizationId, actorEmail: user.email, action: 'PASSWORD_RESET', resourceType: 'user', resourceId: user.id, metadata: { via: 'email-link' } });
    }
    try {
      const mail = renderPasswordChangedEmail({ at: now });
      await this.email.sendTransactional({ organizationId: user.lastOrganizationId ?? user.organizationId, to: user.email, subject: mail.subject, html: mail.html, text: mail.text });
    } catch (error) {
      this.logger.warn(`password changed e-mail not sent: ${(error as Error).message}`);
    }
    return { message: 'Votre mot de passe a été modifié. Connectez-vous avec le nouveau.' };
  }
}
