import { BrandingService } from '../organizations/branding.service';
import { ConflictException, Injectable, NotFoundException } from '@nestjs/common';
import { and, asc, desc, eq, inArray, isNotNull, isNull, or, sql } from 'drizzle-orm';
import { AppException } from '../common/app-exception';
import { generateSecureToken, hashToken } from '../common/tokens';
import { DatabaseService } from '../db/database.service';
import { GamificationService } from '../gamification/gamification.service';
import { RiskQueueService } from '../risk/risk-queue.service';
import { employeeGroups, employees, groups, organizations, trainingAssignments, trainingAttempts, trainingModules, trainingVersions } from '../db/schema';
import type { CourseDocument } from './course-content';
import { aggregate, coursesReport, overviewReport, questionStats, staleAssignments, toCsv, usersReport, type AssignmentRow } from './course-report';
import { appBaseUrl, CourseInviteService, type InviteJob } from './course-invite.service';
import { bestScore, computeScore, correctionFor, isCorrect, questionsOf, toPlayerDocument, type PlayerDocument } from './course-scoring';
import { TrainingRepository } from './training.repository';
import type { AssignTrainingDto } from './course-learning.dto';
import { effectiveMinReadSeconds, isPassingScore, sanitizeCourseEmailSettings, sanitizeTrainingSettings, substituteCourseEmailTokens, type TrainingSettings } from './engine/settings';

type Answers = Record<string, { optionIds: string[]; correct: boolean }>;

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
  ) {}

  private get db() { return this.database.client; }

  // --- assignment (admin) -----------------------------------------------------------------------------------------------------

  /** Who would receive the course: people picked one by one, the members of the chosen groups and/or everyone active — merged and
   * de-duplicated (a person in two groups, or picked AND in a group, counts once), and always limited to active people of THIS
   * organization: an id from another tenant is silently dropped, never assigned. Groups are resolved NOW (a snapshot): someone who
   * joins the group later is not assigned automatically. */
  private async plan(organizationId: string, dto: AssignTrainingDto) {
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
    const active = and(eq(employees.organizationId, organizationId), isNull(employees.deletedAt), eq(employees.status, 'ACTIVE'));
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

  /** What "Assigner" would do, without doing it — shown live in the assignment dialog before anything is created. */
  async preview(organizationId: string, dto: AssignTrainingDto) {
    const { people, already, fresh } = await this.plan(organizationId, dto);
    const names = fresh.map((p) => `${p.firstName} ${p.lastName}`.trim()).sort((a, b) => a.localeCompare(b, 'fr'));
    return { total: people.length, alreadyAssigned: already.size, willCreate: fresh.length, sample: names.slice(0, 3) };
  }

  async assign(organizationId: string, dto: AssignTrainingDto) {
    const { training, people, fresh } = await this.plan(organizationId, dto);
    if (people.length === 0) throw new AppException('NO_RECIPIENT', 'Aucune personne active à assigner.');

    const tokens = new Map(fresh.map((p) => [p.id, generateSecureToken()]));
    // The unique (course, person) index makes a double click or a concurrent request harmless: a conflicting row is simply skipped.
    const inserted = fresh.length === 0 ? [] : await this.db
      .insert(trainingAssignments)
      .values(fresh.map((p) => ({ organizationId, trainingId: training.id, employeeId: p.id, versionId: training.publishedVersionId!, accessTokenHash: hashToken(tokens.get(p.id)!) })))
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
    };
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

  /** Chases the courses a program assigned that are still not finished. Each reminder carries a fresh personal link (the
   * earlier one stops working, as with regenerateLink) and is sent at most once per assignment: the claim below is conditional. */
  async remindUnfinishedForProgram(organizationId: string, programId: string, assignedBefore: Date, limit = 200) {
    const due = await this.db
      .select({ id: trainingAssignments.id, trainingId: trainingAssignments.trainingId, employeeId: trainingAssignments.employeeId, firstName: employees.firstName, email: employees.email })
      .from(trainingAssignments)
      .innerJoin(employees, eq(employees.id, trainingAssignments.employeeId))
      .where(and(
        eq(trainingAssignments.organizationId, organizationId),
        eq(trainingAssignments.programId, programId),
        isNull(trainingAssignments.reminderSentAt),
        inArray(trainingAssignments.status, ['ASSIGNED', 'IN_PROGRESS']),
        sql`${trainingAssignments.createdAt} <= ${assignedBefore}`,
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
        .set({ accessTokenHash: hashToken(token), reminderSentAt: new Date() })
        .where(and(eq(trainingAssignments.id, row.id), isNull(trainingAssignments.reminderSentAt)))
        .returning({ id: trainingAssignments.id });
      if (!claimed) continue;
      jobs.push(this.inviteJob(organizationId, context, row.id, row, token, true));
    }
    await this.invites.dispatch(jobs);
    return jobs.length;
  }

  /** The org-wide recurring reminder (trainingSettings.reminderEnabled/reminderFrequencyDays), deliberately disjoint from
   * remindUnfinishedForProgram above: only MANUALLY assigned courses (`programId IS NULL`) — an awareness-program
   * assignment keeps its own one-shot reminder, so nobody gets chased twice for the same course by two mechanisms.
   * Re-sends at most once per `frequencyDays`, gated by "last reminder more than that long ago" rather than a one-shot
   * flag: `ignoreCadence` (the manual "Envoyer un rappel unique maintenant" button) sends regardless of that gate, but
   * still only to people enrolled for at least 7 days, same as the automatic run. */
  async remindStaleManualAssignments(organizationId: string, frequencyDays: number, options: { limit?: number; ignoreCadence?: boolean } = {}) {
    const limit = options.limit ?? 200;
    const now = new Date();
    const enrolledBefore = new Date(now.getTime() - 7 * 24 * 60 * 60 * 1000);
    const cadenceCutoff = new Date(now.getTime() - frequencyDays * 24 * 60 * 60 * 1000);
    const due = await this.db
      .select({ id: trainingAssignments.id, trainingId: trainingAssignments.trainingId, employeeId: trainingAssignments.employeeId, firstName: employees.firstName, email: employees.email, reminderSentAt: trainingAssignments.reminderSentAt })
      .from(trainingAssignments)
      .innerJoin(employees, eq(employees.id, trainingAssignments.employeeId))
      .where(and(
        eq(trainingAssignments.organizationId, organizationId),
        isNull(trainingAssignments.programId),
        inArray(trainingAssignments.status, ['ASSIGNED', 'IN_PROGRESS', 'RETAKE_REQUIRED']),
        sql`${trainingAssignments.createdAt} <= ${enrolledBefore}`,
        options.ignoreCadence ? sql`true` : sql`(${trainingAssignments.reminderSentAt} is null or ${trainingAssignments.reminderSentAt} <= ${cadenceCutoff})`,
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
        .set({ accessTokenHash: hashToken(token), reminderSentAt: now })
        .where(and(eq(trainingAssignments.id, row.id), options.ignoreCadence ? sql`true` : sql`(${trainingAssignments.reminderSentAt} is null or ${trainingAssignments.reminderSentAt} <= ${cadenceCutoff})`))
        .returning({ id: trainingAssignments.id });
      if (!claimed) continue;
      jobs.push(this.inviteJob(organizationId, context, row.id, row, token, true));
    }
    await this.invites.dispatch(jobs);
    return jobs.length;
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
    await this.db.delete(trainingAssignments).where(and(eq(trainingAssignments.id, row.id), eq(trainingAssignments.status, 'ASSIGNED')));
    return { assignmentId: row.id, removed: true };
  }

  /** What the e-mail says about the course and who sends it: organization name, course facts, number of questions of the pinned
   * version, and the organization's course-email customization (sender identity, custom subject/body, theme toggle). */
  private async inviteContext(organizationId: string, training: { id: string; title: string; category: string; description: string | null; durationMinutes: number | null; difficulty: string | null; publishedVersionId: string | null }) {
    const [org] = await this.db.select({ name: organizations.name, courseEmailSettings: organizations.courseEmailSettings }).from(organizations).where(eq(organizations.id, organizationId));
    const [version] = training.publishedVersionId ? await this.db.select({ content: trainingVersions.content }).from(trainingVersions).where(eq(trainingVersions.id, training.publishedVersionId)) : [];
    return {
      orgName: org?.name ?? '',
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
    return { assignmentId, organizationId, to: person.email, data: { orgName: context.orgName, firstName: person.firstName, ...context.course, url: `${appBaseUrl()}/cours/${token}`, portalUrl: `${appBaseUrl()}/mon-espace`, reminder, ...this.customEmailFields(context, person.firstName, reminder) } };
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
    await this.db.update(trainingAssignments).set({ accessTokenHash: hashToken(token), launchTokenHash: null }).where(eq(trainingAssignments.id, assignmentId));
    const context = await this.inviteContext(organizationId, training);
    await this.invites.dispatch([this.inviteJob(organizationId, context, assignmentId, row, token)]);
    return { assignmentId, path: `/cours/${token}`, invite: 'PENDING' as const };
  }

  /** A fresh link for an existing assignment — the previous one stops working at once. */
  async regenerateLink(organizationId: string, assignmentId: string) {
    const token = generateSecureToken();
    const [updated] = await this.db
      .update(trainingAssignments)
      .set({ accessTokenHash: hashToken(token), launchTokenHash: null })
      .where(and(eq(trainingAssignments.id, assignmentId), eq(trainingAssignments.organizationId, organizationId), isNotNull(trainingAssignments.versionId)))
      .returning({ id: trainingAssignments.id });
    if (!updated) throw new NotFoundException('Assignation introuvable.');
    return { assignmentId: updated.id, path: `/cours/${token}` };
  }

  // --- reports (admin) --------------------------------------------------------------------------------------------------------

  private async assignmentRows(organizationId: string, filter?: { employeeId?: string; trainingId?: string; scopedIds?: string[] | null }): Promise<AssignmentRow[]> {
    const conditions = [eq(trainingAssignments.organizationId, organizationId), isNotNull(trainingAssignments.versionId), eq(employees.organizationId, organizationId), isNull(employees.deletedAt)];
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
   * deactivated people), so a relaunch action never targets someone who no longer has an account. */
  async staleAssignments(organizationId: string, thresholdDays: number, scopedIds: string[] | null = null) {
    return staleAssignments(await this.assignmentRows(organizationId, { scopedIds }), new Date(), thresholdDays);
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

  /** "Voir" on a course: each assigned person with their result. */
  async courseDetail(organizationId: string, trainingId: string) {
    const training = await this.trainings.findVisibleFull(organizationId, trainingId);
    if (!training) throw new NotFoundException('Formation introuvable.');
    const rows = await this.assignmentRows(organizationId, { trainingId });
    return { trainingId, title: training.title, summary: aggregate(trainingId, training.title, rows), people: await this.withAttempts(organizationId, rows) };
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
    const detail = kind === 'user' ? await this.userDetail(organizationId, id, scopedIds) : await this.courseDetail(organizationId, id);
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
        versionContent: trainingVersions.content,
      })
      .from(trainingAssignments)
      .innerJoin(employees, eq(employees.id, trainingAssignments.employeeId))
      .innerJoin(trainingModules, eq(trainingModules.id, trainingAssignments.trainingId))
      .innerJoin(trainingVersions, eq(trainingVersions.id, trainingAssignments.versionId))
      .where(and(or(eq(trainingAssignments.accessTokenHash, hashToken(token)), eq(trainingAssignments.launchTokenHash, hashToken(token))), isNotNull(trainingAssignments.versionId)));
    if (!row || row.deletedAt) throw new NotFoundException('Ce lien n’est pas valide.');
    return { assignment: row.assignment, title: row.title, description: row.description, category: row.category, thumbnailUrl: row.thumbnailUrl, durationMinutes: row.durationMinutes, difficulty: row.difficulty, doc: row.versionContent as CourseDocument };
  }

  private async latestAttempt(assignmentId: string) {
    const [attempt] = await this.db.select().from(trainingAttempts).where(eq(trainingAttempts.assignmentId, assignmentId)).orderBy(desc(trainingAttempts.attemptNumber)).limit(1);
    return attempt;
  }

  /** What was already answered in an attempt, WITH the correction (the person has already been shown it). */
  private answeredView(doc: CourseDocument, answers: Answers) {
    const byId = new Map(questionsOf(doc).map((q) => [q.id, q]));
    return Object.fromEntries(Object.entries(answers).filter(([id]) => byId.has(id)).map(([id, a]) => [id, { optionIds: a.optionIds, ...correctionFor(byId.get(id)!, a.correct) }]));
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
        title: trainingModules.title,
        organizationId: trainingAssignments.organizationId,
      })
      .from(trainingAssignments)
      .innerJoin(employees, eq(employees.id, trainingAssignments.employeeId))
      .innerJoin(trainingModules, eq(trainingModules.id, trainingAssignments.trainingId))
      .where(and(or(eq(trainingAssignments.accessTokenHash, hashToken(token)), eq(trainingAssignments.launchTokenHash, hashToken(token))), isNotNull(trainingAssignments.versionId)));
    if (!row || row.deletedAt) throw new NotFoundException('Ce lien n’est pas valide.');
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
      })
      .from(trainingAssignments)
      .innerJoin(employees, eq(employees.id, trainingAssignments.employeeId))
      .innerJoin(trainingModules, eq(trainingModules.id, trainingAssignments.trainingId))
      .where(and(eq(trainingAssignments.id, assignmentId), eq(trainingAssignments.organizationId, organizationId), isNotNull(trainingAssignments.versionId)));
    if (!row) throw new NotFoundException('Assignation introuvable.');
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
      requiredScore: settings.minPassingScoreEnabled ? settings.minPassingScore : null,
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
    if (stored) return correctionFor(question, stored.correct);

    const correct = isCorrect(question, optionIds);
    const entry = JSON.stringify({ optionIds: [...new Set(optionIds)], correct });
    // First answer wins: the guard makes a replayed or concurrent submit unable to overwrite what was already recorded.
    const updated = await this.db
      .update(trainingAttempts)
      .set({ answers: sql`${trainingAttempts.answers} || jsonb_build_object(${questionId}::text, ${entry}::jsonb)` })
      .where(and(eq(trainingAttempts.id, attempt.id), isNull(trainingAttempts.completedAt), sql`not (${trainingAttempts.answers} ? ${questionId}::text)`))
      .returning({ id: trainingAttempts.id });
    if (updated.length === 0) {
      const fresh = await this.latestAttempt(assignment.id);
      const now = (fresh?.answers as Answers | undefined)?.[questionId];
      if (!now) throw new ConflictException('Aucune tentative en cours.');
      return correctionFor(question, now.correct);
    }
    return correctionFor(question, correct);
  }

  async complete(token: string) {
    const { assignment, doc } = await this.byToken(token);
    const attempt = await this.latestAttempt(assignment.id);
    if (!attempt || attempt.completedAt) throw new ConflictException('Aucune tentative en cours.');
    const questions = questionsOf(doc);
    const answers = attempt.answers as Answers;
    const correctCount = questions.filter((q) => answers[q.id]?.correct === true).length;
    const score = computeScore(correctCount, questions.length);
    const now = new Date();

    const [closed] = await this.db
      .update(trainingAttempts)
      .set({ completedAt: now, correctCount, questionCount: questions.length, score })
      .where(and(eq(trainingAttempts.id, attempt.id), isNull(trainingAttempts.completedAt)))
      .returning({ id: trainingAttempts.id });
    if (!closed) throw new ConflictException('Aucune tentative en cours.');

    const all = await this.db.select({ score: trainingAttempts.score }).from(trainingAttempts).where(eq(trainingAttempts.assignmentId, assignment.id));
    const best = bestScore(all.map((a) => a.score));
    const settings = await this.orgTrainingSettings(assignment.organizationId);
    const passed = isPassingScore(best, settings);
    const status = passed ? 'COMPLETED' : 'RETAKE_REQUIRED';
    await this.db.update(trainingAssignments).set({ status, completedAt: assignment.completedAt ?? now, score: best }).where(eq(trainingAssignments.id, assignment.id));

    // Below the organization's bar: the attempt and its score are recorded, but the course isn't genuinely finished yet
    // — no risk recalculation, no XP, and start() will open a fresh attempt from here just like it does from COMPLETED.
    if (!passed) return { score, correctCount, questionCount: questions.length, attemptNumber: attempt.attemptNumber, bestScore: best, reward: null, status: 'RETAKE_REQUIRED' as const, requiredScore: settings.minPassingScore };

    this.riskQueue.requestRecalculation(assignment.organizationId, 'TRAINING_COMPLETED');
    // Immediate, calm feedback (Cyber League): the server re-derives what the person earned; a replay or a course already
    // rewarded yields null and the page shows nothing. Never blocks (awardXP does not throw).
    const reward = await this.gamification.awardXP({ organizationId: assignment.organizationId, employeeId: assignment.employeeId, eventType: 'TRAINING_COMPLETED', sourceId: assignment.id });
    return { score, correctCount, questionCount: questions.length, attemptNumber: attempt.attemptNumber, bestScore: best, reward, status: 'COMPLETED' as const, requiredScore: null };
  }
}
