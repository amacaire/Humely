import { BadRequestException, ConflictException, ForbiddenException, Injectable, NotFoundException } from '@nestjs/common';
import { and, count, eq, ne, sql } from 'drizzle-orm';
import { DatabaseService } from '../db/database.service';
import { customRoles, organizationMembers } from '../db/schema';
import { AuditService } from '../audit/audit.service';
import { isValidPermissionKey } from '../auth/permissions';
import { permissionEditViolation, type ActingUser } from '../users/user-authorization-rules';
import { CreateCustomRoleDto, UpdateCustomRoleDto } from './dto';

/**
 * Named, reusable permission profiles an organization defines for itself (e.g. "Support RH") —
 * additive alongside the fixed OWNER/ADMIN/ANALYST roles (docs/audits/permissions-audit.md §J
 * action #16). Defining what a role contains is itself a permission-delegation decision, so it's
 * bounded by the exact same rule as a custom grant (`permissionEditViolation`): only a holder of
 * `administration.permissions.manage` may do it, and only for keys they themselves already hold —
 * otherwise a role definition would be a laundering path around that bound (define a role with a
 * key you don't have, then assign it to someone — docs/audits/permissions-audit.md §C SEC-1/SEC-5).
 */
@Injectable()
export class CustomRolesService {
  constructor(
    private readonly database: DatabaseService,
    private readonly audit: AuditService,
  ) {}

  async list(organizationId: string) {
    const rows = await this.database.client
      .select({ id: customRoles.id, name: customRoles.name, permissions: customRoles.permissions, createdAt: customRoles.createdAt })
      .from(customRoles)
      .where(eq(customRoles.organizationId, organizationId))
      .orderBy(customRoles.name);
    const memberCounts = await this.database.client
      .select({ customRoleId: organizationMembers.customRoleId, value: count() })
      .from(organizationMembers)
      .where(and(eq(organizationMembers.organizationId, organizationId), eq(organizationMembers.status, 'ACTIVE')))
      .groupBy(organizationMembers.customRoleId);
    const counts = new Map(memberCounts.map((m) => [m.customRoleId, Number(m.value)]));
    return rows.map((r) => ({ ...r, memberCount: counts.get(r.id) ?? 0 }));
  }

  async create(organizationId: string, actor: ActingUser, dto: CreateCustomRoleDto) {
    this.assertValidKeys(dto.permissions);
    this.assertAuthorized(actor, dto.permissions);
    await this.assertNameFree(organizationId, dto.name.trim());

    const [created] = await this.database.client
      .insert(customRoles)
      .values({ organizationId, name: dto.name.trim(), permissions: dto.permissions })
      .returning();

    await this.audit.record({
      organizationId,
      actorEmail: actor.email,
      action: 'CUSTOM_ROLE_CREATED',
      resourceType: 'custom_role',
      resourceId: created.id,
      metadata: { name: created.name, permissions: created.permissions },
    });
    return { ...created, memberCount: 0 };
  }

  async update(organizationId: string, actor: ActingUser, id: string, dto: UpdateCustomRoleDto) {
    const existing = await this.findOrThrow(organizationId, id);
    this.assertValidKeys(dto.permissions);
    this.assertAuthorized(actor, dto.permissions);
    await this.assertNameFree(organizationId, dto.name.trim(), id);

    const [updated] = await this.database.client
      .update(customRoles)
      .set({ name: dto.name.trim(), permissions: dto.permissions })
      .where(and(eq(customRoles.id, id), eq(customRoles.organizationId, organizationId)))
      .returning();

    const added = dto.permissions.filter((k) => !(existing.permissions as string[]).includes(k));
    const removed = (existing.permissions as string[]).filter((k) => !dto.permissions.includes(k));
    await this.audit.record({
      organizationId,
      actorEmail: actor.email,
      action: 'CUSTOM_ROLE_UPDATED',
      resourceType: 'custom_role',
      resourceId: id,
      metadata: { name: { from: existing.name, to: updated.name }, ...(added.length ? { permissionsAdded: added } : {}), ...(removed.length ? { permissionsRemoved: removed } : {}) },
    });
    return updated;
  }

  async delete(organizationId: string, actor: ActingUser, id: string) {
    const existing = await this.findOrThrow(organizationId, id);
    // Only someone who could have defined this role's permission set from scratch may delete it —
    // same bound as create/update, not a lesser one (deleting it silently reverts every holder to
    // plain ANALYST, which is itself a permission change for each of them).
    this.assertAuthorized(actor, existing.permissions as string[]);

    await this.database.client.delete(customRoles).where(and(eq(customRoles.id, id), eq(customRoles.organizationId, organizationId)));
    await this.audit.record({ organizationId, actorEmail: actor.email, action: 'CUSTOM_ROLE_DELETED', resourceType: 'custom_role', resourceId: id, metadata: { name: existing.name } });
    return { id };
  }

  /** Names are unique per organization, compared without regard to case — same convention as
   * `GroupsService.assertNameFree`. */
  private async assertNameFree(organizationId: string, name: string, exceptId?: string) {
    const [existing] = await this.database.client
      .select({ id: customRoles.id })
      .from(customRoles)
      .where(and(eq(customRoles.organizationId, organizationId), sql`lower(${customRoles.name}) = lower(${name})`, exceptId ? ne(customRoles.id, exceptId) : undefined));
    if (existing) throw new ConflictException('Un rôle personnalisé porte déjà ce nom.');
  }

  private assertValidKeys(permissions: string[]) {
    const invalid = permissions.filter((key) => !isValidPermissionKey(key));
    if (invalid.length > 0) throw new BadRequestException(`Clé(s) de permission inconnue(s) : ${invalid.join(', ')}`);
  }

  private assertAuthorized(actor: ActingUser, permissions: string[]) {
    const violation = permissionEditViolation(actor, permissions, []);
    if (violation) throw new ForbiddenException(violation);
  }

  private async findOrThrow(organizationId: string, id: string) {
    const [row] = await this.database.client
      .select()
      .from(customRoles)
      .where(and(eq(customRoles.id, id), eq(customRoles.organizationId, organizationId)));
    if (!row) throw new NotFoundException('Rôle personnalisé introuvable.');
    return row;
  }
}
