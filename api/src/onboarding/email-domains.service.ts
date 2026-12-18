import { Injectable, Logger, NotFoundException } from '@nestjs/common';
import { Resolver, resolveNs, resolveTxt } from 'node:dns/promises';
import { eq } from 'drizzle-orm';
import { DatabaseService } from '../db/database.service';
import { emailDomains } from '../db/schema';
import { generateSecureToken, hashToken } from '../common/tokens';

const PUBLIC_RESOLVERS = ['1.1.1.1', '8.8.8.8'];

/** Un enregistrement TXT peut être copié avec des guillemets ou des espaces autour : on les ignore. */
function normalizeTxt(value: string): string {
  return value.trim().replace(/^"+|"+$/g, '').trim();
}

async function txtFrom(servers: string[] | null, name: string): Promise<string[]> {
  const resolver = new Resolver({ timeout: 3000, tries: 2 });
  if (servers) resolver.setServers(servers);
  const chunks = servers ? await resolver.resolveTxt(name) : await resolveTxt(name);
  return chunks.map((chunk) => normalizeTxt(chunk.join('')));
}

/**
 * Cherche le TXT sans se fier au cache du résolveur du serveur : une vérification lancée avant
 * la publication de l'enregistrement y laisse un « introuvable » qui dure plusieurs minutes.
 * On interroge d'abord les serveurs faisant autorité pour le domaine (toujours à jour), puis des
 * résolveurs publics, puis le résolveur système.
 */
async function lookupTxt(domain: string, name: string): Promise<string[]> {
  const found: string[] = [];
  const attempts: Array<() => Promise<string[]>> = [
    async () => {
      const nameServers = await resolveNs(domain);
      const addresses = (
        await Promise.all(nameServers.map((ns) => new Resolver({ timeout: 3000, tries: 1 }).resolve4(ns).catch(() => [] as string[])))
      ).flat();
      if (addresses.length === 0) return [];
      return txtFrom(addresses, name);
    },
    () => txtFrom(PUBLIC_RESOLVERS, name),
    () => txtFrom(null, name),
  ];
  for (const attempt of attempts) {
    try {
      found.push(...(await attempt()));
    } catch {
      // ENOTFOUND / ENODATA / délai dépassé : on essaie la source suivante.
    }
    if (found.length > 0) break;
  }
  return found;
}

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
      const candidates = await lookupTxt(record.domain, `_phishaware-verification.${record.domain}`);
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
