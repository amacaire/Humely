import { Injectable, Logger } from '@nestjs/common';
import { and, count, eq, inArray, isNull } from 'drizzle-orm';
import { isSeatLimitError } from '../../commercial/seats';
import { CacheService } from '../../common/cache.service';
import { DatabaseService } from '../../db/database.service';
import { employees } from '../../db/schema';
import { diffFields } from '../../employees/history/employee-history-rules';
import { EmployeeHistoryService } from '../../employees/history/employee-history.service';
import { leaderboardCachePrefix } from '../../gamification/gamification.service';
import { GroupsService } from '../../groups/groups.service';
import { groupKeys } from '../../notifications/notification-rules';
import { NotificationsService } from '../../notifications/notifications.service';
import { planDepartures, statusAfterSync } from '../microsoft/microsoft-sync-rules';
import { erasedDirectoryPeople } from './erased-people';
import { type DirectoryPerson, type JobKind, type PickerStatus, type SyncCounts, isImportable, pickerStatus } from './directory-person';

/** Which directory a run writes for. `provider` is employees.external_provider, `source` is employees.source, `tenantId` the directory's own id. */
export type DirectoryContext = { organizationId: string; provider: 'GOOGLE_WORKSPACE'; source: 'GOOGLE_WORKSPACE'; tenantId: string; label: string };

/** Anonymised people (GDPR erasure) carry this address and are never brought back. */
const ERASED_DOMAIN = '@deleted.invalid';
const isErased = (row: { email: string }) => row.email.endsWith(ERASED_DOMAIN);
type EmployeeRow = typeof employees.$inferSelect;

/**
 * Writes directory people into `employees`, whatever the directory: the import of a selection, the refresh of the people already linked, the
 * departures. The rules are those of the Microsoft 365 integration (docs/integrations/microsoft-entra-id.md, sections 5, 13 and 14), with the
 * same pure rules (statusAfterSync, planDepartures): one address = one person, a manual or CSV person with the same address is LINKED (never
 * duplicated), an erased person never comes back, a disappearance that looks abnormal deactivates nobody.
 *
 * Every query carries `organizationId` AND the provider: one organisation's run can never touch another organisation's people, nor the people
 * another directory of the same organisation feeds. Google Workspace uses it; the Microsoft service still holds its own copy of these rules
 * (moving it here is a refactor to make once the Microsoft flows can be exercised end to end against a fake Graph).
 */
@Injectable()
export class DirectoryPeopleService {
  private readonly logger = new Logger(DirectoryPeopleService.name);

  constructor(
    private readonly database: DatabaseService,
    private readonly history: EmployeeHistoryService,
    private readonly groups: GroupsService,
    private readonly notifications: NotificationsService,
    private readonly cache: CacheService,
  ) {}

  private get db() {
    return this.database.client;
  }

  /** People of this directory currently in Humely (not removed). */
  async importedCount(ctx: Pick<DirectoryContext, 'organizationId' | 'provider' | 'tenantId'>): Promise<number> {
    const [{ total }] = await this.db
      .select({ total: count() })
      .from(employees)
      .where(and(eq(employees.organizationId, ctx.organizationId), eq(employees.externalProvider, ctx.provider), eq(employees.externalTenantId, ctx.tenantId), isNull(employees.deletedAt)));
    return Number(total);
  }

  /** The directory ids of the people a SYNC refreshes: linked to this directory and not removed. */
  async linkedIds(ctx: Pick<DirectoryContext, 'organizationId' | 'provider' | 'tenantId'>): Promise<string[]> {
    const rows = await this.db
      .select({ externalId: employees.externalId })
      .from(employees)
      .where(and(eq(employees.organizationId, ctx.organizationId), eq(employees.externalProvider, ctx.provider), eq(employees.externalTenantId, ctx.tenantId), isNull(employees.deletedAt)));
    return rows.flatMap((row) => (row.externalId ? [row.externalId] : []));
  }

  /** What importing each person of a picker page would do. */
  async pickerStatuses(organizationId: string, provider: DirectoryContext['provider'], people: DirectoryPerson[]): Promise<Map<string, { status: PickerStatus; importable: boolean }>> {
    const result = new Map<string, { status: PickerStatus; importable: boolean }>();
    if (people.length === 0) return result;
    const linked = await this.db
      .select({ externalId: employees.externalId, deletedAt: employees.deletedAt })
      .from(employees)
      .where(and(eq(employees.organizationId, organizationId), eq(employees.externalProvider, provider), inArray(employees.externalId, people.map((p) => p.externalId))));
    const sameEmail = await this.db
      .select({ email: employees.email, externalId: employees.externalId })
      .from(employees)
      .where(and(eq(employees.organizationId, organizationId), inArray(employees.email, people.map((p) => p.email))));
    const known = {
      active: new Set(linked.filter((row) => !row.deletedAt).map((row) => row.externalId ?? '')),
      removed: new Set(linked.filter((row) => row.deletedAt).map((row) => row.externalId ?? '')),
      emailTaken: new Set(sameEmail.filter((row) => !row.externalId).map((row) => row.email)),
      erased: await erasedDirectoryPeople(this.database, organizationId, provider, people),
    };
    for (const person of people) {
      const status = pickerStatus(person, known);
      result.set(person.externalId, { status, importable: isImportable(status) });
    }
    return result;
  }

  /** Imports (IMPORT) or refreshes (SYNC) people. A full collaborator cap skips a person and the run goes on; the owner is told once. */
  async apply(ctx: DirectoryContext, kind: JobKind, people: DirectoryPerson[], counts: SyncCounts) {
    if (people.length === 0) return;
    const linked = await this.db
      .select()
      .from(employees)
      .where(and(eq(employees.organizationId, ctx.organizationId), eq(employees.externalProvider, ctx.provider), inArray(employees.externalId, people.map((p) => p.externalId))));
    const byExternalId = new Map(linked.map((row) => [row.externalId ?? '', row]));
    const erased = kind === 'IMPORT' ? await erasedDirectoryPeople(this.database, ctx.organizationId, ctx.provider, people) : new Set<string>();
    let seatRefused = 0;
    for (const person of people) {
      // A person erased at their request is not imported again from the directory, even if selected (decision of 2026-12-11).
      if (erased.has(person.externalId) && !byExternalId.has(person.externalId)) { counts.skipped += 1; continue; }
      try {
        if (kind === 'SYNC') await this.refreshLinked(ctx, person, byExternalId.get(person.externalId), counts);
        else await this.importSelected(ctx, person, byExternalId.get(person.externalId), counts);
      } catch (error) {
        if (!isSeatLimitError(error)) throw error;
        seatRefused += 1;
        counts.errors += 1;
      }
    }
    if (seatRefused > 0) {
      this.logger.warn(`Directory sync for ${ctx.organizationId}: ${seatRefused} person(s) not added, the collaborator cap of the subscription is reached.`);
      try {
        await this.notifications.notifyUsersWithPermission(ctx.organizationId, 'organization.settings.manage', {
          type: 'SEAT_LIMIT_REACHED',
          title: 'La synchronisation de l’annuaire a atteint la limite de votre abonnement',
          body: `${seatRefused} personne${seatRefused > 1 ? 's n’ont' : ' n’a'} pas pu être ajoutée${seatRefused > 1 ? 's' : ''} : le nombre de collaborateurs de votre abonnement est atteint. Augmentez l’effectif depuis Paramètres > Abonnement.`,
          link: '/settings/organization/subscription',
          groupKey: groupKeys.seatLimit(ctx.organizationId),
        });
      } catch (error) {
        this.logger.warn(`Seat-limit notice could not be sent: ${(error as Error).message}`);
      }
    }
  }

  /** After a SYNC: departments may have changed (automatic groups), names and statuses too (Cyber League rankings). */
  async afterRun(organizationId: string) {
    await this.groups.refreshDepartmentGroups(organizationId);
    await this.cache.delByPrefix(leaderboardCachePrefix(organizationId));
  }

  /**
   * People the directory says no longer exist (a definite answer, not an error) become INACTIVE — reversible, history kept — unless the share
   * looks abnormal (planDepartures), in which case nobody is touched and `held` says how many were spared.
   */
  async deactivateMissing(ctx: DirectoryContext, linkedCount: number, missingIds: string[], counts: SyncCounts) {
    const plan = planDepartures(linkedCount, missingIds);
    counts.held = plan.held;
    if (plan.deactivate.length === 0) return;
    const gone = await this.db
      .update(employees)
      .set({ status: 'INACTIVE', directoryActive: false, lastSyncedAt: new Date() })
      .where(and(eq(employees.organizationId, ctx.organizationId), eq(employees.externalProvider, ctx.provider), eq(employees.externalTenantId, ctx.tenantId), inArray(employees.externalId, plan.deactivate), eq(employees.status, 'ACTIVE')))
      .returning({ id: employees.id });
    counts.deactivated += gone.length;
    await this.history.record(gone.map((g) => ({ organizationId: ctx.organizationId, employeeId: g.id, action: 'STATUS_CHANGED' as const, source: 'DIRECTORY' as const, changes: { fields: { status: { from: 'ACTIVE', to: 'INACTIVE' } }, reason: 'DIRECTORY_REMOVED' } })));
  }

  /**
   * Nobody watches an automatic sync: administrators are told when it starts failing (once, not at every retry), when the authorisation must be
   * renewed, and whenever departures were held back. Never fails the job itself.
   */
  async warnIfNeeded(organizationId: string, connection: { id: string; name: string; lastSyncStatus: string | null }, run: { automatic: boolean; outcome: 'COMPLETED' | 'FAILED'; errorCode: string | null; held: number; reauthRequired?: boolean }) {
    try {
      if (run.reauthRequired) {
        await this.notifications.notifyUsersWithPermission(organizationId, 'organization.settings.manage', {
          type: 'DIRECTORY_SYNC_ATTENTION',
          title: 'Reconnectez votre annuaire Google Workspace',
          body: `L’autorisation donnée à Humely pour lire ${connection.name} a été retirée ou a expiré. Les arrivées et départs ne sont plus repris tant qu’un administrateur ne l’a pas reconnecté.`,
          link: '/settings/organization/integrations',
          metadata: { connectionId: connection.id, errorCode: run.errorCode },
          groupKey: groupKeys.directorySync(connection.id),
        });
      } else if (run.automatic && run.outcome === 'FAILED' && connection.lastSyncStatus !== 'FAILED') {
        await this.notifications.notifyUsersWithPermission(organizationId, 'organization.settings.manage', {
          type: 'DIRECTORY_SYNC_ATTENTION',
          title: 'La synchronisation automatique de l’annuaire échoue',
          body: `La mise à jour automatique depuis ${connection.name} n’a pas abouti. Les arrivées et départs ne sont plus repris tant que ce n’est pas réglé.`,
          link: '/settings/organization/integrations',
          metadata: { connectionId: connection.id, errorCode: run.errorCode },
          groupKey: groupKeys.directorySync(connection.id),
        });
      }
      if (run.held > 0) {
        await this.notifications.notifyUsersWithPermission(organizationId, 'organization.settings.manage', {
          type: 'DIRECTORY_SYNC_ATTENTION',
          title: 'Départs non appliqués par précaution',
          body: `${run.held} personne(s) ont disparu d’un coup de ${connection.name}. Par sécurité, personne n’a été désactivé : vérifiez la connexion à l’annuaire, puis désactivez-les depuis la liste des employés s’il s’agit bien de départs.`,
          link: '/settings/organization/integrations',
          metadata: { connectionId: connection.id, held: run.held },
          groupKey: groupKeys.directoryHeld(connection.id),
          regroupBody: `Départs bloqués par précaution à plusieurs reprises (${run.held} personne(s) cette fois). Vérifiez la connexion à l’annuaire, puis désactivez-les depuis la liste des employés s’il s’agit bien de départs.`,
        });
      }
    } catch (error) {
      this.logger.warn(`Directory sync warning could not be sent: ${(error as Error).message}`);
    }
  }

  private directoryFields(ctx: DirectoryContext, person: DirectoryPerson, status: 'ACTIVE' | 'INACTIVE') {
    return {
      email: person.email, firstName: person.firstName, lastName: person.lastName, status, directoryActive: person.active, externalTenantId: ctx.tenantId,
      jobTitle: person.jobTitle, company: person.company, department: person.department, orgUnitPath: person.orgUnitPath ?? null, lastSyncedAt: new Date(),
    };
  }

  private diff(row: Partial<EmployeeRow>, next: ReturnType<DirectoryPeopleService['directoryFields']>) {
    return diffFields(row, { email: next.email, firstName: next.firstName, lastName: next.lastName, status: next.status, department: next.department, jobTitle: next.jobTitle, company: next.company, orgUnitPath: next.orgUnitPath });
  }

  /** SYNC: people already in Humely only. Removed or erased people are left alone; the status follows the directory only when ITS state changes. */
  private async refreshLinked(ctx: DirectoryContext, person: DirectoryPerson, row: EmployeeRow | undefined, counts: SyncCounts) {
    if (!row || row.deletedAt || isErased(row)) { counts.skipped += 1; return; }
    if (row.email !== person.email && (await this.findAnyByEmail(ctx.organizationId, person.email))) { counts.errors += 1; return; }
    const status = statusAfterSync(row.directoryActive, person.active) ?? row.status;
    if (row.status === 'ACTIVE' && status === 'INACTIVE') counts.deactivated += 1;
    const next = this.directoryFields(ctx, person, status as 'ACTIVE' | 'INACTIVE');
    await this.db.update(employees).set(next).where(and(eq(employees.id, row.id), eq(employees.organizationId, ctx.organizationId)));
    await this.history.record([{ organizationId: ctx.organizationId, employeeId: row.id, action: 'UPDATED', source: 'DIRECTORY', changes: { fields: this.diff(row, next), ...(row.status === 'ACTIVE' && status === 'INACTIVE' ? { reason: 'DIRECTORY_DISABLED' } : {}) } }]);
    counts.updated += 1;
  }

  /** IMPORT: exactly the selected people. Linking an existing manual person never duplicates them; a new disabled account is not imported. */
  private async importSelected(ctx: DirectoryContext, person: DirectoryPerson, row: EmployeeRow | undefined, counts: SyncCounts) {
    if (row) {
      if (isErased(row)) { counts.skipped += 1; return; }
      if (row.email !== person.email && (await this.findAnyByEmail(ctx.organizationId, person.email))) { counts.errors += 1; return; }
      const wasRemoved = Boolean(row.deletedAt);
      const next = this.directoryFields(ctx, person, person.active ? 'ACTIVE' : 'INACTIVE');
      await this.db.update(employees).set({ ...next, deletedAt: null }).where(and(eq(employees.id, row.id), eq(employees.organizationId, ctx.organizationId)));
      await this.history.record([{ organizationId: ctx.organizationId, employeeId: row.id, action: wasRemoved ? 'RESTORED' : 'UPDATED', source: 'DIRECTORY', changes: { fields: this.diff(row, next) } }]);
      if (wasRemoved) counts.created += 1;
      else counts.updated += 1;
      return;
    }

    const sameAddress = await this.findAnyByEmail(ctx.organizationId, person.email);
    if (sameAddress) {
      // Already linked to a directory (this one under another id, or another one): never stolen. Erased: never brought back.
      if (isErased(sameAddress) || sameAddress.externalId) { counts.skipped += 1; return; }
      const next = this.directoryFields(ctx, person, 'ACTIVE');
      await this.db
        .update(employees)
        .set({ ...next, externalProvider: ctx.provider, externalId: person.externalId, deletedAt: null })
        .where(and(eq(employees.id, sameAddress.id), eq(employees.organizationId, ctx.organizationId)));
      await this.history.record([{ organizationId: ctx.organizationId, employeeId: sameAddress.id, action: 'LINKED_TO_DIRECTORY', source: 'DIRECTORY', changes: { fields: this.diff(sameAddress, next) } }]);
      counts.linked += 1;
      return;
    }

    if (!person.active) { counts.skipped += 1; return; }
    // onConflictDoNothing: a concurrent import that inserted the same person first is not an error.
    const next = this.directoryFields(ctx, person, 'ACTIVE');
    const inserted = await this.db
      .insert(employees)
      .values({ organizationId: ctx.organizationId, source: ctx.source, externalProvider: ctx.provider, externalId: person.externalId, ...next })
      .onConflictDoNothing()
      .returning({ id: employees.id });
    if (inserted.length > 0) {
      counts.created += 1;
      await this.history.record([{ organizationId: ctx.organizationId, employeeId: inserted[0].id, action: 'CREATED', source: 'DIRECTORY', changes: { fields: diffFields({}, { email: next.email, firstName: next.firstName, lastName: next.lastName, department: next.department, jobTitle: next.jobTitle, company: next.company, orgUnitPath: next.orgUnitPath }) } }]);
    } else counts.skipped += 1;
  }

  private async findAnyByEmail(organizationId: string, email: string) {
    const [row] = await this.db.select().from(employees).where(and(eq(employees.organizationId, organizationId), eq(employees.email, email)));
    return row ?? null;
  }
}
