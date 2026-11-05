import { BadRequestException, Injectable, Logger, NotFoundException } from '@nestjs/common';
import nodemailer from 'nodemailer';
import { eq } from 'drizzle-orm';
import { friendlySmtpError } from './smtp-errors';
import { DatabaseService } from '../db/database.service';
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

  buildTransport(config: ResolvedSmtpConfig) {
    return nodemailer.createTransport({
      host: config.host,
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

    const transport = this.buildTransport(config);
    try {
      await transport.verify();
      await this.recordTestResult(organizationId, 'SUCCESS', null);
      return { success: true };
    } catch (error) {
      this.logger.warn(`SMTP connection test failed for org ${organizationId}: ${error instanceof Error ? error.message : 'unknown error'}`);
      const friendly = friendlySmtpError(error);
      await this.recordTestResult(organizationId, 'FAILED', friendly);
      return { success: false, error: friendly };
    } finally {
      transport.close();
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

    const transport = this.buildTransport(config);
    try {
      await transport.sendMail({
        from: `"${config.fromName}" <${config.fromEmail}>`,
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
      transport.close();
    }
  }

  private async recordTestResult(organizationId: string, status: 'SUCCESS' | 'FAILED', error: string | null) {
    await this.database.client
      .update(smtpConfigs)
      .set({ lastTestStatus: status, lastTestedAt: new Date(), lastTestError: error })
      .where(eq(smtpConfigs.organizationId, organizationId));
  }
}
