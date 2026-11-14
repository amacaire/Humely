import { isWithinSendingWindow, sanitizeSendingHours } from '../common/sending-window';
import { safeTimeZone } from '../common/zoned-time';
import { Injectable, Logger } from '@nestjs/common';
import { Cron, CronExpression } from '@nestjs/schedule';
import { and, eq, inArray, isNotNull, isNull, lte } from 'drizzle-orm';
import { DatabaseService } from '../db/database.service';
import { awarenessPrograms, organizations } from '../db/schema';
import { CourseLearningService } from '../training/course-learning.service';
import { ProgramExecutionService } from './program-execution.service';
import { reminderCutoff } from './reminders';

/** Mirrors CampaignSchedulerService exactly: a plain @Cron tick over an indexed
 * `WHERE status = 'ACTIVE' AND next_run_at <= now()` query, no separate queue infrastructure.
 * Actual once-only execution per due slot is guaranteed downstream by
 * ProgramExecutionService.claimRun()'s unique-index insert — and a second, partial unique index allows at most one run in flight
 * per program — not by anything here: this loop can run on every backend instance simultaneously without ever double-creating a run.
 *
 * The join against `organizations.automation_paused_at` is the organisation-wide kill switch
 * (AwarenessProgramsService.pauseAutomation): a paused organisation's due programs are excluded
 * right here, before any claim attempt — not filtered out downstream — so flipping the switch takes
 * effect on this tick alone, with no per-program state to reconcile. */
@Injectable()
export class ProgramSchedulerService {
  private readonly logger = new Logger(ProgramSchedulerService.name);

  constructor(
    private readonly database: DatabaseService,
    private readonly execution: ProgramExecutionService,
    private readonly courseLearning: CourseLearningService,
  ) {}

  /** Chases unfinished courses of training programs that set a reminder. Hourly is plenty for a delay measured in days.
   * A paused program still chases what it already assigned (pausing stops NEW cycles, not the follow-up of people already waiting). */
  @Cron(CronExpression.EVERY_HOUR)
  async runReminders() {
    if (!this.database.enabled) return;
    const programs = await this.database.client
      .select({ id: awarenessPrograms.id, organizationId: awarenessPrograms.organizationId, reminderAfterDays: awarenessPrograms.reminderAfterDays, timezone: organizations.timezone, sendingHours: organizations.sendingHours })
      .from(awarenessPrograms)
      .innerJoin(organizations, eq(organizations.id, awarenessPrograms.organizationId))
      .where(and(eq(awarenessPrograms.kind, 'TRAINING'), isNotNull(awarenessPrograms.reminderAfterDays), isNull(organizations.automationPausedAt), eq(organizations.isActive, true), inArray(awarenessPrograms.status, ['ACTIVE', 'PAUSED'])));
    const now = new Date();
    for (const program of programs) {
      // Reminders leave only during the organisation's sending hours (Paramètres → Général), in its time zone.
      if (!isWithinSendingWindow(now, safeTimeZone(program.timezone), sanitizeSendingHours(program.sendingHours))) continue;
      try {
        await this.courseLearning.remindUnfinishedForProgram(program.organizationId, program.id, reminderCutoff(now, program.reminderAfterDays!));
      } catch (error) {
        this.logger.error(`Failed to send reminders for program ${program.id}`, error instanceof Error ? error.stack : String(error));
      }
    }
  }

  @Cron(CronExpression.EVERY_MINUTE)
  async runDuePrograms() {
    if (!this.database.enabled) return;

    const due = await this.database.client
      .select({ program: awarenessPrograms, timezone: organizations.timezone, sendingHours: organizations.sendingHours })
      .from(awarenessPrograms)
      .innerJoin(organizations, eq(organizations.id, awarenessPrograms.organizationId))
      .where(and(eq(awarenessPrograms.status, 'ACTIVE'), isNotNull(awarenessPrograms.nextRunAt), lte(awarenessPrograms.nextRunAt, new Date()), isNull(organizations.automationPausedAt), eq(organizations.isActive, true)));

    const now = new Date();
    for (const { program, timezone, sendingHours } of due) {
      // A cycle that falls outside the organisation's sending hours waits for them (the slot stays due; nothing is claimed) — the same rule the reminders follow.
      if (!isWithinSendingWindow(now, safeTimeZone(timezone), sanitizeSendingHours(sendingHours))) continue;
      try {
        await this.execution.executeDueProgram(program);
      } catch (error) {
        this.logger.error(`Failed to execute awareness program ${program.id}`, error instanceof Error ? error.stack : String(error));
      }
    }
  }

  /** The self-healing pass, every five minutes: runs cut short, proposals nobody answered, invitations that stayed pending or failed in a way worth retrying. */
  @Cron(CronExpression.EVERY_5_MINUTES)
  async runMaintenance() {
    if (!this.database.enabled) return;
    const steps: Array<[string, () => Promise<unknown>]> = [
      ['stale runs', () => this.execution.recoverStaleRuns()],
      ['stale proposals', () => this.execution.handleStaleProposals()],
      ['invitation retries', () => this.courseLearning.retryInvites()],
    ];
    for (const [label, step] of steps) {
      try { await step(); } catch (error) { this.logger.error(`Program maintenance (${label}) failed`, error instanceof Error ? error.stack : String(error)); }
    }
  }

  /** Someone who joined a program's audience after it was created gets their first course without waiting for the next cycle (opt-in per program). */
  @Cron(CronExpression.EVERY_10_MINUTES)
  async runNewHireWelcome() {
    if (!this.database.enabled) return;
    try { await this.execution.welcomeNewHires(); } catch (error) { this.logger.error('New-hire welcome failed', error instanceof Error ? error.stack : String(error)); }
  }

  /** Once a morning: who is past a due date (told once per assignment), and the old "skipped" lines purged. */
  @Cron('30 7 * * *')
  async runDailyChecks() {
    if (!this.database.enabled) return;
    try { await this.execution.notifyOverdue(); } catch (error) { this.logger.error('Overdue notification failed', error instanceof Error ? error.stack : String(error)); }
    try { await this.execution.purgeOldSkippedRuns(); } catch (error) { this.logger.error('Skipped-run purge failed', error instanceof Error ? error.stack : String(error)); }
  }
}
