import { BadRequestException, ConflictException, ForbiddenException, Injectable, NotFoundException } from '@nestjs/common';
import { and, eq, isNull, sql } from 'drizzle-orm';
import { DatabaseService } from '../db/database.service';
import { partnerApiKeys, users } from '../db/schema';
import { AuditService } from '../audit/audit.service';
import { MAX_KEYS_PER_ACCOUNT, cleanScopes, generateApiKey, hashKey, keyUsable, type PartnerScope } from './partner-keys';

export type PartnerPrincipal = { userId: string; email: string; keyId: string; scopes: PartnerScope[] };
const DAY = 86_400_000;

/**
 * Keys of the public partner API. Only a RESELLER account (the platform-granted `can_create_organizations`, re-read at every call) can hold or use one:
 * withdrawing the offer stops every key at once. A key never carries rights of its own — it acts as its account, so each organisation's own rules still decide.
 */
@Injectable()
export class PartnerKeysService {
  constructor(private readonly database: DatabaseService, private readonly audit: AuditService) {}

  private async assertReseller(userId: string) {
    const [u] = await this.database.client.select({ ok: users.canCreateOrganizations }).from(users).where(eq(users.id, userId));
    if (!u?.ok) throw new ForbiddenException('L’API partenaire est réservée aux comptes revendeur.');
  }

  async list(userId: string) {
    const rows = await this.database.client.select().from(partnerApiKeys).where(eq(partnerApiKeys.userId, userId)).orderBy(partnerApiKeys.createdAt);
    return rows.map((k) => ({
      id: k.id, name: k.name, prefix: k.keyPrefix, scopes: cleanScopes(k.scopes), createdAt: k.createdAt.toISOString(), lastUsedAt: k.lastUsedAt?.toISOString() ?? null,
      expiresAt: k.expiresAt?.toISOString() ?? null, revokedAt: k.revokedAt?.toISOString() ?? null, usable: keyUsable(k),
    }));
  }

  /** Creates a key. The secret is in THIS answer and nowhere else: only its hash is kept. */
  async create(userId: string, actorEmail: string, input: { name: string; scopes: unknown; expiresInDays?: number | null }) {
    await this.assertReseller(userId);
    const name = input.name.replace(/\s+/g, ' ').trim().slice(0, 80);
    if (!name) throw new BadRequestException('Donnez un nom à la clé (par exemple le logiciel qui l’utilisera).');
    const scopes = cleanScopes(input.scopes);
    if (scopes.length === 0) throw new BadRequestException('Choisissez au moins une autorisation.');
    const [{ n }] = await this.database.client.select({ n: sql<number>`count(*)::int` }).from(partnerApiKeys).where(and(eq(partnerApiKeys.userId, userId), isNull(partnerApiKeys.revokedAt)));
    if (Number(n) >= MAX_KEYS_PER_ACCOUNT) throw new ConflictException(`Au plus ${MAX_KEYS_PER_ACCOUNT} clés actives : révoquez-en une.`);
    const days = input.expiresInDays && input.expiresInDays > 0 ? Math.min(input.expiresInDays, 730) : null;
    const generated = generateApiKey();
    const [row] = await this.database.client.insert(partnerApiKeys).values({ userId, name, keyPrefix: generated.prefix, keyHash: generated.hash, scopes, expiresAt: days ? new Date(Date.now() + days * DAY) : null }).returning();
    await this.audit.record({ organizationId: null, actorEmail, action: 'PARTNER_KEY_CREATED', resourceType: 'partner_key', resourceId: row.id, metadata: { name, scopes } });
    return { id: row.id, name, prefix: generated.prefix, scopes, expiresAt: row.expiresAt?.toISOString() ?? null, secret: generated.key };
  }

  async revoke(userId: string, actorEmail: string, id: string) {
    const [row] = await this.database.client.update(partnerApiKeys).set({ revokedAt: new Date() }).where(and(eq(partnerApiKeys.id, id), eq(partnerApiKeys.userId, userId), isNull(partnerApiKeys.revokedAt))).returning({ id: partnerApiKeys.id, name: partnerApiKeys.name });
    if (!row) throw new NotFoundException('Clé introuvable.');
    await this.audit.record({ organizationId: null, actorEmail, action: 'PARTNER_KEY_REVOKED', resourceType: 'partner_key', resourceId: id, metadata: { name: row.name } });
    return { revoked: true };
  }

  /** The account behind a presented key, or null (unknown, revoked, expired, account switched off, or no longer a reseller). One answer for all of them. */
  async resolve(rawKey: string): Promise<PartnerPrincipal | null> {
    const [row] = await this.database.client
      .select({ id: partnerApiKeys.id, userId: partnerApiKeys.userId, scopes: partnerApiKeys.scopes, revokedAt: partnerApiKeys.revokedAt, expiresAt: partnerApiKeys.expiresAt, lastUsedAt: partnerApiKeys.lastUsedAt, email: users.email, active: users.isActive, reseller: users.canCreateOrganizations })
      .from(partnerApiKeys).innerJoin(users, eq(users.id, partnerApiKeys.userId)).where(eq(partnerApiKeys.keyHash, hashKey(rawKey)));
    if (!row || !keyUsable(row) || !row.active || !row.reseller) return null;
    // "Last used" is a convenience: written at most once a minute, never on the critical path of a failure.
    if (!row.lastUsedAt || Date.now() - row.lastUsedAt.getTime() > 60_000) void this.database.client.update(partnerApiKeys).set({ lastUsedAt: new Date() }).where(eq(partnerApiKeys.id, row.id)).catch(() => undefined);
    return { userId: row.userId, email: row.email, keyId: row.id, scopes: cleanScopes(row.scopes) };
  }
}
