import { Injectable, Logger, NotFoundException } from '@nestjs/common';
import { resolveTxt } from 'node:dns/promises';
import { eq } from 'drizzle-orm';
import { DatabaseService } from '../db/database.service';
import { emailDomains } from '../db/schema';
import { generateSecureToken, hashToken } from '../common/tokens';

@Injectable()
export class EmailDomainsService {
  private readonly logger = new Logger(EmailDomainsService.name);

  constructor(private readonly database: DatabaseService) {}

  async get(organizationId: string) {
    const [domain] = await this.database.client
      .select({
        id: emailDomains.id,
        domain: emailDomains.domain,
        status: emailDomains.status,
        verifiedAt: emailDomains.verifiedAt,
      })
      .from(emailDomains)
      .where(eq(emailDomains.organizationId, organizationId));
    return domain ?? null;
  }

  async register(organizationId: string, domain: string) {
    const normalized = domain.trim().toLowerCase();
    const rawToken = generateSecureToken();

    await this.database.client.delete(emailDomains).where(eq(emailDomains.organizationId, organizationId));
    await this.database.client.insert(emailDomains).values({
      organizationId,
      domain: normalized,
      status: 'PENDING',
      verificationTokenHash: hashToken(rawToken),
    });

    return {
      domain: normalized,
      status: 'PENDING' as const,
      dnsRecord: {
        type: 'TXT',
        name: `_phishaware-verification.${normalized}`,
        value: rawToken,
      },
    };
  }

  async verify(organizationId: string) {
    const [record] = await this.database.client
      .select()
      .from(emailDomains)
      .where(eq(emailDomains.organizationId, organizationId));

    if (!record) {
      throw new NotFoundException('Aucun domaine configuré.');
    }

    try {
      const chunks = await resolveTxt(`_phishaware-verification.${record.domain}`);
      const candidates = chunks.map((chunk) => chunk.join(''));
      const matched = candidates.some((candidate) => hashToken(candidate) === record.verificationTokenHash);

      const [updated] = await this.database.client
        .update(emailDomains)
        .set({ status: matched ? 'VERIFIED' : 'FAILED', verifiedAt: matched ? new Date() : null })
        .where(eq(emailDomains.id, record.id))
        .returning({ domain: emailDomains.domain, status: emailDomains.status, verifiedAt: emailDomains.verifiedAt });

      return updated;
    } catch (error) {
      this.logger.warn(`DNS verification failed for ${record.domain}: ${error instanceof Error ? error.message : error}`);
      const [updated] = await this.database.client
        .update(emailDomains)
        .set({ status: 'FAILED' })
        .where(eq(emailDomains.id, record.id))
        .returning({ domain: emailDomains.domain, status: emailDomains.status, verifiedAt: emailDomains.verifiedAt });
      return updated;
    }
  }
}
