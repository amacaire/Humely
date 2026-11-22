import { BadRequestException, Injectable, Logger, NotFoundException } from '@nestjs/common';
import nodemailer from 'nodemailer';
import { eq } from 'drizzle-orm';
import { friendlySmtpError } from './smtp-errors';
import { DatabaseService } from '../db/database.service';
import { senderAddress } from '../common/mail-address';
import { assertSmtpHostAllowed, resolveSmtpTarget, SmtpHostRefused, type SmtpTarget } from './smtp-host-guard';
import { smtpConfigs } from '../db/schema';
import { decryptSecret, encryptSecret } from '../common/crypto';
import { UpsertSmtpConfigDto } from './dto';


export type ResolvedSmtpConfig = {
  host: string;
  port: number;
  encryption: 'NONE' | 'STARTTLS' | 'TLS';
  username: string;
  password: string;
  fromEmail: string;
  fromName: string;
};

@Injectable()
export class SmtpConfigService {
  private readonly logger = new Logger(SmtpConfigService.name);

  constructor(private readonly database: DatabaseService) {}

  /** Safe for the frontend: never includes the password, only whether one is set. */
  async get(organizationId: string) {
    const [config] = await this.database.client.select().from(smtpConfigs).where(eq(smtpConfigs.organizationId, organizationId));
    if (!config) return null;
    const { passwordEncrypted: _passwordEncrypted, ...safe } = config;
    return { ...safe, hasPassword: true };
  }

  async upsert(organizationId: string, input: UpsertSmtpConfigDto) {
    const [existing] = await this.database.client.select().from(smtpConfigs).where(eq(smtpConfigs.organizationId, organizationId));

    if (!existing && !input.password) {
      throw new BadRequestException('Un mot de passe est requis pour la première configuration SMTP.');
    }
    // An address inside this server's own network is refused (SSRF): see smtp-host-guard.ts.
    try {
      await assertSmtpHostAllowed(input.host);
    } catch (error) {
      if (error instanceof SmtpHostRefused) throw new BadRequestException(error.message);
      throw error;
    }

    const passwordEncrypted = input.password ? encryptSecret(input.password) : existing!.passwordEncrypted;

    const values = {
      organizationId,
      host: input.host.trim(),
      port: input.port,
      encryption: input.encryption,
      username: input.username.trim(),
      passwordEncrypted,
      fromEmail: input.fromEmail.trim().toLowerCase(),
      fromName: input.fromName.trim(),
      lastTestStatus: 'UNTESTED' as const,
      lastTestedAt: null,
      lastTestError: null,
      updatedAt: new Date(),
    };

    const [saved] = existing
      ? await this.database.client.update(smtpConfigs).set(values).where(eq(smtpConfigs.organizationId, organizationId)).returning()
      : await this.database.client.insert(smtpConfigs).values(values).returning();

    const { passwordEncrypted: _omit, ...safe } = saved;
    return { ...safe, hasPassword: true };
  }

  async delete(organizationId: string) {
    await this.database.client.delete(smtpConfigs).where(eq(smtpConfigs.organizationId, organizationId));
    return { deleted: true };
  }

  /** Internal use only (EmailService) — the one place the decrypted password is read. */
  async resolveForSending(organizationId: string): Promise<ResolvedSmtpConfig | null> {
    const [config] = await this.database.client.select().from(smtpConfigs).where(eq(smtpConfigs.organizationId, organizationId));
    if (!config) return null;
    return {
      host: config.host,
      port: config.port,
      encryption: config.encryption,
      username: config.username,
      password: decryptSecret(config.passwordEncrypted),
      fromEmail: config.fromEmail,
      fromName: config.fromName,
    };
  }

  /** `pooled`: one connection kept open and reused for many messages (a campaign's delivery), instead of connecting for each one. */
  /**
   * The ONLY way a connection to an organisation's SMTP server is opened: the host is resolved and checked once (smtp-host-guard.ts) and
   * the connection goes to that checked address, the certificate being verified against the configured name. Throws (refused host,
   * unresolvable name) before anything is opened.
   */
  async openTransport(config: ResolvedSmtpConfig, options: { pooled?: boolean } = {}) {
    return this.buildTransport(config, { ...options, target: await resolveSmtpTarget(config.host) });
  }

  /** `pooled`: one connection kept open and reused for many messages (a campaign's delivery), instead of connecting for each one. */
  private buildTransport(config: ResolvedSmtpConfig, options: { pooled?: boolean; target: SmtpTarget }) {
    return nodemailer.createTransport({
      ...(options.pooled ? { pool: true, maxConnections: 1, maxMessages: 100 } : {}),
      host: options.target.connectHost,
      ...(options.target.servername ? { tls: { servername: options.target.servername } } : {}),
      port: config.port,
      secure: config.encryption === 'TLS',
      requireTLS: config.encryption === 'STARTTLS',
      ignoreTLS: config.encryption === 'NONE',
      auth: { user: config.username, pass: config.password },
      connectionTimeout: 10_000,
      greetingTimeout: 10_000,
      socketTimeout: 10_000,
    });
  }

  async testConnection(organizationId: string) {
    const config = await this.resolveForSending(organizationId);
    if (!config) {
      throw new NotFoundException('Aucune configuration SMTP enregistrée.');
    }

    let transport: Awaited<ReturnType<SmtpConfigService['openTransport']>> | null = null;
    try {
      transport = await this.openTransport(config);
      await transport.verify();
      await this.recordTestResult(organizationId, 'SUCCESS', null);
      return { success: true };
    } catch (error) {
      this.logger.warn(`SMTP connection test failed for org ${organizationId}: ${error instanceof Error ? error.message : 'unknown error'}`);
      const friendly = friendlySmtpError(error);
      await this.recordTestResult(organizationId, 'FAILED', friendly);
      return { success: false, error: friendly };
    } finally {
      transport?.close();
    }
  }

  /** Platform-admin tooling only (e.g. "send a rendered system template to someone"), which has no
   * single organization of its own to send from — picks any organization whose SMTP is already
   * verified working, so the admin never has to configure a dedicated sender just for a one-off test. */
  async findAnyWorkingOrganizationId(): Promise<string | null> {
    const [config] = await this.database.client.select({ organizationId: smtpConfigs.organizationId }).from(smtpConfigs).where(eq(smtpConfigs.lastTestStatus, 'SUCCESS')).limit(1);
    return config?.organizationId ?? null;
  }

  async sendTestEmail(organizationId: string, to: string) {
    const config = await this.resolveForSending(organizationId);
    if (!config) {
      throw new NotFoundException('Aucune configuration SMTP enregistrée.');
    }

    let transport: Awaited<ReturnType<SmtpConfigService['openTransport']>> | null = null;
    try {
      transport = await this.openTransport(config);
      await transport.sendMail({
        from: senderAddress(config.fromName, config.fromEmail),
        to,
        subject: 'Humely — e-mail de test SMTP',
        html: '<p>Cet e-mail confirme que votre configuration SMTP Humely fonctionne correctement.</p>',
      });
      await this.recordTestResult(organizationId, 'SUCCESS', null);
      return { success: true };
    } catch (error) {
      this.logger.warn(`SMTP test email failed for org ${organizationId}: ${error instanceof Error ? error.message : 'unknown error'}`);
      const friendly = friendlySmtpError(error);
      await this.recordTestResult(organizationId, 'FAILED', friendly);
      return { success: false, error: friendly };
    } finally {
      transport?.close();
    }
  }

  private async recordTestResult(organizationId: string, status: 'SUCCESS' | 'FAILED', error: string | null) {
    await this.database.client
      .update(smtpConfigs)
      .set({ lastTestStatus: status, lastTestedAt: new Date(), lastTestError: error })
      .where(eq(smtpConfigs.organizationId, organizationId));
  }
}
