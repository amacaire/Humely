import { ForbiddenException, Injectable, NotFoundException } from '@nestjs/common';
import { and, eq, inArray, sql } from 'drizzle-orm';
import { DatabaseService } from '../db/database.service';
import { organizationMembers, organizations, resellerBrandDefaults } from '../db/schema';
import { AuditService } from '../audit/audit.service';
import { logoPathFromVersion } from '../organizations/branding';
import { BRAND_NEVER, BRAND_SURFACES, cleanSenderName } from './brand-rules';

/**
 * The cabinet's white label. A cabinet is one of the reseller's OWN organisations (the one that holds their logo and name); a client "wears" it when
 * `organizations.brand_organization_id` points at it. What is shown, and where, is in brand-rules.ts / BrandingService; this service decides who may set what:
 *  - the cabinet's sender name: its OWNER or ADMIN, on the cabinet (organization.settings.manage there);
 *  - which cabinet a NEW client wears by default: any account, but only a cabinet it owns or administers;
 *  - a client wearing the brand: set from the portfolio (grouped action, each client's own rights) — and ALWAYS removable by the client's own managers.
 */
@Injectable()
export class BrandService {
  constructor(private readonly database: DatabaseService, private readonly audit: AuditService) {}

  /** The organisations of the account it could present as its cabinet: those it owns or administers. */
  async cabinetsOf(userId: string) {
    const rows = await this.database.client
      .select({ id: organizations.id, name: organizations.name, logoVersion: organizations.logoVersion, senderName: organizations.brandSenderName, role: organizationMembers.role })
      .from(organizationMembers)
      .innerJoin(organizations, eq(organizations.id, organizationMembers.organizationId))
      .where(and(eq(organizationMembers.userId, userId), eq(organizationMembers.status, 'ACTIVE'), inArray(organizationMembers.role, ['OWNER', 'ADMIN'])))
      .orderBy(organizations.name)
      .limit(1000);
    return rows.map((r) => ({ id: r.id, name: r.name, logoUrl: logoPathFromVersion(r.id, r.logoVersion), hasLogo: Boolean(r.logoVersion), senderName: r.senderName, role: r.role }));
  }

  async get(userId: string) {
    const [defaults] = await this.database.client.select().from(resellerBrandDefaults).where(eq(resellerBrandDefaults.userId, userId));
    const cabinets = await this.cabinetsOf(userId);
    const cabinetId = defaults?.brandOrganizationId && cabinets.some((c) => c.id === defaults.brandOrganizationId) ? defaults.brandOrganizationId : null;
    const wearing = cabinetId
      ? Number((await this.database.client.select({ n: sql<number>`count(*)::int` }).from(organizations).innerJoin(organizationMembers, and(eq(organizationMembers.organizationId, organizations.id), eq(organizationMembers.userId, userId), eq(organizationMembers.status, 'ACTIVE'))).where(eq(organizations.brandOrganizationId, cabinetId)))[0]?.n ?? 0)
      : 0;
    return { cabinets, defaultCabinetId: cabinetId, applyToNewClients: defaults?.applyToNewClients ?? true, clientsWearing: wearing, surfaces: BRAND_SURFACES, never: BRAND_NEVER };
  }

  private async managedCabinet(userId: string, cabinetId: string) {
    const [row] = await this.database.client
      .select({ name: organizations.name, role: organizationMembers.role })
      .from(organizationMembers).innerJoin(organizations, eq(organizations.id, organizationMembers.organizationId))
      .where(and(eq(organizationMembers.userId, userId), eq(organizationMembers.organizationId, cabinetId), eq(organizationMembers.status, 'ACTIVE'), inArray(organizationMembers.role, ['OWNER', 'ADMIN'])));
    if (!row) throw new NotFoundException('Organisation introuvable.');
    return row;
  }

  /** The cabinet's sender name. Null/empty clears it (the cabinet's own name is then used). */
  async saveSender(userId: string, actorEmail: string, cabinetId: string, input: unknown) {
    await this.managedCabinet(userId, cabinetId);
    const senderName = cleanSenderName(input);
    await this.database.client.update(organizations).set({ brandSenderName: senderName }).where(eq(organizations.id, cabinetId));
    await this.audit.record({ organizationId: cabinetId, actorEmail, action: 'BRAND_SENDER_CHANGED', resourceType: 'organization', resourceId: cabinetId, metadata: { senderName } });
    return { senderName };
  }

  async setDefault(userId: string, input: { brandOrganizationId: string | null; applyToNewClients: boolean }) {
    if (input.brandOrganizationId) await this.managedCabinet(userId, input.brandOrganizationId);
    await this.database.client.insert(resellerBrandDefaults)
      .values({ userId, brandOrganizationId: input.brandOrganizationId, applyToNewClients: input.applyToNewClients, updatedAt: new Date() })
      .onConflictDoUpdate({ target: resellerBrandDefaults.userId, set: { brandOrganizationId: input.brandOrganizationId, applyToNewClients: input.applyToNewClients, updatedAt: new Date() } });
    return this.get(userId);
  }

  /** The cabinet a NEW client of this account wears: the default, only if it is still ON and still the account's to present. */
  async defaultFor(userId: string): Promise<string | null> {
    const [defaults] = await this.database.client.select().from(resellerBrandDefaults).where(eq(resellerBrandDefaults.userId, userId));
    if (!defaults?.applyToNewClients || !defaults.brandOrganizationId) return null;
    return (await this.cabinetsOf(userId)).some((c) => c.id === defaults.brandOrganizationId) ? defaults.brandOrganizationId : null;
  }

  /** Who is wearing what, as the CLIENT sees it — so an organisation always knows whose identity its employees are shown. */
  async clientBrand(organizationId: string) {
    const [org] = await this.database.client.select({ brandOrganizationId: organizations.brandOrganizationId }).from(organizations).where(eq(organizations.id, organizationId));
    if (!org?.brandOrganizationId) return { brandedBy: null };
    const [cabinet] = await this.database.client.select({ id: organizations.id, name: organizations.name, sender: organizations.brandSenderName }).from(organizations).where(eq(organizations.id, org.brandOrganizationId));
    return { brandedBy: cabinet ? { id: cabinet.id, name: cabinet.name, senderName: cabinet.sender?.trim() || cabinet.name } : null };
  }

  /** The client's own managers can always take the cabinet's identity off their employees' pages and e-mails. */
  async clientRemove(organizationId: string, actorEmail: string) {
    const [before] = await this.database.client.select({ brandOrganizationId: organizations.brandOrganizationId }).from(organizations).where(eq(organizations.id, organizationId));
    if (!before) throw new ForbiddenException('Organisation introuvable.');
    if (before.brandOrganizationId) {
      await this.database.client.update(organizations).set({ brandOrganizationId: null }).where(eq(organizations.id, organizationId));
      await this.audit.record({ organizationId, actorEmail, action: 'BRAND_REMOVED_BY_CLIENT', resourceType: 'organization', resourceId: organizationId, metadata: { was: before.brandOrganizationId } });
    }
    return { brandedBy: null };
  }
}
