import { BadRequestException, Injectable, NotFoundException } from '@nestjs/common';
import { and, eq, gt, inArray, isNull, sql } from 'drizzle-orm';
import { DatabaseService } from '../db/database.service';
import { customRoles, organizationInvitations, organizationMembers, organizationPrivateMeta, users } from '../db/schema';
import { cleanSelection } from './bulk-actions';
import { loadAccess, type OrgAccess } from './portfolio-access';
import { PortfolioBulkService, type Actor, type BulkRun } from './portfolio-bulk.service';
import type { Role } from './portfolio-rules';
import { inScope, parseScope } from './portfolio-scope';
import { MAX_MATRIX_COLUMNS, buildTeam, matrixColumns, type TeamRow } from './team-matrix';

const norm = (value: string) => value.normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase();

/**
 * The cabinet's team across its clients: who works for which client, with which role — and the two things a manager does with it that used to
 * take N visits: invite a colleague on a selection of clients, and end a colleague's access everywhere in one action.
 *
 * Scope, in one rule: a client appears here only where the CALLER may see the team there (`users.view` in THAT organisation). Acting is the
 * grouped-action engine's job (PortfolioBulkService): invitation and removal go through the same single-organisation services, each bounded by
 * the caller's rights in each client — the matrix itself changes nothing.
 */
@Injectable()
export class PortfolioTeamService {
  constructor(
    private readonly database: DatabaseService,
    private readonly bulk: PortfolioBulkService,
  ) {}

  /** The clients whose team the caller may see, by name. Archived clients are out of the matrix (like the portfolio's default view). */
  private async visibleClients(userId: string): Promise<OrgAccess[]> {
    const { byId } = await loadAccess(this.database, userId);
    return [...byId.values()].filter((a) => a.status !== 'ARCHIVED' && a.permissions.has('users.view')).sort((a, b) => a.name.localeCompare(b.name, 'fr', { sensitivity: 'base' }));
  }

  /** The memberships (active people only) of these organisations. One query, however many clients. */
  private async membersOf(organizationIds: string[]): Promise<TeamRow[]> {
    if (organizationIds.length === 0) return [];
    const rows = await this.database.client
      .select({ userId: users.id, name: users.name, email: users.email, organizationId: organizationMembers.organizationId, role: organizationMembers.role, customRoleName: customRoles.name })
      .from(organizationMembers)
      .innerJoin(users, eq(users.id, organizationMembers.userId))
      .leftJoin(customRoles, eq(customRoles.id, organizationMembers.customRoleId))
      .where(and(inArray(organizationMembers.organizationId, organizationIds), eq(organizationMembers.status, 'ACTIVE'), eq(users.isActive, true)));
    return rows.map((r) => ({ ...r, role: r.role as Role, customRoleName: r.customRoleName ?? null }));
  }

  /** People × clients. `clientSearch` and `clientIds` narrow the COLUMNS (at most 12 are shown), `search` the people, `page` pages them. */
  async matrix(userId: string, query: { search?: string; clientSearch?: string; clientIds?: string[]; tag?: string; page?: number }) {
    const clients = await this.visibleClients(userId);
    const clientQuery = norm((query.clientSearch ?? '').trim());
    let filtered = clientQuery ? clients.filter((c) => norm(c.name).includes(clientQuery)) : clients;
    // A tag narrows the caller's OWN visible clients (the tags are private to them): a filter of what is shown, never a grant.
    const tag = parseScope({ tag: query.tag }).tag;
    if (tag) {
      const meta = await this.database.client.select({ id: organizationPrivateMeta.organizationId, tags: organizationPrivateMeta.tags }).from(organizationPrivateMeta).where(eq(organizationPrivateMeta.userId, userId));
      const tagged = new Set(meta.filter((m) => inScope({ id: m.id, tags: Array.isArray(m.tags) ? (m.tags as string[]) : [] }, { ids: null, tag })).map((m) => m.id));
      filtered = filtered.filter((c) => tagged.has(c.organizationId));
    }
    const requested = query.clientIds ? cleanSelection(query.clientIds, 1000).ids : null;
    const picked = matrixColumns(filtered.map((access) => ({ id: access.organizationId, access })), requested, MAX_MATRIX_COLUMNS);
    const columns = picked.columns.map((c) => c.access);
    const truncated = picked.truncated;
    const rows = await this.membersOf(clients.map((c) => c.organizationId));
    const columnIds = columns.map((c) => c.organizationId);
    // What each displayed client says about ITS OWN team: who can act, and whether a door is left open (invitations waiting).
    const pending = columnIds.length ? await this.database.client.select({ id: organizationInvitations.organizationId, n: sql<number>`count(*)::int` }).from(organizationInvitations)
      .where(and(inArray(organizationInvitations.organizationId, columnIds), isNull(organizationInvitations.acceptedAt), isNull(organizationInvitations.revokedAt), gt(organizationInvitations.expiresAt, new Date()))).groupBy(organizationInvitations.organizationId) : [];
    const pendingOf = new Map(pending.map((p) => [p.id, Number(p.n)]));
    const roleCount = (orgId: string, role: string) => rows.filter((r) => r.organizationId === orgId && r.role === role).length;
    const team = buildTeam(rows, { columnIds: columns.map((c) => c.organizationId), search: query.search, page: query.page, youId: userId });
    return {
      clients: columns.map((c) => ({ id: c.organizationId, name: c.name, status: c.status, role: c.role, canInvite: c.permissions.has('users.create'), canRemove: c.permissions.has('users.delete'), owners: roleCount(c.organizationId, 'OWNER'), admins: roleCount(c.organizationId, 'ADMIN'), analysts: roleCount(c.organizationId, 'ANALYST'), pendingInvitations: pendingOf.get(c.organizationId) ?? 0 })),
      clientTotal: filtered.length,
      truncated,
      maxColumns: MAX_MATRIX_COLUMNS,
      ...team,
    };
  }

  /** Every client where one person works, among the clients the caller can see the team of — the base of "départ d'un collaborateur". */
  async personDetail(userId: string, targetUserId: string) {
    const clients = await this.visibleClients(userId);
    const rows = (await this.membersOf(clients.map((c) => c.organizationId))).filter((r) => r.userId === targetUserId);
    // Nobody in common with the caller: as for any stranger's id, not found.
    if (rows.length === 0) throw new NotFoundException('Personne introuvable.');
    const byId = new Map(clients.map((c) => [c.organizationId, c]));
    const person = rows[0];
    return {
      userId: person.userId, name: person.name, email: person.email, isYou: person.userId === userId,
      clients: rows.map((r) => ({ id: r.organizationId, name: byId.get(r.organizationId)!.name, status: byId.get(r.organizationId)!.status, role: r.role, customRoleName: r.customRoleName, canRemove: byId.get(r.organizationId)!.permissions.has('users.delete') }))
        .sort((a, b) => a.name.localeCompare(b.name, 'fr', { sensitivity: 'base' })),
    };
  }

  /**
   * A colleague leaves: their access is ended in every client where the caller may do it (or in the `organizationIds` given), each one decided
   * by that client's own rules (rights, hierarchy, last owner). A preview first (`dryRun`), then the real thing. Only their MEMBERSHIPS end:
   * the account itself, and what it has elsewhere, is untouched.
   */
  async offboard(actor: Actor, targetUserId: string, dryRun: boolean, organizationIds?: unknown): Promise<BulkRun & { person: { name: string; email: string } }> {
    if (targetUserId === actor.sub) throw new BadRequestException('Vous ne pouvez pas retirer votre propre accès depuis ici : quittez chaque organisation depuis votre portefeuille.');
    const person = await this.personDetail(actor.sub, targetUserId);
    const asked = organizationIds === undefined ? null : new Set(cleanSelection(organizationIds, 1000).ids);
    const ids = person.clients.map((c) => c.id).filter((id) => !asked || asked.has(id));
    if (ids.length === 0) throw new BadRequestException('Aucune organisation sélectionnée pour cette personne.');
    const run = await this.bulk.removeMember(actor, { organizationIds: ids, userId: targetUserId }, dryRun);
    return { ...run, person: { name: person.name, email: person.email } };
  }
}
