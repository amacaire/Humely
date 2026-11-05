import { Injectable, Logger } from '@nestjs/common';
import { and, desc, eq, inArray } from 'drizzle-orm';
import { DatabaseService } from '../../db/database.service';
import { employeeEvents, users } from '../../db/schema';
import { type HistoryAction, type HistoryChanges, type HistorySource, isEmptyChange } from './employee-history-rules';

export type HistoryEntry = { organizationId: string; employeeId: string; action: HistoryAction; source: HistorySource; actorEmail?: string | null; changes?: HistoryChanges };

const PAGE = 50;

/**
 * Writes and reads the per-person history (employee_events). Recording never breaks the change it describes: a failure is
 * logged, the update itself stands. Every read is scoped to the organisation.
 */
@Injectable()
export class EmployeeHistoryService {
  private readonly logger = new Logger(EmployeeHistoryService.name);

  constructor(private readonly database: DatabaseService) {}

  async record(entries: HistoryEntry[]): Promise<void> {
    const rows = entries
      .filter((e) => e.action !== 'UPDATED' && e.action !== 'GROUPS_CHANGED' && e.action !== 'STATUS_CHANGED' ? true : !isEmptyChange(e.changes ?? {}))
      .map((e) => ({ organizationId: e.organizationId, employeeId: e.employeeId, action: e.action, source: e.source, actorEmail: e.actorEmail ?? null, changes: e.changes ?? {} }));
    if (rows.length === 0) return;
    try {
      for (let i = 0; i < rows.length; i += 500) await this.database.client.insert(employeeEvents).values(rows.slice(i, i + 500));
    } catch (error) {
      this.logger.error(`Employee history could not be recorded (${rows.length} row(s)): ${(error as Error).message}`);
    }
  }

  /** Newest first, 50 at a time from `offset`. An offset rather than a date cursor: one bulk action writes many rows with the very
   * same timestamp, which a date cursor would skip. Actors are shown by name when they are users. */
  async list(organizationId: string, employeeId: string, offset = 0) {
    const rows = await this.database.client
      .select()
      .from(employeeEvents)
      .where(and(eq(employeeEvents.organizationId, organizationId), eq(employeeEvents.employeeId, employeeId)))
      .orderBy(desc(employeeEvents.createdAt), desc(employeeEvents.id))
      .offset(Math.max(0, Math.floor(offset)))
      .limit(PAGE + 1);
    const page = rows.slice(0, PAGE);
    const emails = [...new Set(page.flatMap((r) => (r.actorEmail ? [r.actorEmail] : [])))];
    const names = emails.length === 0 ? [] : await this.database.client.select({ email: users.email, name: users.name }).from(users).where(inArray(users.email, emails));
    const nameByEmail = new Map(names.map((n) => [n.email, n.name]));
    return {
      items: page.map((r) => ({ id: r.id, action: r.action, source: r.source, actor: r.actorEmail ? { email: r.actorEmail, name: nameByEmail.get(r.actorEmail) ?? null } : null, changes: r.changes as HistoryChanges, createdAt: r.createdAt })),
      nextOffset: rows.length > PAGE ? offset + PAGE : null,
    };
  }

  /** GDPR erasure: the history holds the person's former values, so it goes with them. */
  async erase(organizationId: string, employeeId: string) {
    await this.database.client.delete(employeeEvents).where(and(eq(employeeEvents.organizationId, organizationId), eq(employeeEvents.employeeId, employeeId)));
  }
}
