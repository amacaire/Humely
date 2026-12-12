import { ForbiddenException, HttpException, Injectable, NotFoundException } from '@nestjs/common';
import { and, eq } from 'drizzle-orm';
import { createHash } from 'node:crypto';
import { DatabaseService } from '../db/database.service';
import { partnerRequests } from '../db/schema';
import { AuditService } from '../audit/audit.service';
import { EmployeesService } from '../employees/employees.service';
import { OrganizationsService } from '../organizations/organizations.service';
import { InvitationsService } from '../users/invitations.service';
import { loadAccess } from '../portfolio/portfolio-access';
import { loadScopedGroupIds, resolveScopedEmployeeIds } from '../employees/employee-scope';
import { BrandService } from '../portfolio/brand.service';
import { PortfolioBulkService } from '../portfolio/portfolio-bulk.service';
import { hasScope, type PartnerScope } from './partner-keys';
import type { PartnerPrincipal } from './partner-keys.service';
import { PartnerWebhooksService } from './partner-webhooks.service';

/**
 * The operations of the public partner API, done on behalf of the key's account. A key is not a role: each call re-reads the account's membership and
 * effective permissions in the organisation concerned (the same `loadAccess` the portfolio uses), so a key can never do what its account may not.
 * Every write is audited with the key that made it, and announced by webhook.
 */
@Injectable()
export class PartnerApiService {
  constructor(
    private readonly database: DatabaseService,
    private readonly audit: AuditService,
    private readonly organizationsService: OrganizationsService,
    private readonly invitations: InvitationsService,
    private readonly employees: EmployeesService,
    private readonly bulk: PortfolioBulkService,
    private readonly brand: BrandService,
    private readonly webhooks: PartnerWebhooksService,
  ) {}

  requireScope(p: PartnerPrincipal, scope: PartnerScope) {
    if (!hasScope(p.scopes, scope)) throw new ForbiddenException({ code: 'SCOPE_MISSING', message: `Cette clé n’a pas l’autorisation « ${scope} ».` });
  }

  /** A retry of the same POST (same Idempotency-Key, same body) gets the first answer back; the same key with another body is refused. */
  async idempotent<T extends object>(p: PartnerPrincipal, key: string | null, body: unknown, run: () => Promise<T>): Promise<{ status: number; body: T | Record<string, unknown>; replayed: boolean }> {
    if (!key) return { status: 201, body: await run(), replayed: false };
    const requestHash = createHash('sha256').update(JSON.stringify(body ?? {})).digest('hex');
    const [seen] = await this.database.client.select().from(partnerRequests).where(and(eq(partnerRequests.keyId, p.keyId), eq(partnerRequests.idempotencyKey, key)));
    if (seen) {
      if (seen.requestHash !== requestHash) throw new HttpException({ code: 'IDEMPOTENCY_KEY_REUSED', message: 'Cette Idempotency-Key a déjà servi pour une autre requête.' }, 422);
      return { status: seen.status, body: seen.response as Record<string, unknown>, replayed: true };
    }
    const result = await run();
    await this.database.client.insert(partnerRequests).values({ keyId: p.keyId, idempotencyKey: key, requestHash, status: 201, response: result }).onConflictDoNothing();
    return { status: 201, body: result, replayed: false };
  }

  async listOrganizations(p: PartnerPrincipal) {
    this.requireScope(p, 'organizations:read');
    const { byId } = await loadAccess(this.database, p.userId);
    return { items: [...byId.values()].map((a) => ({ id: a.organizationId, name: a.name, status: a.status, role: a.role })).sort((a, b) => a.name.localeCompare(b.name, 'fr', { sensitivity: 'base' })) };
  }

  /** The same creation as the portfolio's: from a model (a client of the account), with the cabinet's brand by default, and the client's own owner invited. */
  async createOrganization(p: PartnerPrincipal, input: { name: string; country?: string; timezone?: string; templateOrganizationId?: string; ownerEmail?: string }) {
    this.requireScope(p, 'organizations:create');
    const template = input.templateOrganizationId ? await this.organizationsService.loadTemplate(p.userId, input.templateOrganizationId) : null;
    const organization = await this.organizationsService.create(p.userId, { name: input.name, country: input.country, timezone: input.timezone, template: template?.patch, brandOrganizationId: await this.brand.defaultFor(p.userId) });
    await this.audit.record({ organizationId: organization.id, actorEmail: p.email, action: 'ORGANIZATION_CREATED', resourceType: 'organization', resourceId: organization.id, metadata: { createdByExistingUserId: p.userId, viaApiKey: p.keyId, ...(template ? { createdFromModel: input.templateOrganizationId } : {}) } });
    let ownerInvitation: { email: string; status: string } | null = null;
    if (input.ownerEmail) {
      try {
        const { byId } = await loadAccess(this.database, p.userId, [organization.id]);
        const access = byId.get(organization.id)!;
        const { results } = await this.invitations.invite(organization.id, { sub: p.userId, email: p.email, role: 'OWNER', permissions: [...access.permissions] }, { emails: [input.ownerEmail], role: 'OWNER' });
        // The invitation link is never returned by the API (only e-mailed): a key must not hold the key to someone else's account.
        ownerInvitation = { email: input.ownerEmail, status: results[0]?.status ?? 'NOT_SENT' };
      } catch { ownerInvitation = { email: input.ownerEmail, status: 'NOT_SENT' }; }
    }
    const result = { id: organization.id, name: organization.name, status: organization.status, ownerInvitation };
    await this.webhooks.emit(p.userId, 'organization.created', { organizationId: organization.id, name: organization.name, ownerInvitation });
    return result;
  }

  async invite(p: PartnerPrincipal, organizationId: string, input: { emails: string[]; role: 'OWNER' | 'ADMIN' | 'ANALYST' }) {
    this.requireScope(p, 'members:invite');
    // One organisation, through the grouped-action engine: the account's rights THERE decide (and the client's MFA policy, its status…).
    const run = await this.bulk.invite({ sub: p.userId, email: p.email }, { organizationIds: [organizationId], emails: input.emails, role: input.role }, false);
    const verdict = run.results[0];
    if (verdict.message === 'Organisation introuvable, ou accès retiré.') throw new NotFoundException('Organisation introuvable.');
    if (verdict.outcome === 'REFUSED' || verdict.outcome === 'FAILED') throw new ForbiddenException({ code: 'REFUSED', message: verdict.message });
    const result = { organizationId, outcome: verdict.outcome, message: verdict.message, invited: Number((verdict.detail as { invited?: number } | undefined)?.invited ?? 0), batchId: run.batchId };
    if (result.invited > 0) await this.webhooks.emit(p.userId, 'member.invited', { organizationId, role: input.role, emails: input.emails.map((e) => e.trim().toLowerCase()), invited: result.invited });
    return result;
  }

  async importEmployees(p: PartnerPrincipal, organizationId: string, csv: string) {
    this.requireScope(p, 'employees:import');
    const { byId, mfaEnabled } = await loadAccess(this.database, p.userId, [organizationId]);
    const access = byId.get(organizationId);
    if (!access) throw new NotFoundException('Organisation introuvable.');
    if (!access.permissions.has('employees.create')) throw new ForbiddenException({ code: 'REFUSED', message: 'Vous n’avez pas le droit d’importer des collaborateurs dans cette organisation.' });
    if (access.status !== 'ACTIVE') throw new ForbiddenException({ code: 'REFUSED', message: 'Organisation suspendue ou archivée.' });
    if (access.requireMfa && !mfaEnabled) throw new ForbiddenException({ code: 'REFUSED', message: 'Cette organisation exige la double authentification : activez-la sur le compte du revendeur.' });
    // The key's account may be limited to some groups there: the same scope as an import from the interface (EmployeesController.scopeOf).
    const scopedGroupIds = await loadScopedGroupIds(this.database, p.userId, organizationId);
    const job = await this.employees.importCsv(organizationId, p.userId, csv, p.email, { access: { scopedGroupIds, scopedIds: await resolveScopedEmployeeIds(this.database, scopedGroupIds) } });
    await this.audit.record({ organizationId, actorEmail: p.email, action: 'EMPLOYEE_IMPORTED', resourceType: 'import_job', resourceId: job.id, metadata: { successCount: job.successCount, failureCount: job.failureCount, viaApiKey: p.keyId, ...job.breakdown } });
    const { breakdown: _b, ...publicJob } = job;
    void _b;
    await this.webhooks.emit(p.userId, 'employees.imported', { organizationId, importJobId: job.id, successCount: job.successCount, failureCount: job.failureCount });
    return publicJob;
  }
}
