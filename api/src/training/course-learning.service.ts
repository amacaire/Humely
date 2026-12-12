import { portalEntryPath } from '../employees/portal-link';
import { BrandingService } from '../organizations/branding.service';
import { ConflictException, Injectable, NotFoundException } from '@nestjs/common';
import { and, asc, desc, eq, gt, inArray, isNotNull, isNull, lt, lte, or, sql } from 'drizzle-orm';
import { AppException } from '../common/app-exception';
import { generateSecureToken, hashToken } from '../common/tokens';
import { DatabaseService } from '../db/database.service';
import { GamificationService } from '../gamification/gamification.service';
import { RiskQueueService } from '../risk/risk-queue.service';
import { employeeGroups, employees, groups, organizations, riskInterventions, trainingAcknowledgements, trainingAssignments, trainingAttempts, trainingModules, trainingVersions } from '../db/schema';
import { effectiveSettings, type CourseDocument } from './course-content';
import { assetIdsOf } from './course-file';
import { CourseFileService } from './course-file.service';
import { engagementsOf, missingAcknowledgements, statementDigest } from './course-acknowledgement';
import { aggregate, coursesReport, dropOff, overviewReport, questionStats, staleAssignments, toCsv, usersReport, type AssignmentRow } from './course-report';
import { appBaseUrl, CourseInviteService, NO_TRANSPORT_REASON, type InviteJob } from './course-invite.service';
import { isWithinSendingWindow, sanitizeSendingHours } from '../common/sending-window';
import { safeTimeZone } from '../common/zoned-time';
import { endOfDueDate } from '../employees/learning-summary';
import { attemptsAllowed, bestScore, completionTransition, computePointScore, correctionFor, earnedPoints, gradeAnswer, isFinalAnswer, questionsOf, retryNotice, toPlayerDocument, totalPoints, unansweredRequired, type PlayerDocument, type StoredAnswer } from './course-scoring';
import { TrainingRepository } from './training.repository';
import type { AssignTrainingDto } from './course-learning.dto';
import { effectiveMinReadSeconds, isPassingScore, sanitizeCourseEmailSettings, sanitizeTrainingSettings, substituteCourseEmailTokens, type TrainingSettings } from './engine/settings';

type Answers = Record<string, StoredAnswer>;

/** A course link works only for a person still active in an organisation still active — the rule of "Mon espace" and of the post-simulation page.
 * Someone deactivated (gone, on pause) gets the same answer as an unknown link; reactivating them makes the same link work again. */
function linkUsable(row: { deletedAt: Date | null; employeeStatus: string; organizationActive: boolean }): boolean {
  return !row.deletedAt && row.employeeStatus === 'ACTIVE' && row.organizationActive;
}

/** Between two manual reminders on the same course. */
const REMIND_COOLDOWN_MS = 24 * 60 * 60 * 1000;
export type RemindSkipReason = 'INACTIVE' | 'NOTHING_TO_DO' | 'OPTED_OUT' | 'RECENT' | 'COURSE_UNAVAILABLE';

/**
 * Course assignment, scoring and reporting for Studio courses. Employees have no account: each assignment carries a secret link
 * (only its hash is stored). Every score is computed HERE from the answers a person picked against the version pinned when the
 * course was assigned — nothing the client sends can set or change a result.
 */
@Injectable()
export class CourseLearningService {
  constructor(
    private readonly database: DatabaseService,
    private readonly trainings: TrainingRepository,
    private readonly invites: CourseInviteService,
    private readonly gamification: GamificationService,
    private readonly riskQueue: RiskQueueService,
    private readonly branding: BrandingService,
    private readonly courseFiles: CourseFileService,
  ) {}

  private get db() { return this.database.client; }

  // --- assignment (admin) -----------------------------------------------------------------------------------------------------

  /** Who would receive the course: people picked one by one, the members of the chosen groups and/or everyone active — merged and
   * de-duplicated (a person in two groups, or picked AND in a group, counts once), and always limited to active people of THIS
   * organization: an id from another tenant is silently dropped, never assigned. Groups are resolved NOW (a snapshot): someone who
   * joins the group later is not assigned automatically. */
  private async plan(organizationId: string, dto: AssignTrainingDto, scopedIds: string[] | null = null) {
    const training = await this.trainings.findVisibleFull(organizationId, dto.trainingId);
    if (!training) throw new NotFoundException('Formation introuvable.');
    if (training.status !== 'PUBLISHED' || !training.publishedVersionId) throw new AppException('NOT_PUBLISHED', 'Publiez cette formation avant de l’assigner.');

    const ids = new Set(dto.employeeIds ?? []);
    if (dto.groupIds?.length) {
      const members = await this.db
        .select({ employeeId: employeeGroups.employeeId })
        .from(employeeGroups)
        .innerJoin(groups, eq(groups.id, employeeGroups.groupId))
        .where(and(eq(groups.organizationId, organizationId), inArray(employeeGroups.groupId, dto.groupIds)));
      members.forEach((m) => ids.add(m.employeeId));
    }
    // A member limited to some groups (organization_members.scoped_group_ids) can only hand a course to people of those groups: anyone else is
    // silently left out, as an id of another organization is — never an error that would confirm the person exists.
    const inScope = scopedIds === null ? undefined : inArray(employees.id, scopedIds.length > 0 ? scopedIds : ['00000000-0000-0000-0000-000000000000']);
    const active = and(eq(employees.organizationId, organizationId), isNull(employees.deletedAt), eq(employees.status, 'ACTIVE'), inScope);
    const columns = { id: employees.id, firstName: employees.firstName, lastName: employees.lastName, email: employees.email };
    const people = dto.allEmployees
      ? await this.db.select(columns).from(employees).where(active)
      : ids.size === 0 ? [] : await this.db.select(columns).from(employees).where(and(active, inArray(employees.id, [...ids])));

    const existing = people.length === 0 ? [] : await this.db
      .select({ employeeId: trainingAssignments.employeeId })
      .from(trainingAssignments)
      .where(and(eq(trainingAssignments.organizationId, organizationId), eq(trainingAssignments.trainingId, training.id), isNotNull(trainingAssignments.versionId), inArray(trainingAssignments.employeeId, people.map((p) => p.id))));
    const already = new Set(existing.map((e) => e.employeeId));
    return { training, people, already, fresh: people.filter((p) => !already.has(p.id)) };
  }

  /** The published courses among `trainingIds` that could be handed out today, in the order given — a course withdrawn or unpublished
   * since it was marked mandatory is left out, exactly as assigning it would skip it. */
  async assignableCourses(organizationId: string, trainingIds: string[]): Promise<Array<{ id: string; title: string }>> {
    const found = await Promise.all(trainingIds.map((id) => this.trainings.findVisibleFull(organizationId, id)));
    return found.flatMap((t) => (t && t.status === 'PUBLISHED' && t.publishedVersionId ? [{ id: t.id, title: t.title }] : []));
  }

  /** What "Assigner" would do, without doing it — shown live in the assignment dialog before anything is created. */
  async preview(organizationId: string, dto: AssignTrainingDto, scopedIds: string[] | null = null) {
    const { people, already, fresh } = await this.plan(organizationId, dto, scopedIds);
    const names = fresh.map((p) => `${p.firstName} ${p.lastName}`.trim()).sort((a, b) => a.localeCompare(b, 'fr'));
    return { total: people.length, alreadyAssigned: already.size, willCreate: fresh.length, sample: names.slice(0, 3) };
  }

  async assign(organizationId: string, dto: AssignTrainingDto, scopedIds: string[] | null = null) {
    const { training, people, fresh } = await this.plan(organizationId, dto, scopedIds);
    if (people.length === 0) throw new AppException('NO_RECIPIENT', 'Aucune personne active à assigner.');

    const dueAt = await this.dueAtFor(organizationId, dto.dueDate);
    const tokens = new Map(fresh.map((p) => [p.id, generateSecureToken()]));
    // The unique (course, person) index makes a double click or a concurrent request harmless: a conflicting row is simply skipped.
    const inserted = fresh.length === 0 ? [] : await this.db
      .insert(trainingAssignments)
      .values(fresh.map((p) => ({ organizationId, trainingId: training.id, employeeId: p.id, versionId: training.publishedVersionId!, accessTokenHash: hashToken(tokens.get(p.id)!), dueAt })))
      .onConflictDoNothing()
      .returning({ id: trainingAssignments.id, employeeId: trainingAssignments.employeeId });

    const byEmployee = new Map(people.map((p) => [p.id, p]));
    const wantsEmail = dto.sendEmail !== false && inserted.length > 0;
    if (wantsEmail) {
      const context = await this.inviteContext(organizationId, training);
      const jobs = await Promise.all(inserted.map(async (row) => {
        return this.inviteJob(organizationId, context, row.id, byEmployee.get(row.employeeId)!, tokens.get(row.employeeId)!);
      }));
      await this.invites.dispatch(jobs);
    }
    return {
      created: inserted.map((row) => ({ assignmentId: row.id, employeeId: row.employeeId, name: `${byEmployee.get(row.employeeId)!.firstName} ${byEmployee.get(row.employeeId)!.lastName}`.trim(), email: byEmployee.get(row.employeeId)!.email, path: `/cours/${tokens.get(row.employeeId)}`, invite: wantsEmail ? 'PENDING' as const : 'NOT_SENT' as const })),
      alreadyAssigned: people.length - inserted.length,
      dueAt: dueAt ? dueAt.toISOString() : null,
    };
  }

  /** A deadline picked as a calendar day ends with that day in the ORGANIZATION's time zone (not the server's, not the browser's): "15 décembre" means
   * until 23:59:59 in Paris, whatever time zone the server runs in. A date that does not exist, or that has already ended, is refused. */
  private async dueAtFor(organizationId: string, dueDate: string | undefined): Promise<Date | null> {
    if (!dueDate) return null;
    const [org] = await this.db.select({ timezone: organizations.timezone }).from(organizations).where(eq(organizations.id, organizationId));
    const dueAt = endOfDueDate(dueDate, safeTimeZone(org?.timezone));
    if (!dueAt) throw new AppException('INVALID_DUE_DATE', 'Cette échéance n’est pas une date valide.');
    if (dueAt.getTime() < Date.now()) throw new AppException('DUE_DATE_PAST', 'Cette échéance est déjà passée : choisissez aujourd’hui ou une date à venir.');
    return dueAt;
  }

  /** The assignments one TRAINING awareness-program cycle makes: the same rows and invitations as assign(), tied to the program
   * and its cycle. Which person gets which course is decided by awareness-programs/training-selection.ts; this only writes and
   * sends, and the cycle index makes a retried job for the same slot create nothing twice. */
  async assignForProgram(organizationId: string, programId: string, cycleKey: string, trainingId: string, employeeIds: string[], dueAt: Date | null = null) {
    if (employeeIds.length === 0) return { created: 0 };
    const training = await this.trainings.findVisibleFull(organizationId, trainingId);
    if (!training || training.status !== 'PUBLISHED' || !training.publishedVersionId) return { created: 0 };

    const active = and(eq(employees.organizationId, organizationId), isNull(employees.deletedAt), eq(employees.status, 'ACTIVE'));
    const people = await this.db.select({ id: employees.id, firstName: employees.firstName, lastName: employees.lastName, email: employees.email }).from(employees).where(and(active, inArray(employees.id, employeeIds)));
    if (people.length === 0) return { created: 0 };

    const tokens = new Map(people.map((p) => [p.id, generateSecureToken()]));
    const inserted = await this.db
      .insert(trainingAssignments)
      .values(people.map((p) => ({ organizationId, trainingId: training.id, employeeId: p.id, versionId: training.publishedVersionId!, accessTokenHash: hashToken(tokens.get(p.id)!), programId, cycleKey, dueAt })))
      .onConflictDoNothing()
      .returning({ id: trainingAssignments.id, employeeId: trainingAssignments.employeeId });
    if (inserted.length === 0) return { created: 0 };

    const byEmployee = new Map(people.map((p) => [p.id, p]));
    const context = await this.inviteContext(organizationId, training);
    const jobs = await Promise.all(inserted.map(async (row) => {
      return this.inviteJob(organizationId, context, row.id, byEmployee.get(row.employeeId)!, tokens.get(row.employeeId)!);
    }));
    await this.invites.dispatch(jobs);
    return { created: inserted.length };
  }

  /** Chases the courses a program assigned that are still not finished (including a course to retake after a failed attempt). Each reminder carries its own
   * personal link — the link of the first e-mail keeps working — and is sent at most once per assignment: the claim below is conditional. */
  async remindUnfinishedForProgram(organizationId: string, programId: string, assignedBefore: Date, limit = 200) {
    const due = await this.db
      .select({ id: trainingAssignments.id, trainingId: trainingAssignments.trainingId, employeeId: trainingAssignments.employeeId, firstName: employees.firstName, email: employees.email })
      .from(trainingAssignments)
      .innerJoin(employees, eq(employees.id, trainingAssignments.employeeId))
      .where(and(
        eq(trainingAssignments.organizationId, organizationId),
        eq(trainingAssignments.programId, programId),
        isNull(trainingAssignments.reminderSentAt),
        inArray(trainingAssignments.status, ['ASSIGNED', 'IN_PROGRESS', 'RETAKE_REQUIRED']),
        // A Date inside a raw `sql` fragment is refused by the driver (the whole query fails): the comparison goes through the column.
        lte(trainingAssignments.createdAt, assignedBefore),
        eq(employees.status, 'ACTIVE'),
        eq(employees.remindersEnabled, true),
        isNull(employees.deletedAt),
      ))
      .limit(limit);
    if (due.length === 0) return 0;

    const contexts = new Map<string, Awaited<ReturnType<CourseLearningService['inviteContext']>> | null>();
    const jobs: InviteJob[] = [];
    for (const row of due) {
      if (!contexts.has(row.trainingId)) {
        const training = await this.trainings.findVisibleFull(organizationId, row.trainingId);
        contexts.set(row.trainingId, training && training.status === 'PUBLISHED' && training.publishedVersionId ? await this.inviteContext(organizationId, training) : null);
      }
      const context = contexts.get(row.trainingId);
      if (!context) continue;

      const token = generateSecureToken();
      const [claimed] = await this.db
        .update(trainingAssignments)
        // The reminder carries its own link: the one in the first e-mail — possibly already open in someone's browser — keeps working.
        .set({ reminderTokenHash: hashToken(token), reminderSentAt: new Date() })
        .where(and(eq(trainingAssignments.id, row.id), isNull(trainingAssignments.reminderSentAt)))
        .returning({ id: trainingAssignments.id });
      if (!claimed) continue;
      jobs.push(this.inviteJob(organizationId, context, row.id, row, token, true));
    }
    await this.invites.dispatch(jobs);
    return jobs.length;
  }

  /**
   * A reminder, sent now, to the UNFINISHED courses of the people picked (the "Relancer" action of the Employees list). Nothing is assumed:
   * each person is either reminded or left out for a stated reason, and `dryRun` gives that same answer without sending anything — so the
   * confirmation the person sees is the real outcome. A person who is deactivated, who switched reminders off from their own space, who has
   * nothing left to do, or who was reminded in the last 24 hours (a second reminder the same day is nagging) is skipped.
   */
  async remindEmployees(organizationId: string, employeeIds: string[], scopedIds: string[] | null, dryRun: boolean) {
    const wanted = [...new Set(employeeIds)];
    if (wanted.length === 0) throw new AppException('NO_SELECTION', 'Aucun employé sélectionné.');
    // Same answer for "not yours" and "does not exist": a limited member never learns that someone outside their groups exists.
    if (scopedIds !== null && wanted.some((id) => !scopedIds.includes(id))) throw new NotFoundException('Un ou plusieurs employés sont introuvables.');
    const people = await this.db
      .select({ id: employees.id, firstName: employees.firstName, lastName: employees.lastName, email: employees.email, status: employees.status, remindersEnabled: employees.remindersEnabled })
      .from(employees)
      .where(and(eq(employees.organizationId, organizationId), isNull(employees.deletedAt), inArray(employees.id, wanted)));
    if (people.length !== wanted.length) throw new NotFoundException('Un ou plusieurs employés sont introuvables.');

    const sender = await this.emailStatus(organizationId);
    if (!dryRun && !sender.canSend) throw new AppException('NO_SENDER', 'Aucun serveur d’envoi n’est configuré pour votre organisation : aucun rappel ne peut partir. Configurez l’envoi d’e-mails, puis réessayez.', 409);

    const now = new Date();
    const cutoff = new Date(now.getTime() - REMIND_COOLDOWN_MS);
    const unfinished = await this.db
      .select({ id: trainingAssignments.id, employeeId: trainingAssignments.employeeId, trainingId: trainingAssignments.trainingId, reminderSentAt: trainingAssignments.reminderSentAt })
      .from(trainingAssignments)
      .where(and(eq(trainingAssignments.organizationId, organizationId), isNotNull(trainingAssignments.versionId), inArray(trainingAssignments.employeeId, wanted), inArray(trainingAssignments.status, ['ASSIGNED', 'IN_PROGRESS', 'RETAKE_REQUIRED'])));

    const contexts = new Map<string, Awaited<ReturnType<CourseLearningService['inviteContext']>> | null>();
    for (const trainingId of new Set(unfinished.map((a) => a.trainingId))) {
      const training = await this.trainings.findVisibleFull(organizationId, trainingId);
      contexts.set(trainingId, training && training.status === 'PUBLISHED' && training.publishedVersionId ? await this.inviteContext(organizationId, training) : null);
    }

    type Skip = { employeeId: string; name: string; reason: RemindSkipReason };
    const skipped: Skip[] = [];
    const eligible: Array<{ assignmentId: string; person: (typeof people)[number]; trainingId: string }> = [];
    for (const person of people) {
      const name = `${person.firstName} ${person.lastName}`.trim();
      const mine = unfinished.filter((a) => a.employeeId === person.id);
      const reason = person.status !== 'ACTIVE' ? 'INACTIVE'
        : !person.remindersEnabled ? 'OPTED_OUT'
        : mine.length === 0 ? 'NOTHING_TO_DO'
        : mine.every((a) => a.reminderSentAt && a.reminderSentAt > cutoff) ? 'RECENT'
        : mine.every((a) => !contexts.get(a.trainingId)) ? 'COURSE_UNAVAILABLE'
        : null;
      if (reason) { skipped.push({ employeeId: person.id, name, reason }); continue; }
      for (const a of mine) if (contexts.get(a.trainingId) && !(a.reminderSentAt && a.reminderSentAt > cutoff)) eligible.push({ assignmentId: a.id, person, trainingId: a.trainingId });
    }

    let sent = eligible;
    if (!dryRun) {
      const jobs: InviteJob[] = [];
      sent = [];
      for (const item of eligible) {
        const token = generateSecureToken();
        // The claim is conditional: two people clicking "Relancer" at once, or a scheduled reminder in between, never send twice.
        const [claimed] = await this.db
          .update(trainingAssignments)
          .set({ reminderTokenHash: hashToken(token), reminderSentAt: now })
          .where(and(eq(trainingAssignments.id, item.assignmentId), or(isNull(trainingAssignments.reminderSentAt), lte(trainingAssignments.reminderSentAt, cutoff))))
          .returning({ id: trainingAssignments.id });
        if (!claimed) continue;
        jobs.push(this.inviteJob(organizationId, contexts.get(item.trainingId)!, item.assignmentId, item.person, token, true));
        sent.push(item);
      }
      await this.invites.dispatch(jobs);
      // Someone whose every reminder lost the race is, in the end, "reminded a moment ago".
      for (const person of people) {
        if (!skipped.some((s) => s.employeeId === person.id) && !sent.some((s) => s.person.id === person.id)) skipped.push({ employeeId: person.id, name: `${person.firstName} ${person.lastName}`.trim(), reason: 'RECENT' });
      }
    }
    const remindedPeople = new Set(sent.map((s) => s.person.id)).size;
    return { dryRun, canSend: sender.canSend, people: remindedPeople, assignments: sent.length, skippedCount: skipped.length, skipped: skipped.slice(0, 100) };
  }

  /** The org-wide recurring reminder (trainingSettings.reminderEnabled/reminderFrequencyDays), deliberately disjoint from
   * remindUnfinishedForProgram above: only MANUALLY assigned courses (`programId IS NULL`) — an awareness-program
   * assignment keeps its own one-shot reminder, so nobody gets chased twice for the same course by two mechanisms.
   * Re-sends at most once per `frequencyDays`, gated by "last reminder more than that long ago" rather than a one-shot
   * flag: `ignoreCadence` (the manual "Envoyer un rappel unique maintenant" button) sends regardless of that gate, but
   * still only to people enrolled for at least 7 days, same as the automatic run, and never to someone reminded in the last 24 hours — the
   * floor of the Employees list's "Relancer" (REMIND_COOLDOWN_MS). Without it every click, a double click included, chased everyone again. */
  async remindStaleManualAssignments(organizationId: string, frequencyDays: number, options: { limit?: number; ignoreCadence?: boolean } = {}) {
    const limit = options.limit ?? 200;
    const now = new Date();
    const enrolledBefore = new Date(now.getTime() - 7 * 24 * 60 * 60 * 1000);
    const cadenceCutoff = new Date(now.getTime() - (options.ignoreCadence ? REMIND_COOLDOWN_MS : frequencyDays * 24 * 60 * 60 * 1000));
    const due = await this.db
      .select({ id: trainingAssignments.id, trainingId: trainingAssignments.trainingId, employeeId: trainingAssignments.employeeId, firstName: employees.firstName, email: employees.email, reminderSentAt: trainingAssignments.reminderSentAt })
      .from(trainingAssignments)
      .innerJoin(employees, eq(employees.id, trainingAssignments.employeeId))
      .where(and(
        eq(trainingAssignments.organizationId, organizationId),
        isNull(trainingAssignments.programId),
        inArray(trainingAssignments.status, ['ASSIGNED', 'IN_PROGRESS', 'RETAKE_REQUIRED']),
        lte(trainingAssignments.createdAt, enrolledBefore),
        or(isNull(trainingAssignments.reminderSentAt), lte(trainingAssignments.reminderSentAt, cadenceCutoff)),
        eq(employees.status, 'ACTIVE'),
        eq(employees.remindersEnabled, true),
        isNull(employees.deletedAt),
      ))
      .limit(limit);
    if (due.length === 0) return 0;

    const contexts = new Map<string, Awaited<ReturnType<CourseLearningService['inviteContext']>> | null>();
    const jobs: InviteJob[] = [];
    for (const row of due) {
      if (!contexts.has(row.trainingId)) {
        const training = await this.trainings.findVisibleFull(organizationId, row.trainingId);
        contexts.set(row.trainingId, training && training.status === 'PUBLISHED' && training.publishedVersionId ? await this.inviteContext(organizationId, training) : null);
      }
      const context = contexts.get(row.trainingId);
      if (!context) continue;

      const token = generateSecureToken();
      const [claimed] = await this.db
        .update(trainingAssignments)
        .set({ reminderTokenHash: hashToken(token), reminderSentAt: now })
        .where(and(eq(trainingAssignments.id, row.id), or(isNull(trainingAssignments.reminderSentAt), lte(trainingAssignments.reminderSentAt, cadenceCutoff))))
        .returning({ id: trainingAssignments.id });
      if (!claimed) continue;
      jobs.push(this.inviteJob(organizationId, context, row.id, row, token, true));
    }
    await this.invites.dispatch(jobs);
    return jobs.length;
  }

  /** Invitations a restart left PENDING, or that failed for a reason worth another try (a busy server, a dropped connection) — at most three attempts in all,
   * with growing delays. A failure that cannot fix itself (no sending server configured) is left alone: retrying would change nothing. Each retry rotates
   * the personal link first, exactly as "Renvoyer" does (only a hash is stored), which is harmless here: the previous e-mail never reached anyone. */
  async retryInvites(limit = 100) {
    const now = new Date();
    const MAX_ATTEMPTS = 3;
    const pendingBefore = new Date(now.getTime() - 10 * 60_000);
    const secondTryAfter = new Date(now.getTime() - 30 * 60_000);
    const thirdTryAfter = new Date(now.getTime() - 4 * 3_600_000);
    const rows = await this.db
      .select({ id: trainingAssignments.id, organizationId: trainingAssignments.organizationId, timezone: organizations.timezone, sendingHours: organizations.sendingHours })
      .from(trainingAssignments)
      .innerJoin(employees, eq(employees.id, trainingAssignments.employeeId))
      .innerJoin(organizations, eq(organizations.id, trainingAssignments.organizationId))
      .where(and(
        isNotNull(trainingAssignments.versionId),
        eq(trainingAssignments.status, 'ASSIGNED'),
        isNotNull(trainingAssignments.inviteDispatchedAt),
        sql`${trainingAssignments.inviteAttempts} < ${MAX_ATTEMPTS}`,
        or(
          and(eq(trainingAssignments.inviteStatus, 'PENDING'), lt(trainingAssignments.inviteDispatchedAt, pendingBefore)),
          and(
            eq(trainingAssignments.inviteStatus, 'FAILED'),
            or(isNull(trainingAssignments.inviteError), sql`${trainingAssignments.inviteError} <> ${NO_TRANSPORT_REASON}`),
            or(
              and(sql`${trainingAssignments.inviteAttempts} <= 1`, lt(trainingAssignments.inviteDispatchedAt, secondTryAfter)),
              and(sql`${trainingAssignments.inviteAttempts} >= 2`, lt(trainingAssignments.inviteDispatchedAt, thirdTryAfter)),
            ),
          ),
        ),
        eq(employees.status, 'ACTIVE'),
        isNull(employees.deletedAt),
        eq(organizations.isActive, true),
        isNull(organizations.automationPausedAt),
        gt(trainingAssignments.createdAt, new Date(now.getTime() - 14 * 86_400_000)),
      ))
      .limit(limit);
    let retried = 0;
    for (const row of rows) {
      if (!isWithinSendingWindow(now, safeTimeZone(row.timezone), sanitizeSendingHours(row.sendingHours))) continue;
      try {
        await this.resendInvite(row.organizationId, row.id);
        retried += 1;
      } catch {
        // A person who left, a course withdrawn: nothing to retry — the next pass will not select it again once its state changed.
      }
    }
    return retried;
  }

  /** A member limited to some groups may act only on the assignments of people in those groups; any other assignment answers exactly like an
   * unknown one (404), so the answer never confirms that it exists. */
  async assertAssignmentInScope(organizationId: string, assignmentId: string, scopedIds: string[] | null) {
    if (scopedIds === null) return;
    const [row] = await this.db.select({ employeeId: trainingAssignments.employeeId }).from(trainingAssignments).where(and(eq(trainingAssignments.id, assignmentId), eq(trainingAssignments.organizationId, organizationId)));
    if (!row || !scopedIds.includes(row.employeeId)) throw new NotFoundException('Assignation introuvable.');
  }

  /** Takes a course back from someone who has not started it. Anyone with an attempt keeps their results — a score is never
   * destroyed by an "unassign". */
  async unassign(organizationId: string, assignmentId: string) {
    const [row] = await this.db
      .select({ id: trainingAssignments.id, status: trainingAssignments.status, attempts: sql<number>`(select count(*)::int from ${trainingAttempts} ta where ta.assignment_id = ${trainingAssignments.id})` })
      .from(trainingAssignments)
      .where(and(eq(trainingAssignments.id, assignmentId), eq(trainingAssignments.organizationId, organizationId), isNotNull(trainingAssignments.versionId)));
    if (!row) throw new NotFoundException('Assignation introuvable.');
    if (row.status !== 'ASSIGNED' || Number(row.attempts) > 0) throw new ConflictException('Cette personne a déjà commencé le cours : ses résultats sont conservés.');
    // Human Risk mirrors every assignment as an intervention (RiskInterventionService.syncFromTraining). Taken back, the course is no intervention any more:
    // its mirror goes with it, in the same transaction — it used to stay « Formation assignée » for ever in the interventions list (audit of 2026-12-10).
    await this.db.transaction(async (tx) => {
      const removed = await tx.delete(trainingAssignments).where(and(eq(trainingAssignments.id, row.id), eq(trainingAssignments.status, 'ASSIGNED'))).returning({ id: trainingAssignments.id });
      if (removed.length > 0) await tx.delete(riskInterventions).where(and(eq(riskInterventions.organizationId, organizationId), eq(riskInterventions.source, 'TRAINING_ASSIGNMENT'), eq(riskInterventions.sourceId, row.id), eq(riskInterventions.status, 'ASSIGNED')));
    });
    return { assignmentId: row.id, removed: true };
  }

  /** What the e-mail says about the course and who sends it: organization name, course facts, number of questions of the pinned
   * version, and the organization's course-email customization (sender identity, custom subject/body, theme toggle). */
  private async inviteContext(organizationId: string, training: { id: string; title: string; category: string; description: string | null; durationMinutes: number | null; difficulty: string | null; publishedVersionId: string | null }) {
    const [org] = await this.db.select({ name: organizations.name, slug: organizations.slug, courseEmailSettings: organizations.courseEmailSettings }).from(organizations).where(eq(organizations.id, organizationId));
    const [version] = training.publishedVersionId ? await this.db.select({ content: trainingVersions.content }).from(trainingVersions).where(eq(trainingVersions.id, training.publishedVersionId)) : [];
    return {
      orgName: org?.name ?? '',
      orgSlug: org?.slug ?? null,
      emailSettings: sanitizeCourseEmailSettings(org?.courseEmailSettings).settings,
      course: { courseTitle: training.title, category: training.category, description: training.description, durationMinutes: training.durationMinutes, difficulty: training.difficulty as 'BEGINNER' | 'INTERMEDIATE' | 'ADVANCED' | null, questionCount: version ? questionsOf(version.content as CourseDocument).length : 0 },
    };
  }

  /** The custom-theme fields for one send: null/undefined whenever the organization keeps the default theme, so
   * renderCourseInviteEmail falls back to its own hardcoded copy exactly as before customization existed. */
  private customEmailFields(context: Awaited<ReturnType<CourseLearningService['inviteContext']>>, firstName: string, reminder: boolean) {
    const { emailSettings } = context;
    if (emailSettings.useDefaultTheme) return { customSubject: null, customBody: null, senderNameOverride: emailSettings.senderName, senderEmailOverride: emailSettings.senderEmail };
    const vars = { firstName, companyName: context.orgName, courseName: context.course.courseTitle };
    const subjectTemplate = reminder ? emailSettings.reminderSubject : emailSettings.invitationSubject;
    const bodyTemplate = reminder ? emailSettings.reminderBody : emailSettings.invitationBody;
    return {
      customSubject: subjectTemplate ? substituteCourseEmailTokens(subjectTemplate, vars) : null,
      customBody: bodyTemplate ? substituteCourseEmailTokens(bodyTemplate, vars) : null,
      senderNameOverride: emailSettings.senderName,
      senderEmailOverride: emailSettings.senderEmail,
    };
  }

  private inviteJob(organizationId: string, context: Awaited<ReturnType<CourseLearningService['inviteContext']>>, assignmentId: string, person: { firstName: string; email: string }, token: string, reminder = false): InviteJob {
    return { assignmentId, organizationId, to: person.email, data: { orgName: context.orgName, firstName: person.firstName, ...context.course, url: `${appBaseUrl()}/cours/${token}`, portalUrl: `${appBaseUrl()}${portalEntryPath(context.orgSlug)}`, reminder, ...this.customEmailFields(context, person.firstName, reminder) } };
  }

  /** Which identity an assignment e-mail would leave from — drives the dialog's "sent from …" line (or its "no server" warning). */
  emailStatus(organizationId: string) {
    return this.invites.sender(organizationId).then((s) => ({ canSend: s.mode !== 'none', ...s }));
  }

  /** The exact e-mail a person would get (example name and link), for the dialog's preview. */
  async emailPreview(organizationId: string, trainingId: string) {
    const training = await this.trainings.findVisibleFull(organizationId, trainingId);
    if (!training) throw new NotFoundException('Formation introuvable.');
    const context = await this.inviteContext(organizationId, training);
    const { subject, html } = this.invites.preview({ orgName: context.orgName, ...context.course, ...this.customEmailFields(context, 'Camille', false) });
    return { subject, html };
  }

  /** Re-sends the e-mail: the link is rotated first (only its hash is stored, so the original cannot be re-read) — the previous one
   * stops working, exactly as with "Nouveau lien". */
  async resendInvite(organizationId: string, assignmentId: string) {
    const [row] = await this.db
      .select({ assignment: trainingAssignments, firstName: employees.firstName, email: employees.email, employeeStatus: employees.status, deletedAt: employees.deletedAt })
      .from(trainingAssignments)
      .innerJoin(employees, eq(employees.id, trainingAssignments.employeeId))
      .where(and(eq(trainingAssignments.id, assignmentId), eq(trainingAssignments.organizationId, organizationId), isNotNull(trainingAssignments.versionId)));
    if (!row) throw new NotFoundException('Assignation introuvable.');
    if (row.deletedAt || row.employeeStatus !== 'ACTIVE') throw new ConflictException('Cette personne n’est plus active : aucun e-mail n’a été envoyé.');
    const training = await this.trainings.findVisibleFull(organizationId, row.assignment.trainingId);
    if (!training) throw new NotFoundException('Formation introuvable.');
    const token = generateSecureToken();
    await this.db.update(trainingAssignments).set({ accessTokenHash: hashToken(token), launchTokenHash: null, reminderTokenHash: null }).where(eq(trainingAssignments.id, assignmentId));
    const context = await this.inviteContext(organizationId, training);
    await this.invites.dispatch([this.inviteJob(organizationId, context, assignmentId, row, token)]);
    return { assignmentId, path: `/cours/${token}`, invite: 'PENDING' as const };
  }

  /** A fresh link for an existing assignment — the previous one stops working at once. */
  async regenerateLink(organizationId: string, assignmentId: string) {
    const token = generateSecureToken();
    const [updated] = await this.db
      .update(trainingAssignments)
      .set({ accessTokenHash: hashToken(token), launchTokenHash: null, reminderTokenHash: null })
      .where(and(eq(trainingAssignments.id, assignmentId), eq(trainingAssignments.organizationId, organizationId), isNotNull(trainingAssignments.versionId)))
      .returning({ id: trainingAssignments.id });
    if (!updated) throw new NotFoundException('Assignation introuvable.');
    return { assignmentId: updated.id, path: `/cours/${token}` };
  }

  // --- reports (admin) --------------------------------------------------------------------------------------------------------

  private async assignmentRows(organizationId: string, filter?: { employeeId?: string; trainingId?: string; scopedIds?: string[] | null; activeOnly?: boolean }): Promise<AssignmentRow[]> {
    const conditions = [eq(trainingAssignments.organizationId, organizationId), isNotNull(trainingAssignments.versionId), eq(employees.organizationId, organizationId), isNull(employees.deletedAt)];
    // Follow-up lists only: someone deactivated (left, on pause) can neither be e-mailed nor act, so they are not "to chase". Reports keep them — their results stay theirs.
    if (filter?.activeOnly) conditions.push(eq(employees.status, 'ACTIVE'));
    if (filter?.employeeId) conditions.push(eq(trainingAssignments.employeeId, filter.employeeId));
    if (filter?.trainingId) conditions.push(eq(trainingAssignments.trainingId, filter.trainingId));
    // Group-scoped access (docs/audits/permissions-audit.md §J action #17) — per-employee rows
    // only, never the org-wide aggregates (coursesReport/overviewReport each call this with no
    // scope at all, by design).
    if (filter?.scopedIds !== undefined && filter.scopedIds !== null) {
      conditions.push(inArray(trainingAssignments.employeeId, filter.scopedIds.length > 0 ? filter.scopedIds : ['00000000-0000-0000-0000-000000000000']));
    }
    const rows = await this.db
      .select({
        assignmentId: trainingAssignments.id,
        employeeId: trainingAssignments.employeeId,
        firstName: employees.firstName,
        lastName: employees.lastName,
        trainingId: trainingAssignments.trainingId,
        trainingTitle: trainingModules.title,
        trainingCategory: trainingModules.category,
        status: trainingAssignments.status,
        createdAt: trainingAssignments.createdAt,
        startedAt: trainingAssignments.startedAt,
        completedAt: trainingAssignments.completedAt,
        bestScore: trainingAssignments.score,
        attemptCount: sql<number>`(select count(*)::int from ${trainingAttempts} ta where ta.assignment_id = ${trainingAssignments.id})`,
        inviteStatus: trainingAssignments.inviteStatus,
        inviteSentAt: trainingAssignments.inviteSentAt,
        inviteError: trainingAssignments.inviteError,
        dueAt: trainingAssignments.dueAt,
        lastAttemptAt: sql<Date | null>`(select max(coalesce(ta.completed_at, ta.started_at)) from ${trainingAttempts} ta where ta.assignment_id = ${trainingAssignments.id})`,
      })
      .from(trainingAssignments)
      .innerJoin(employees, eq(employees.id, trainingAssignments.employeeId))
      .innerJoin(trainingModules, eq(trainingModules.id, trainingAssignments.trainingId))
      .where(and(...conditions));
    return rows.map(({ lastAttemptAt, ...r }) => {
      const times = [lastAttemptAt ? new Date(lastAttemptAt) : null, r.startedAt, r.completedAt].filter((d): d is Date => d !== null).map((d) => d.getTime());
      return { ...r, employeeName: `${r.firstName} ${r.lastName}`.trim(), attemptCount: Number(r.attemptCount), lastActivityAt: times.length ? new Date(Math.max(...times)) : null };
    });
  }

  /** Everyone the report should list even with nothing assigned yet: the organization's active people (people who were assigned
   * something are added by the aggregation itself, even if they have since been deactivated). */
  private async knownPeople(organizationId: string, scopedIds: string[] | null = null) {
    const conditions = [eq(employees.organizationId, organizationId), isNull(employees.deletedAt), eq(employees.status, 'ACTIVE')];
    if (scopedIds !== null) conditions.push(inArray(employees.id, scopedIds.length > 0 ? scopedIds : ['00000000-0000-0000-0000-000000000000']));
    const people = await this.db.select({ id: employees.id, firstName: employees.firstName, lastName: employees.lastName }).from(employees).where(and(...conditions));
    return people.map((p) => ({ id: p.id, name: `${p.firstName} ${p.lastName}`.trim() }));
  }

  /** The organization's published Studio courses — listed even before anyone has been given them. */
  private async knownCourses(organizationId: string) {
    const courses = await this.db.select({ id: trainingModules.id, title: trainingModules.title }).from(trainingModules).where(and(eq(trainingModules.organizationId, organizationId), eq(trainingModules.status, 'PUBLISHED'), isNotNull(trainingModules.publishedVersionId)));
    return courses.map((c) => ({ id: c.id, name: c.title }));
  }

  async usersReport(organizationId: string, scopedIds: string[] | null = null) { return usersReport(await this.assignmentRows(organizationId, { scopedIds }), await this.knownPeople(organizationId, scopedIds)); }
  async coursesReport(organizationId: string) { return coursesReport(await this.assignmentRows(organizationId), await this.knownCourses(organizationId)); }
  /** The charts at the top of the Rapport de formation page — org-wide, not scoped to one person or course. */
  async overviewReport(organizationId: string) { return overviewReport(await this.assignmentRows(organizationId)); }

  /** Unfinished assignments sitting untouched for at least `thresholdDays` — the follow-up list behind the "Personnes à
   * relancer" panel. Same tenant/active-employee scoping as every other report here (assignmentRows already filters out
   * deactivated people when asked with `activeOnly`), so a relaunch action never targets someone who can no longer be e-mailed. */
  async staleAssignments(organizationId: string, thresholdDays: number, scopedIds: string[] | null = null) {
    return staleAssignments(await this.assignmentRows(organizationId, { scopedIds, activeOnly: true }), new Date(), thresholdDays);
  }

  /** Per-question success rate for a course, resolved against its CURRENT published version — see course-report.ts for why a
   * removed question simply disappears from this list rather than showing a stale 0%. Draft-only courses (never published)
   * have no scored attempts to speak of, so they get an empty list rather than an error. */
  async courseQuestionStats(organizationId: string, trainingId: string) {
    const training = await this.trainings.findVisibleFull(organizationId, trainingId);
    if (!training) throw new NotFoundException('Formation introuvable.');
    const published = await this.trainings.findPublishedVersionOf(organizationId, trainingId);
    if (!published) return { trainingId, questions: [] };
    const questions = questionsOf(published.content as CourseDocument).map((q) => ({ id: q.id, prompt: q.prompt, kind: q.kind }));
    if (questions.length === 0) return { trainingId, questions: [] };

    const attempts = await this.db
      .select({ answers: trainingAttempts.answers })
      .from(trainingAttempts)
      .where(and(eq(trainingAttempts.organizationId, organizationId), eq(trainingAttempts.trainingId, trainingId), isNotNull(trainingAttempts.completedAt)));

    return { trainingId, questions: questionStats(questions, attempts.map((a) => a.answers as Answers)) };
  }

  /** "Voir" on a person: each of their courses with the result of every attempt. */
  async userDetail(organizationId: string, employeeId: string, scopedIds: string[] | null = null) {
    if (scopedIds !== null && !scopedIds.includes(employeeId)) throw new NotFoundException('Employé introuvable.');
    const [person] = await this.db.select({ id: employees.id, firstName: employees.firstName, lastName: employees.lastName, email: employees.email }).from(employees).where(and(eq(employees.id, employeeId), eq(employees.organizationId, organizationId), isNull(employees.deletedAt)));
    if (!person) throw new NotFoundException('Employé introuvable.');
    const rows = await this.assignmentRows(organizationId, { employeeId });
    return { employeeId, name: `${person.firstName} ${person.lastName}`.trim(), email: person.email, summary: aggregate(employeeId, '', rows), courses: await this.withAttempts(organizationId, rows) };
  }

  /** "Voir" on a course: each assigned person with their result. A member limited to some groups sees only the people of those groups; the
   * headline figures stay organisation-wide, the documented rule for aggregates (employees/employee-scope.ts). */
  async courseDetail(organizationId: string, trainingId: string, scopedIds: string[] | null = null) {
    const training = await this.trainings.findVisibleFull(organizationId, trainingId);
    if (!training) throw new NotFoundException('Formation introuvable.');
    const rows = await this.assignmentRows(organizationId, { trainingId });
    const inScope = scopedIds === null ? null : new Set(scopedIds);
    const visible = inScope === null ? rows : rows.filter((r) => inScope.has(r.employeeId));
    return { trainingId, title: training.title, summary: aggregate(trainingId, training.title, rows), people: await this.withAttempts(organizationId, visible) };
  }

  private async withAttempts(organizationId: string, rows: AssignmentRow[]) {
    const attempts = rows.length === 0 ? [] : await this.db
      .select({ assignmentId: trainingAttempts.assignmentId, attemptNumber: trainingAttempts.attemptNumber, score: trainingAttempts.score, correctCount: trainingAttempts.correctCount, questionCount: trainingAttempts.questionCount, startedAt: trainingAttempts.startedAt, completedAt: trainingAttempts.completedAt })
      .from(trainingAttempts)
      .where(and(eq(trainingAttempts.organizationId, organizationId), inArray(trainingAttempts.assignmentId, rows.map((r) => r.assignmentId))))
      .orderBy(asc(trainingAttempts.attemptNumber));
    return rows.map((r) => ({ ...r, attempts: attempts.filter((a) => a.assignmentId === r.assignmentId).map(({ assignmentId: _a, ...rest }) => { void _a; return rest; }) }));
  }

  /** The spreadsheet behind a detail page: one line per (course, person) with every date and duration. */
  async exportDetailCsv(organizationId: string, kind: 'user' | 'course', id: string, scopedIds: string[] | null = null) {
    const detail = kind === 'user' ? await this.userDetail(organizationId, id, scopedIds) : await this.courseDetail(organizationId, id, scopedIds);
    const rows = kind === 'user' ? (detail as Awaited<ReturnType<CourseLearningService['userDetail']>>).courses : (detail as Awaited<ReturnType<CourseLearningService['courseDetail']>>).people;
    const day = (d: Date | null) => (d ? d.toISOString().slice(0, 10) : null);
    const minutes = (from: Date | null, to: Date | null) => (from && to ? Math.round((to.getTime() - from.getTime()) / 60_000) : null);
    const statusLabel = { ASSIGNED: 'Non débuté', IN_PROGRESS: 'En cours', COMPLETED: 'Terminé', RETAKE_REQUIRED: 'À recommencer' } as const;
    const header = [kind === 'user' ? 'Cours' : 'Personne', ...(kind === 'user' ? ['Catégorie'] : []), 'Statut', 'Score %', 'Nouvelles tentatives', 'Date d’inscription', 'Date de début', 'Date de fin', 'Durée depuis le début (minutes)', 'Durée depuis l’inscription (minutes)'];
    return toCsv(header, rows.map((r) => [kind === 'user' ? r.trainingTitle : r.employeeName, ...(kind === 'user' ? [r.trainingCategory] : []), statusLabel[r.status], r.bestScore, Math.max(r.attemptCount - 1, 0), day(r.createdAt), day(r.startedAt), day(r.completedAt), minutes(r.startedAt, r.completedAt), minutes(r.createdAt, r.completedAt)]));
  }

  async exportCsv(organizationId: string, tab: 'users' | 'courses', scopedIds: string[] | null = null) {
    const rows = await this.assignmentRows(organizationId, tab === 'users' ? { scopedIds } : undefined);
    const lines = tab === 'users' ? usersReport(rows, await this.knownPeople(organizationId, scopedIds)) : coursesReport(rows, await this.knownCourses(organizationId));
    const header = [tab === 'users' ? 'Nom d’utilisateur' : 'Cours', 'Cours assignés', 'Cours débutés', 'Cours terminés', 'Progression %', 'Note moyenne %', 'Dernière activité', 'Durée moyenne depuis le début (minutes)', 'Durée moyenne depuis l’inscription (minutes)', 'Nombre total de nouvelles tentatives'];
    const minutes = (ms: number | null) => (ms === null ? null : Math.round(ms / 60_000));
    return toCsv(header, lines.map((l) => [l.name, l.assigned, l.startedCount, l.completedCount, l.completedPercent, l.avgScore, l.lastActivityAt ? l.lastActivityAt.slice(0, 10) : null, minutes(l.avgMsFromStart), minutes(l.avgMsFromAssignment), l.totalRetries]));
  }

  // --- the learner (public, secret link only) ---------------------------------------------------------------------------------

  /** Token → (organisation, employee) only — for a caller that wants to act on behalf of this employee without
   * needing the course content itself (e.g. minting a "Mon espace" link from inside an open course page). */
  async resolveEmployee(token: string) {
    const { assignment } = await this.byToken(token);
    return { organizationId: assignment.organizationId, employeeId: assignment.employeeId };
  }

  /** A personal link is one of three columns: the e-mail's, the one minted from "Mon espace" or the post-simulation page, the reminder's. */
  private tokenMatches(token: string) {
    const hash = hashToken(token);
    return or(eq(trainingAssignments.accessTokenHash, hash), eq(trainingAssignments.launchTokenHash, hash), eq(trainingAssignments.reminderTokenHash, hash));
  }

  private async byToken(token: string) {
    const [row] = await this.db
      .select({
        assignment: trainingAssignments,
        title: trainingModules.title,
        description: trainingModules.description,
        category: trainingModules.category,
        thumbnailUrl: trainingModules.thumbnailUrl,
        durationMinutes: trainingModules.durationMinutes,
        difficulty: trainingModules.difficulty,
        deletedAt: employees.deletedAt,
        employeeStatus: employees.status,
        organizationActive: organizations.isActive,
        versionContent: trainingVersions.content,
      })
      .from(trainingAssignments)
      .innerJoin(employees, eq(employees.id, trainingAssignments.employeeId))
      .innerJoin(organizations, eq(organizations.id, trainingAssignments.organizationId))
      .innerJoin(trainingModules, eq(trainingModules.id, trainingAssignments.trainingId))
      .innerJoin(trainingVersions, eq(trainingVersions.id, trainingAssignments.versionId))
      .where(and(this.tokenMatches(token), isNotNull(trainingAssignments.versionId)));
    if (!row || !linkUsable(row)) throw new NotFoundException('Ce lien n’est pas valide.');
    return { assignment: row.assignment, title: row.title, description: row.description, category: row.category, thumbnailUrl: row.thumbnailUrl, durationMinutes: row.durationMinutes, difficulty: row.difficulty, doc: row.versionContent as CourseDocument };
  }

  private async latestAttempt(assignmentId: string) {
    const [attempt] = await this.db.select().from(trainingAttempts).where(eq(trainingAttempts.assignmentId, assignmentId)).orderBy(desc(trainingAttempts.attemptNumber)).limit(1);
    return attempt;
  }

  /** What was already answered in an attempt, WITH the correction (the person has already been shown it). */
  private answeredView(doc: CourseDocument, answers: Answers) {
    const byId = new Map(questionsOf(doc).map((q) => [q.id, q]));
    return Object.fromEntries(Object.entries(answers).filter(([id]) => byId.has(id)).map(([id, a]) => {
      const question = byId.get(id)!;
      // A question with tries left shows only what a wrong try is allowed to reveal; a settled one shows its full correction.
      const shown = isFinalAnswer(a) ? correctionFor(question, a.correct, a.optionIds, a.tries) : retryNotice(question, a.optionIds, Math.max(attemptsAllowed(question) - (a.tries ?? 1), 0));
      return [id, { optionIds: a.optionIds, ...shown }];
    }));
  }

  /** What the certificate PDF needs — nothing more. 404 for an invalid token (same message as every other public
   * route here, never hinting whether a token almost worked), 409 for a real token whose course isn't finished yet:
   * there is genuinely nothing to certify, not a broken link. */
  async certificateData(token: string) {
    const [row] = await this.db
      .select({
        status: trainingAssignments.status,
        completedAt: trainingAssignments.completedAt,
        firstName: employees.firstName,
        lastName: employees.lastName,
        deletedAt: employees.deletedAt,
        employeeStatus: employees.status,
        organizationActive: organizations.isActive,
        title: trainingModules.title,
        organizationId: trainingAssignments.organizationId,
        versionContent: trainingVersions.content,
      })
      .from(trainingAssignments)
      .innerJoin(employees, eq(employees.id, trainingAssignments.employeeId))
      .innerJoin(organizations, eq(organizations.id, trainingAssignments.organizationId))
      .innerJoin(trainingModules, eq(trainingModules.id, trainingAssignments.trainingId))
      .innerJoin(trainingVersions, eq(trainingVersions.id, trainingAssignments.versionId))
      .where(and(this.tokenMatches(token), isNotNull(trainingAssignments.versionId)));
    if (!row || !linkUsable(row)) throw new NotFoundException('Ce lien n’est pas valide.');
    // An author may turn the certificate off for a course: there is then nothing to download, for the person or anyone else.
    if (!effectiveSettings(row.versionContent as CourseDocument).certificate) throw new NotFoundException('Cette formation ne délivre pas de certificat.');
    if (row.status !== 'COMPLETED' || !row.completedAt) throw new ConflictException('Cette formation n’est pas encore terminée.');
    return { employeeName: `${row.firstName} ${row.lastName}`.trim(), trainingTitle: row.title, completedAt: row.completedAt, organizationId: row.organizationId };
  }

  /** Same certificate as above, reached by an admin from the organization's own reports (`/formations`)
   * instead of by the person's own link — the certificate itself has always existed and worked, it was
   * only ever reachable from the employee's side (the public course player, "Mon espace"); an admin
   * showing it in a sales demo, or re-sending a lost one, had nowhere to click. Scoped by organizationId
   * from the session, never from the URL — the same tenant check every other training-reports route uses. */
  async certificateDataForAdmin(organizationId: string, assignmentId: string) {
    const [row] = await this.db
      .select({
        status: trainingAssignments.status,
        completedAt: trainingAssignments.completedAt,
        firstName: employees.firstName,
        lastName: employees.lastName,
        title: trainingModules.title,
        versionContent: trainingVersions.content,
      })
      .from(trainingAssignments)
      .innerJoin(employees, eq(employees.id, trainingAssignments.employeeId))
      .innerJoin(trainingModules, eq(trainingModules.id, trainingAssignments.trainingId))
      .innerJoin(trainingVersions, eq(trainingVersions.id, trainingAssignments.versionId))
      .where(and(eq(trainingAssignments.id, assignmentId), eq(trainingAssignments.organizationId, organizationId), isNotNull(trainingAssignments.versionId)));
    if (!row) throw new NotFoundException('Assignation introuvable.');
    if (!effectiveSettings(row.versionContent as CourseDocument).certificate) throw new NotFoundException('Cette formation ne délivre pas de certificat.');
    if (row.status !== 'COMPLETED' || !row.completedAt) throw new ConflictException('Cette formation n’est pas encore terminée.');
    return { employeeName: `${row.firstName} ${row.lastName}`.trim(), trainingTitle: row.title, completedAt: row.completedAt, organizationId };
  }

  private async orgTrainingSettings(organizationId: string): Promise<TrainingSettings> {
    const [org] = await this.db.select({ settings: organizations.trainingSettings }).from(organizations).where(eq(organizations.id, organizationId));
    return sanitizeTrainingSettings(org?.settings).settings;
  }

  /** Raises every SLIDE's own `minReadSeconds` to the organization's floor (never lowers an author's higher value). */
  private withEffectiveDwell(doc: PlayerDocument, settings: TrainingSettings): PlayerDocument {
    if (!settings.minSlideDwellEnabled) return doc;
    return { ...doc, sections: doc.sections.map((s) => ({ ...s, items: s.items.map((item) => (item.type === 'SLIDE' ? { ...item, minReadSeconds: effectiveMinReadSeconds(item.minReadSeconds, settings) } : item)) })) };
  }

  async getCourse(token: string) {
    const { assignment, title, description, category, thumbnailUrl, durationMinutes, difficulty, doc } = await this.byToken(token);
    const latest = await this.latestAttempt(assignment.id);
    const open = latest && !latest.completedAt ? latest : null;
    const settings = await this.orgTrainingSettings(assignment.organizationId);
    return {
      // The written commitments the person has already confirmed (ids only), so a reload keeps them done.
      acknowledged: await this.acknowledgedItemIds(assignment.id),
      branding: await this.branding.publicBranding(assignment.organizationId),
      title,
      description,
      category,
      thumbnailUrl,
      durationMinutes,
      difficulty,
      status: assignment.status,
      bestScore: assignment.score,
      attemptCount: latest?.attemptNumber ?? 0,
      questionCount: questionsOf(doc).length,
      course: this.withEffectiveDwell(toPlayerDocument(doc), settings),
      attempt: open ? { attemptNumber: open.attemptNumber, answered: this.answeredView(doc, open.answers as Answers) } : null,
      lastResult: latest?.completedAt ? { score: latest.score, correctCount: latest.correctCount, questionCount: latest.questionCount } : null,
      // The course's own bar when its author set one, else the organisation's.
      requiredScore: effectiveSettings(doc).passingScore ?? (settings.minPassingScoreEnabled ? settings.minPassingScore : null),
    };
  }

  /** Opens an attempt (or resumes the open one). Starting again after a completed or below-threshold attempt is a
   * "nouvelle tentative" — RETAKE_REQUIRED is accepted here exactly like COMPLETED, no separate retry flow or attempt cap. */
  async start(token: string) {
    const { assignment, doc } = await this.byToken(token);
    let attempt = await this.latestAttempt(assignment.id);
    if (!attempt || attempt.completedAt) {
      try {
        [attempt] = await this.db.insert(trainingAttempts).values({ organizationId: assignment.organizationId, assignmentId: assignment.id, trainingId: assignment.trainingId, employeeId: assignment.employeeId, versionId: assignment.versionId!, attemptNumber: (attempt?.attemptNumber ?? 0) + 1, questionCount: questionsOf(doc).length }).returning();
      } catch (cause) {
        // Two simultaneous "start" calls: the unique (assignment, number) index lets exactly one win — the other resumes it.
        if ((cause as { code?: string; cause?: { code?: string } }).code !== '23505' && (cause as { cause?: { code?: string } }).cause?.code !== '23505') throw cause;
        attempt = (await this.latestAttempt(assignment.id))!;
      }
      if (assignment.status === 'ASSIGNED' || assignment.status === 'RETAKE_REQUIRED') await this.db.update(trainingAssignments).set({ status: 'IN_PROGRESS', startedAt: new Date() }).where(and(eq(trainingAssignments.id, assignment.id), inArray(trainingAssignments.status, ['ASSIGNED', 'RETAKE_REQUIRED'])));
    }
    return { attemptNumber: attempt.attemptNumber, answered: this.answeredView(doc, attempt.answers as Answers) };
  }

  async answer(token: string, questionId: string, optionIds: string[]) {
    const { assignment, doc } = await this.byToken(token);
    const attempt = await this.latestAttempt(assignment.id);
    if (!attempt || attempt.completedAt) throw new ConflictException('Aucune tentative en cours.');
    const question = questionsOf(doc).find((q) => q.id === questionId);
    if (!question) throw new AppException('UNKNOWN_QUESTION', 'Question inconnue.');

    const stored = (attempt.answers as Answers)[questionId];
    // A settled question is never graded again: a replayed or concurrent submit just gets the same correction back.
    if (stored && isFinalAnswer(stored)) return correctionFor(question, stored.correct, stored.optionIds, stored.tries);

    const graded = gradeAnswer(question, stored, optionIds);
    const entry = JSON.stringify(graded.entry);
    const triesBefore = (graded.entry.tries ?? 1) - 1;
    // Two guards make a replayed or concurrent submit unable to overwrite what was already recorded: the question is either not answered
    // yet, or answered wrongly with tries left AND at exactly the try number this submission was graded against.
    const updated = await this.db
      .update(trainingAttempts)
      .set({ answers: sql`${trainingAttempts.answers} || jsonb_build_object(${questionId}::text, ${entry}::jsonb)` })
      .where(and(
        eq(trainingAttempts.id, attempt.id),
        isNull(trainingAttempts.completedAt),
        sql`(not (${trainingAttempts.answers} ? ${questionId}::text) or ((${trainingAttempts.answers} -> ${questionId}::text) ->> 'final') = 'false')`,
        sql`coalesce(((${trainingAttempts.answers} -> ${questionId}::text) ->> 'tries')::int, 0) = ${triesBefore}`,
      ))
      .returning({ id: trainingAttempts.id });
    if (updated.length === 0) {
      const fresh = await this.latestAttempt(assignment.id);
      const now = (fresh?.answers as Answers | undefined)?.[questionId];
      if (!now) throw new ConflictException('Aucune tentative en cours.');
      return isFinalAnswer(now) ? correctionFor(question, now.correct, now.optionIds, now.tries) : retryNotice(question, now.optionIds, Math.max(attemptsAllowed(question) - (now.tries ?? 1), 0));
    }
    return graded.settled ? correctionFor(question, graded.entry.correct, graded.entry.optionIds, graded.entry.tries) : retryNotice(question, graded.entry.optionIds, graded.attemptsLeft);
  }

  /** A file of the course the person was assigned: only when THEIR pinned version references it (a link never opens another file of the
   * organisation), and only one of their own organisation's (or Humely's catalogue). */
  async fileFor(token: string, assetId: string) {
    const { assignment, doc } = await this.byToken(token);
    if (!assetIdsOf(doc).includes(assetId.toLowerCase())) throw new NotFoundException('Fichier introuvable.');
    return this.courseFiles.openForOrganization(assignment.organizationId, assetId.toLowerCase());
  }

  /** Remembers the content the person just opened in their open attempt. Best-effort by design: an unknown content or no open attempt is simply
   * ignored (it must never get in the learner's way), and nothing but the id and the time is kept. */
  async noteProgress(token: string, itemId: string): Promise<void> {
    const { assignment, doc } = await this.byToken(token);
    if (!doc.sections.some((s) => s.items.some((item) => item.id === itemId))) return;
    const attempt = await this.latestAttempt(assignment.id);
    if (!attempt || attempt.completedAt) return;
    await this.db.update(trainingAttempts).set({ lastItemId: itemId, lastSeenAt: new Date() }).where(and(eq(trainingAttempts.id, attempt.id), isNull(trainingAttempts.completedAt)));
  }

  /** Admin: where learners stop in this course — the unfinished attempts grouped by the last content they opened — plus the headline figures
   * (starts, completions, average score) and the hardest questions. Data only, no dashboard: the page decides how to show it. */
  async dropOffReport(organizationId: string, trainingId: string) {
    const training = await this.trainings.findVisibleFull(organizationId, trainingId);
    if (!training) throw new NotFoundException('Formation introuvable.');
    const attempts = await this.db
      .select({ lastItemId: trainingAttempts.lastItemId, completedAt: trainingAttempts.completedAt, score: trainingAttempts.score, startedAt: trainingAttempts.startedAt, versionId: trainingAttempts.versionId })
      .from(trainingAttempts)
      .where(and(eq(trainingAttempts.organizationId, organizationId), eq(trainingAttempts.trainingId, trainingId)));
    // Titles come from the version each attempt was played on (a content removed since still has its name in older versions). Each version is read
    // ONCE: joining it to every attempt used to ship the whole course content (up to 1.5 MB) per attempt — 6.9 s for 300 people (perf check).
    const titles = new Map<string, { title: string; type: string }>();
    for (const content of (await this.versionContents(attempts.map((a) => a.versionId))).values()) for (const item of content.sections.flatMap((s) => s.items)) {
      if (!titles.has(item.id)) titles.set(item.id, { title: (item as { title?: string; prompt?: string }).title || (item as { prompt?: string }).prompt || '', type: item.type });
    }
    return { trainingId, title: training.title, ...dropOff(attempts.map((a) => ({ lastItemId: a.lastItemId, completed: a.completedAt !== null, score: a.score, startedAt: a.startedAt, completedAt: a.completedAt })), titles) };
  }

  /** The content of each of these versions, read once per version whatever the number of rows that refer to it. */
  private async versionContents(versionIds: string[]): Promise<Map<string, CourseDocument>> {
    const ids = [...new Set(versionIds)];
    if (ids.length === 0) return new Map();
    const rows = await this.db.select({ id: trainingVersions.id, content: trainingVersions.content }).from(trainingVersions).where(inArray(trainingVersions.id, ids));
    return new Map(rows.map((r) => [r.id, r.content as CourseDocument]));
  }

  private async acknowledgedItemIds(assignmentId: string): Promise<string[]> {
    const rows = await this.db.select({ itemId: trainingAcknowledgements.itemId }).from(trainingAcknowledgements).where(eq(trainingAcknowledgements.assignmentId, assignmentId));
    return rows.map((r) => r.itemId);
  }

  /** Records that the person confirmed one ENGAGEMENT content of their pinned version. The learner sends only the item id: who, which
   * version, which wording and when all come from the server. Idempotent — a second confirmation keeps the first one's time. */
  async acknowledge(token: string, itemId: string) {
    const { assignment, doc } = await this.byToken(token);
    const item = engagementsOf(doc).find((e) => e.id === itemId);
    if (!item) throw new AppException('UNKNOWN_ENGAGEMENT', 'Engagement inconnu.');
    await this.db.insert(trainingAcknowledgements).values({
      organizationId: assignment.organizationId, assignmentId: assignment.id, trainingId: assignment.trainingId, employeeId: assignment.employeeId,
      versionId: assignment.versionId!, itemId: item.id, statementDigest: statementDigest(item),
    }).onConflictDoNothing({ target: [trainingAcknowledgements.assignmentId, trainingAcknowledgements.itemId] });
    const [row] = await this.db.select({ acknowledgedAt: trainingAcknowledgements.acknowledgedAt }).from(trainingAcknowledgements).where(and(eq(trainingAcknowledgements.assignmentId, assignment.id), eq(trainingAcknowledgements.itemId, item.id)));
    return { itemId: item.id, acknowledgedAt: row.acknowledgedAt };
  }

  /** Admin: who confirmed which commitment of this course, when, and on which version (most recent first). Limited to the organisation, and to the
   * groups of a member limited to some groups (a row names a person and their address). */
  async acknowledgementsReport(organizationId: string, trainingId: string, scopedIds: string[] | null = null) {
    const rows = await this.db
      .select({
        itemId: trainingAcknowledgements.itemId,
        acknowledgedAt: trainingAcknowledgements.acknowledgedAt,
        statementDigest: trainingAcknowledgements.statementDigest,
        versionNumber: trainingVersions.versionNumber,
        versionId: trainingAcknowledgements.versionId,
        employeeId: employees.id,
        firstName: employees.firstName,
        lastName: employees.lastName,
        email: employees.email,
      })
      .from(trainingAcknowledgements)
      .innerJoin(employees, eq(employees.id, trainingAcknowledgements.employeeId))
      .innerJoin(trainingVersions, eq(trainingVersions.id, trainingAcknowledgements.versionId))
      .where(and(
        eq(trainingAcknowledgements.organizationId, organizationId),
        eq(trainingAcknowledgements.trainingId, trainingId),
        scopedIds === null ? undefined : inArray(trainingAcknowledgements.employeeId, scopedIds.length > 0 ? scopedIds : ['00000000-0000-0000-0000-000000000000']),
      ))
      .orderBy(desc(trainingAcknowledgements.acknowledgedAt));
    // Same as the drop-off report: each version's content once, not once per row.
    const contents = await this.versionContents(rows.map((r) => r.versionId));
    return rows.map(({ versionId, ...row }) => {
      const content = contents.get(versionId);
      const item = content ? engagementsOf(content).find((e) => e.id === row.itemId) : undefined;
      // `unchanged`: the wording in the version is still the one confirmed (always true for a published version, which is never edited).
      return { ...row, itemTitle: item?.title ?? '', unchanged: item ? statementDigest(item) === row.statementDigest : false };
    });
  }

  async complete(token: string) {
    const { assignment, doc } = await this.byToken(token);
    const attempt = await this.latestAttempt(assignment.id);
    if (!attempt || attempt.completedAt) throw new ConflictException('Aucune tentative en cours.');
    // A course with a written commitment cannot be finished without confirming it: checked here, not only in the player.
    if (missingAcknowledgements(doc, await this.acknowledgedItemIds(assignment.id)).length > 0) throw new AppException('ACKNOWLEDGEMENT_MISSING', 'Confirmez d’abord avoir pris connaissance de l’engagement de cette formation.', 409);
    const questions = questionsOf(doc);
    const answers = attempt.answers as Answers;
    // Same for the required questions: the player keeps "Terminer" closed until they are answered, and so does the server.
    const unanswered = unansweredRequired(questions, answers);
    if (unanswered.length > 0) throw new AppException('QUESTIONS_UNANSWERED', `Répondez d’abord ${unanswered.length > 1 ? `aux ${unanswered.length} questions obligatoires restantes` : 'à la question obligatoire restante'}.`, 409);
    const correctCount = questions.filter((q) => answers[q.id]?.correct === true).length;
    // Points earned over points available — the same figure as correct/total while every question is worth one point (the default).
    const score = computePointScore(earnedPoints(questions, answers), totalPoints(questions));
    const now = new Date();

    const [closed] = await this.db
      .update(trainingAttempts)
      .set({ completedAt: now, correctCount, questionCount: questions.length, score })
      .where(and(eq(trainingAttempts.id, attempt.id), isNull(trainingAttempts.completedAt)))
      .returning({ id: trainingAttempts.id });
    if (!closed) throw new ConflictException('Aucune tentative en cours.');

    const all = await this.db.select({ score: trainingAttempts.score }).from(trainingAttempts).where(eq(trainingAttempts.assignmentId, assignment.id));
    const best = bestScore(all.map((a) => a.score));
    const orgSettings = await this.orgTrainingSettings(assignment.organizationId);
    // The course's own passing score, when its author set one, replaces the organisation's bar for this course only.
    const courseBar = effectiveSettings(doc).passingScore;
    const settings: TrainingSettings = courseBar !== null ? { ...orgSettings, minPassingScoreEnabled: true, minPassingScore: courseBar } : orgSettings;
    const passed = isPassingScore(best, settings);
    const next = completionTransition({ status: assignment.status, completedAt: assignment.completedAt }, passed, now);
    await this.db.update(trainingAssignments).set({ status: next.status, completedAt: next.completedAt, score: best }).where(eq(trainingAssignments.id, assignment.id));

    // Below the organization's bar: the attempt and its score are recorded, but the course isn't genuinely finished yet
    // — no risk recalculation, no XP, and start() will open a fresh attempt from here just like it does from COMPLETED.
    if (next.status !== 'COMPLETED') return { score, correctCount, questionCount: questions.length, attemptNumber: attempt.attemptNumber, bestScore: best, reward: null, status: 'RETAKE_REQUIRED' as const, requiredScore: settings.minPassingScore };

    this.riskQueue.requestRecalculation(assignment.organizationId, 'TRAINING_COMPLETED');
    // Immediate, calm feedback (Cyber League): the server re-derives what the person earned; a replay or a course already
    // rewarded yields null and the page shows nothing. Never blocks (awardXP does not throw).
    const reward = await this.gamification.awardXP({ organizationId: assignment.organizationId, employeeId: assignment.employeeId, eventType: 'TRAINING_COMPLETED', sourceId: assignment.id });
    return { score, correctCount, questionCount: questions.length, attemptNumber: attempt.attemptNumber, bestScore: best, reward, status: 'COMPLETED' as const, requiredScore: null };
  }
}
