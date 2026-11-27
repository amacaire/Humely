import { ConflictException, HttpStatus, Injectable, NotFoundException } from '@nestjs/common';
import { and, desc, eq, inArray, isNotNull, isNull, ne, sql } from 'drizzle-orm';
import { DatabaseService } from '../db/database.service';
import { isTimeZone } from '../common/geo';
import { awarenessProgramAudience, awarenessProgramExclusions, awarenessProgramRuns, awarenessPrograms, awarenessProgramTrainings, campaigns, employeeGroups, employees, groups, organizations, trainingAssignments, trainingModules, users } from '../db/schema';
import { TrainingService } from '../training/training.service';
import { ModulesService } from '../modules/modules.service';
import { EntitlementsService } from '../commercial/entitlements.service';
import { GroupsService } from '../groups/groups.service';
import { EmployeesService } from '../employees/employees.service';
import { CampaignAnalyticsService } from '../campaigns/campaign-analytics.service';
import { AppException } from '../common/app-exception';
import { computeNextRunAt, extractDayInTimezone, extractHourInTimezone, nextOccurrenceOfHour } from './scheduling';
import { CreateAwarenessProgramDto, UpdateAwarenessProgramDto } from './dto';
import { sanitizeEmailList } from '../common/email-list';

const NON_TERMINAL_CAMPAIGN_STATUSES = ['DRAFT', 'SCHEDULED', 'QUEUED', 'RUNNING', 'PAUSED'] as const;
const RUN_PAGE_SIZE = 25;

/** A reminder is meant to come before the due date: set after it, it would never chase anyone in time. */
function assertReminderBeforeDeadline(reminderAfterDays: number | null | undefined, deadlineDays: number | null | undefined) {
  if (reminderAfterDays && deadlineDays && reminderAfterDays >= deadlineDays) {
    throw new AppException('REMINDER_AFTER_DEADLINE', `Le rappel (${reminderAfterDays} jours) doit partir avant l’échéance (${deadlineDays} jours).`);
  }
}

@Injectable()
export class AwarenessProgramsService {
  constructor(
    private readonly database: DatabaseService,
    private readonly groupsService: GroupsService,
    private readonly employeesService: EmployeesService,
    private readonly analytics: CampaignAnalyticsService,
    private readonly trainingService: TrainingService,
    private readonly modules: ModulesService,
    private readonly entitlements: EntitlementsService,
  ) {}

  /** Two live programmes of one organisation never share a name (case and surrounding spaces ignored): the list, the notifications and the
   * history all name them, so a duplicate would be indistinguishable. Archived programmes do not count — their name is free again. The check
   * runs here, whoever calls (the form, the API), and the duplicate is refused with a message that names the conflict. */
  async assertNameAvailable(organizationId: string, name: string, exceptProgramId?: string) {
    const normalized = name.trim().replace(/\s+/g, ' ').toLocaleLowerCase('fr');
    const rows = await this.database.client
      .select({ id: awarenessPrograms.id })
      .from(awarenessPrograms)
      .where(and(
        eq(awarenessPrograms.organizationId, organizationId),
        ne(awarenessPrograms.status, 'ARCHIVED'),
        sql`lower(regexp_replace(btrim(${awarenessPrograms.name}), '\\s+', ' ', 'g')) = ${normalized}`,
        exceptProgramId ? ne(awarenessPrograms.id, exceptProgramId) : sql`true`,
      ))
      .limit(1);
    if (rows.length > 0) {
      throw new AppException('PROGRAM_NAME_TAKEN', `Un programme porte déjà ce nom : « ${name.trim()} ». Choisissez un nom différent, ou archivez l’ancien.`, HttpStatus.CONFLICT);
    }
  }

  async create(organizationId: string, createdBy: string, input: CreateAwarenessProgramDto) {
    await this.assertNameAvailable(organizationId, input.name);
    if (input.mode === 'AUTOMATIC' && !input.acknowledgedAutomation) {
      throw new AppException('AUTOMATION_NOT_ACKNOWLEDGED', "Confirmez avoir compris que ce programme enverra des campagnes automatiquement avant d'activer ce mode.");
    }
    if (input.audienceType === 'GROUP') {
      if (!input.groupId) {
        throw new AppException('GROUP_REQUIRED', 'Sélectionnez un groupe pour cette audience.');
      }
      await this.groupsService.assertOwnership(organizationId, [input.groupId]);
    }

    const startAt = new Date(input.startAt);
    if (Number.isNaN(startAt.getTime())) {
      throw new AppException('INVALID_START_DATE', 'Date de première campagne invalide.');
    }
    // The organisation's time zone (Paramètres → Général) unless the program names its own — never a hard-coded Paris.
    const [org] = await this.database.client.select({ timezone: organizations.timezone }).from(organizations).where(eq(organizations.id, organizationId));
    const timezone = input.timezone ?? (isTimeZone(org?.timezone) ? org!.timezone : 'Europe/Paris');
    // The recurring hour always comes from the exact moment the user picked for the first
    // campaign — never a separately-stated default — so cycle 2 fires at the same local time as
    // cycle 1, not silently at 9am because a distinct "run hour" field was left untouched.
    const runHour = input.runHour ?? extractHourInTimezone(startAt, timezone);

    const kind = input.kind ?? 'SIMULATION';
    if (kind === 'TRAINING') assertReminderBeforeDeadline(input.reminderAfterDays, input.deadlineDays);
    await this.modules.assertEnabled(organizationId, kind === 'TRAINING' ? 'TRAINING' : 'SIMULATOR');
    await this.entitlements.assertFeature(organizationId, 'programs.automation');
    const poolMode = input.poolMode ?? 'MANUAL';
    const trainingIds = poolMode === 'AUTO' ? [] : [...new Set(input.trainingIds ?? [])];
    if (kind === 'TRAINING' && poolMode === 'MANUAL') {
      if (trainingIds.length === 0) {
        throw new AppException('TRAINING_POOL_REQUIRED', 'Ajoutez au moins une formation à ce programme.');
      }
      for (const trainingId of trainingIds) await this.trainingService.assertSelectable(organizationId, trainingId);
    }

    const selectedGroupIds = [...new Set(input.groupIds ?? [])];
    const selectedEmployeeIds = [...new Set(input.employeeIds ?? [])];
    if (input.audienceType === 'SELECTION') {
      if (selectedGroupIds.length + selectedEmployeeIds.length === 0) {
        throw new AppException('AUDIENCE_REQUIRED', 'Sélectionnez au moins un groupe ou une personne.');
      }
      if (selectedGroupIds.length > 0) await this.groupsService.assertOwnership(organizationId, selectedGroupIds);
      if (selectedEmployeeIds.length > 0) {
        const found = await this.employeesService.listActiveByIds(organizationId, selectedEmployeeIds);
        if (found.length !== selectedEmployeeIds.length) throw new AppException('EMPLOYEE_NOT_FOUND', 'Une personne sélectionnée est introuvable ou inactive.', HttpStatus.BAD_REQUEST);
      }
    }
    const excludedGroupIds = [...new Set(input.excludedGroupIds ?? [])];
    if (excludedGroupIds.length > 0) await this.groupsService.assertOwnership(organizationId, excludedGroupIds);

    const created = await this.database.client.transaction(async (tx) => {
      const [row] = await tx
        .insert(awarenessPrograms)
        .values({
          organizationId,
          name: input.name,
          description: input.description ?? '',
          kind,
          objective: input.objective ?? 'RAISE_AWARENESS',
          frequency: input.frequency,
          timezone,
          runHour,
          startAt,
          audienceType: input.audienceType,
          groupId: input.audienceType === 'GROUP' ? input.groupId : null,
          trainingStrategy: input.trainingStrategy ?? (kind === 'TRAINING' ? 'NONE' : 'AFTER_INTERACTION'),
          selectionStrategy: poolMode === 'AUTO' ? 'RANDOM' : (input.selectionStrategy ?? 'FIXED'),
          poolMode: kind === 'TRAINING' ? poolMode : 'MANUAL',
          reminderAfterDays: kind === 'TRAINING' ? (input.reminderAfterDays ?? null) : null,
          deadlineDays: kind === 'TRAINING' ? (input.deadlineDays ?? null) : null,
          welcomeNewHires: kind === 'TRAINING' ? (input.welcomeNewHires ?? false) : false,
          riskFocus: kind === 'TRAINING' ? (input.riskFocus ?? false) : false,
          cooldownDays: input.cooldownDays ?? 60,
          weeklyCap: input.weeklyCap ?? 1,
          mode: input.mode ?? 'MANUAL_APPROVAL',
          // Sanitized the same way as a one-off campaign's reportRecipients (common/email-list.ts) and as the
          // organization-wide ReportSettings.recipients: validated, deduplicated, capped.
          sendReportEmail: input.sendReportEmail ?? false,
          reportRecipients: input.sendReportEmail ? sanitizeEmailList(input.reportRecipients) : [],
          createdBy,
        })
        .returning();
      if (trainingIds.length > 0) {
        await tx.insert(awarenessProgramTrainings).values(trainingIds.map((trainingId, position) => ({ programId: row.id, trainingId, position })));
      }
      if (excludedGroupIds.length > 0) {
        await tx.insert(awarenessProgramExclusions).values(excludedGroupIds.map((groupId) => ({ programId: row.id, groupId })));
      }
      if (input.audienceType === 'SELECTION') {
        const members = [
          ...selectedGroupIds.map((groupId) => ({ programId: row.id, groupId, employeeId: null })),
          ...selectedEmployeeIds.map((employeeId) => ({ programId: row.id, groupId: null, employeeId })),
        ];
        await tx.insert(awarenessProgramAudience).values(members);
      }
      return row;
    });

    // Same enriched shape as get()/list() (audienceCount, groupName, hasCampaignInFlight) —
    // never a bare DB row — so the frontend can render the just-created program without a second
    // round trip and without special-casing "the response right after POST looks different."
    return this.get(organizationId, created.id);
  }

  async list(organizationId: string) {
    const programs = await this.database.client
      .select()
      .from(awarenessPrograms)
      .where(eq(awarenessPrograms.organizationId, organizationId))
      .orderBy(desc(awarenessPrograms.createdAt));

    if (programs.length === 0) return [];

    const programIds = programs.map((p) => p.id);
    const groupNames = await this.resolveGroupNames(organizationId, programs);
    const audienceCounts = await this.resolveAudienceCounts(organizationId, programs);
    const latestRuns = await this.latestCompletedRunByProgram(programIds);
    const activeCampaignCounts = await this.activeCampaignCountByProgram(organizationId, programIds);
    const pendingProposals = await this.pendingProposalByProgram(programIds);

    return programs.map((program) => ({
      ...program,
      groupName: program.groupId ? groupNames.get(program.groupId) ?? null : null,
      audienceCount: audienceCounts.get(program.id) ?? 0,
      hasCampaignInFlight: (activeCampaignCounts.get(program.id) ?? 0) > 0,
      lastRun: latestRuns.get(program.id) ?? null,
      pendingProposal: pendingProposals.get(program.id) ?? null,
      nextRunIsRetestFollowUp: this.isRetestFollowUp(latestRuns.get(program.id)),
    }));
  }

  async get(organizationId: string, id: string) {
    const program = await this.findOrThrow(organizationId, id);
    const groupRow = program.groupId
      ? (await this.database.client.select({ name: groups.name }).from(groups).where(eq(groups.id, program.groupId)))[0]
      : undefined;
    const audienceCounts = await this.resolveAudienceCounts(organizationId, [program]);
    const activeCampaignCounts = await this.activeCampaignCountByProgram(organizationId, [program.id]);
    const [latestRun] = [...(await this.latestCompletedRunByProgram([program.id])).values()];
    const pendingProposal = (await this.pendingProposalByProgram([program.id])).get(program.id) ?? null;
    // Only the single program's own edit form needs these (never list()'s table of many programs) — the course
    // pool and SELECTION membership so the "modifier" dialog can pre-fill exactly what create() last wrote.
    const trainingIds = program.kind === 'TRAINING'
      ? (await this.database.client.select({ trainingId: awarenessProgramTrainings.trainingId }).from(awarenessProgramTrainings).where(eq(awarenessProgramTrainings.programId, id)).orderBy(awarenessProgramTrainings.position)).map((r) => r.trainingId)
      : [];
    const audienceSelection = program.audienceType === 'SELECTION'
      ? await this.database.client.select({ groupId: awarenessProgramAudience.groupId, employeeId: awarenessProgramAudience.employeeId }).from(awarenessProgramAudience).where(eq(awarenessProgramAudience.programId, id))
      : [];
    return {
      ...program,
      groupName: groupRow?.name ?? null,
      audienceCount: audienceCounts.get(program.id) ?? 0,
      hasCampaignInFlight: (activeCampaignCounts.get(program.id) ?? 0) > 0,
      pendingProposal,
      nextRunIsRetestFollowUp: this.isRetestFollowUp(latestRun),
      trainingIds,
      groupIds: audienceSelection.map((r) => r.groupId).filter((v): v is string => v !== null),
      employeeIds: audienceSelection.map((r) => r.employeeId).filter((v): v is string => v !== null),
    };
  }

  async update(organizationId: string, id: string, input: UpdateAwarenessProgramDto) {
    const program = await this.findOrThrow(organizationId, id);
    if (input.name !== undefined) await this.assertNameAvailable(organizationId, input.name, id);

    // Anything that changes WHO is targeted, WHEN, or WHAT is sent is locked while the program is actively
    // sending — exactly the same rule create()'s sibling endpoints already enforce elsewhere (pause() before
    // resume()), just widened here to cover every field this method now accepts, not only the original four.
    const schedulingFieldsTouched = [
      input.frequency, input.timezone, input.runHour, input.audienceType, input.groupId, input.groupIds, input.employeeIds, input.excludedGroupIds,
      input.poolMode, input.trainingIds, input.selectionStrategy, input.cooldownDays, input.weeklyCap, input.deadlineDays, input.reminderAfterDays, input.riskFocus,
    ].some((v) => v !== undefined);
    if (schedulingFieldsTouched && program.status === 'ACTIVE') {
      throw new ConflictException('Mettez le programme en pause avant de modifier son audience ou sa cadence.');
    }

    if (program.kind === 'TRAINING') {
      assertReminderBeforeDeadline(input.reminderAfterDays !== undefined ? input.reminderAfterDays : program.reminderAfterDays, input.deadlineDays !== undefined ? input.deadlineDays : program.deadlineDays);
    }
    const nextAudienceType = input.audienceType ?? program.audienceType;
    if (nextAudienceType === 'GROUP') {
      const groupId = input.groupId ?? program.groupId;
      if (!groupId) throw new AppException('GROUP_REQUIRED', 'Sélectionnez un groupe pour cette audience.');
      await this.groupsService.assertOwnership(organizationId, [groupId]);
    }
    const selectionTouched = input.groupIds !== undefined || input.employeeIds !== undefined;
    const selectedGroupIds = [...new Set(input.groupIds ?? [])];
    const selectedEmployeeIds = [...new Set(input.employeeIds ?? [])];
    if (nextAudienceType === 'SELECTION' && (input.audienceType !== undefined || selectionTouched)) {
      if (selectedGroupIds.length + selectedEmployeeIds.length === 0) {
        throw new AppException('AUDIENCE_REQUIRED', 'Sélectionnez au moins un groupe ou une personne.');
      }
      if (selectedGroupIds.length > 0) await this.groupsService.assertOwnership(organizationId, selectedGroupIds);
      if (selectedEmployeeIds.length > 0) {
        const found = await this.employeesService.listActiveByIds(organizationId, selectedEmployeeIds);
        if (found.length !== selectedEmployeeIds.length) throw new AppException('EMPLOYEE_NOT_FOUND', 'Une personne sélectionnée est introuvable ou inactive.', HttpStatus.BAD_REQUEST);
      }
    }
    const excludedGroupIds = input.excludedGroupIds !== undefined ? [...new Set(input.excludedGroupIds)] : undefined;
    if (excludedGroupIds && excludedGroupIds.length > 0) await this.groupsService.assertOwnership(organizationId, excludedGroupIds);

    const nextPoolMode = input.poolMode ?? program.poolMode;
    const trainingIdsTouched = input.trainingIds !== undefined || input.poolMode !== undefined;
    const trainingIds = nextPoolMode === 'AUTO' ? [] : [...new Set(input.trainingIds ?? [])];
    if (trainingIdsTouched && program.kind === 'TRAINING' && nextPoolMode === 'MANUAL') {
      if (trainingIds.length === 0) throw new AppException('TRAINING_POOL_REQUIRED', 'Ajoutez au moins une formation à ce programme.');
      for (const trainingId of trainingIds) await this.trainingService.assertSelectable(organizationId, trainingId);
    }

    const updates: Partial<typeof awarenessPrograms.$inferInsert> = { updatedAt: new Date() };
    if (input.name !== undefined) updates.name = input.name;
    if (input.description !== undefined) updates.description = input.description;
    if (input.objective !== undefined) updates.objective = input.objective;
    if (input.frequency !== undefined) updates.frequency = input.frequency;
    if (input.timezone !== undefined) updates.timezone = input.timezone;
    if (input.runHour !== undefined) updates.runHour = input.runHour;
    if (input.trainingStrategy !== undefined) updates.trainingStrategy = input.trainingStrategy;
    if (input.audienceType !== undefined) {
      updates.audienceType = input.audienceType;
      updates.groupId = input.audienceType === 'GROUP' ? (input.groupId ?? program.groupId) : null;
    } else if (input.groupId !== undefined) {
      updates.groupId = input.groupId;
    }
    if (input.poolMode !== undefined) updates.poolMode = input.poolMode;
    if (input.poolMode !== undefined || input.selectionStrategy !== undefined) {
      updates.selectionStrategy = nextPoolMode === 'AUTO' ? 'RANDOM' : (input.selectionStrategy ?? program.selectionStrategy);
    }
    if (input.cooldownDays !== undefined) updates.cooldownDays = input.cooldownDays;
    if (input.weeklyCap !== undefined) updates.weeklyCap = input.weeklyCap;
    if (input.deadlineDays !== undefined) updates.deadlineDays = input.deadlineDays;
    if (input.reminderAfterDays !== undefined) updates.reminderAfterDays = input.reminderAfterDays;
    if (program.kind === 'TRAINING' && input.welcomeNewHires !== undefined) updates.welcomeNewHires = input.welcomeNewHires;
    if (program.kind === 'TRAINING' && input.riskFocus !== undefined) updates.riskFocus = input.riskFocus;
    if (input.sendReportEmail !== undefined) updates.sendReportEmail = input.sendReportEmail;
    if (input.reportRecipients !== undefined || input.sendReportEmail !== undefined) {
      const sendReportEmail = input.sendReportEmail ?? program.sendReportEmail;
      updates.reportRecipients = sendReportEmail ? sanitizeEmailList(input.reportRecipients ?? program.reportRecipients ?? []) : [];
    }

    await this.database.client.transaction(async (tx) => {
      await tx.update(awarenessPrograms).set(updates).where(eq(awarenessPrograms.id, id));

      // Each of these three tables is a full replacement of "the list", same as create() — never a diff — so
      // the UI can always send exactly what it currently shows without first reconciling against the DB.
      if (trainingIdsTouched) {
        await tx.delete(awarenessProgramTrainings).where(eq(awarenessProgramTrainings.programId, id));
        if (trainingIds.length > 0) await tx.insert(awarenessProgramTrainings).values(trainingIds.map((trainingId, position) => ({ programId: id, trainingId, position })));
      }
      if (excludedGroupIds !== undefined) {
        await tx.delete(awarenessProgramExclusions).where(eq(awarenessProgramExclusions.programId, id));
        if (excludedGroupIds.length > 0) await tx.insert(awarenessProgramExclusions).values(excludedGroupIds.map((groupId) => ({ programId: id, groupId })));
      }
      if (selectionTouched && nextAudienceType === 'SELECTION') {
        await tx.delete(awarenessProgramAudience).where(eq(awarenessProgramAudience.programId, id));
        const members = [
          ...selectedGroupIds.map((groupId) => ({ programId: id, groupId, employeeId: null })),
          ...selectedEmployeeIds.map((employeeId) => ({ programId: id, groupId: null, employeeId })),
        ];
        if (members.length > 0) await tx.insert(awarenessProgramAudience).values(members);
      } else if (input.audienceType !== undefined && input.audienceType !== 'SELECTION' && program.audienceType === 'SELECTION') {
        // Switching away from SELECTION: the old membership rows would otherwise linger, unreachable but
        // still in the table, ready to resurface confusingly if the person ever switches back.
        await tx.delete(awarenessProgramAudience).where(eq(awarenessProgramAudience.programId, id));
      }
    });

    return this.get(organizationId, id);
  }

  async activate(organizationId: string, id: string) {
    const program = await this.findOrThrow(organizationId, id);
    if (!['DRAFT', 'PAUSED'].includes(program.status)) {
      throw new ConflictException(`Impossible d'activer un programme au statut ${program.status}.`);
    }
    // An automation that would reach nobody is incomplete, not "active": refused here, whoever asks (the detail page's button, or
    // the creation dialog's "create and activate"), so no entry point can switch on a program with an empty audience.
    if ((await this.countAudience(organizationId, program)) === 0) {
      throw new AppException('AUDIENCE_EMPTY', 'Cette automatisation ne touche personne pour l’instant : ajoutez des personnes à son audience avant de l’activer.', HttpStatus.CONFLICT);
    }
    const now = new Date();
    // A DRAFT program's chosen start date might already be in the future (normal case — keep it
    // exactly) or, if it sat unactivated past that date, in the past — in which case the first
    // real run is the next regular slot from now, not an instant catch-up run for a missed date.
    // A start date already past (the program sat as a draft): the first run is the next occurrence of its usual hour — tomorrow morning at the
    // latest — rather than a whole cadence later (up to three months for a quarterly program), and not an instant catch-up either.
    const nextRunAt = program.status === 'DRAFT' && program.startAt > now ? program.startAt : program.status === 'DRAFT' ? nextOccurrenceOfHour(now, program.timezone, program.runHour) : computeNextRunAt(now, program.frequency, program.timezone, program.runHour, this.anchorDayOf(program));

    await this.database.client
      .update(awarenessPrograms)
      .set({ status: 'ACTIVE', nextRunAt, pausedAt: null, updatedAt: now })
      .where(eq(awarenessPrograms.id, id));
    return this.get(organizationId, id);
  }

  async pause(organizationId: string, id: string) {
    const program = await this.findOrThrow(organizationId, id);
    if (program.status !== 'ACTIVE') {
      throw new ConflictException('Seul un programme actif peut être mis en pause.');
    }
    await this.database.client
      .update(awarenessPrograms)
      .set({ status: 'PAUSED', nextRunAt: null, pausedAt: new Date(), updatedAt: new Date() })
      .where(eq(awarenessPrograms.id, id));
    return this.get(organizationId, id);
  }

  async resume(organizationId: string, id: string) {
    const program = await this.findOrThrow(organizationId, id);
    if (program.status !== 'PAUSED') {
      throw new ConflictException('Seul un programme en pause peut être repris.');
    }
    const now = new Date();
    const nextRunAt = computeNextRunAt(now, program.frequency, program.timezone, program.runHour, this.anchorDayOf(program));
    await this.database.client
      .update(awarenessPrograms)
      .set({ status: 'ACTIVE', nextRunAt, pausedAt: null, updatedAt: now })
      .where(eq(awarenessPrograms.id, id));
    return this.get(organizationId, id);
  }

  /** Every ACTIVE program stops in one call, for someone reacting to an incident who should never
   * have to find and pause each program individually. Deliberately narrow — it only touches ACTIVE
   * rows (a DRAFT/PAUSED/ARCHIVED program is already not sending anything) and reuses the exact
   * same pause() semantics (nextRunAt cleared, pausedAt stamped) so a bulk-paused program resumes
   * exactly like a manually-paused one. On its own this is a snapshot, not a lock: a program created
   * or resumed a minute later would run right away — see `pauseAutomation` for the durable switch
   * this is normally called together with (see the controller route). */
  async pauseAll(organizationId: string) {
    const now = new Date();
    // A single UPDATE ... RETURNING, not select-then-update: the WHERE clause is re-checked at the
    // moment of the write itself, so the returned rows are exactly what was paused — no window
    // where a concurrent activate() or a program's own scheduler tick could race with a stale read.
    const paused = await this.database.client
      .update(awarenessPrograms)
      .set({ status: 'PAUSED', nextRunAt: null, pausedAt: now, updatedAt: now })
      .where(and(eq(awarenessPrograms.organizationId, organizationId), eq(awarenessPrograms.status, 'ACTIVE')))
      .returning({ id: awarenessPrograms.id });
    return { pausedCount: paused.length, programIds: paused.map((p) => p.id) };
  }

  /** The organisation-wide kill switch (§53 of the automation brief): unlike `pauseAll`, this is a
   * durable lock, not a one-time sweep. While set, ProgramSchedulerService creates no new run for
   * this organisation at all — neither an automatic send nor a proposal awaiting approval — even for
   * a program created or individually resumed after the switch was flipped. It never blocks an
   * explicit action a person takes right now (e.g. "Lancer maintenant"): the switch stops unattended
   * automation, not someone already looking at the incident. */
  async pauseAutomation(organizationId: string, actorUserId: string) {
    await this.database.client.update(organizations).set({ automationPausedAt: new Date(), automationPausedBy: actorUserId }).where(eq(organizations.id, organizationId));
  }

  async resumeAutomation(organizationId: string) {
    await this.database.client.update(organizations).set({ automationPausedAt: null, automationPausedBy: null }).where(eq(organizations.id, organizationId));
  }

  async automationStatus(organizationId: string) {
    const [row] = await this.database.client
      .select({ pausedAt: organizations.automationPausedAt, pausedByName: users.name, pausedByEmail: users.email })
      .from(organizations)
      .leftJoin(users, eq(users.id, organizations.automationPausedBy))
      .where(eq(organizations.id, organizationId));
    return { paused: Boolean(row?.pausedAt), pausedAt: row?.pausedAt ?? null, pausedBy: row?.pausedAt && row.pausedByName ? { name: row.pausedByName, email: row.pausedByEmail } : null };
  }

  async archive(organizationId: string, id: string) {
    await this.findOrThrow(organizationId, id);
    await this.database.client
      .update(awarenessPrograms)
      .set({ status: 'ARCHIVED', nextRunAt: null, completedAt: new Date(), updatedAt: new Date() })
      .where(eq(awarenessPrograms.id, id));
    // A proposal still waiting would otherwise stay approvable on a program that no longer exists for its owner.
    await this.database.client
      .update(awarenessProgramRuns)
      .set({ status: 'CANCELLED', completedAt: new Date(), updatedAt: new Date(), decisionContext: sql`${awarenessProgramRuns.decisionContext} || '{"reasonCode":"PROGRAM_ARCHIVED","reason":"Le programme a été archivé : la proposition a été retirée."}'::jsonb` })
      .where(and(eq(awarenessProgramRuns.programId, id), eq(awarenessProgramRuns.status, 'PLANNED')));
    return { id, archived: true };
  }

  /** Brings an archived program back — paused, never active: coming back is a conscious decision, like resuming after the kill switch. */
  async restore(organizationId: string, id: string) {
    const program = await this.findOrThrow(organizationId, id);
    if (program.status !== 'ARCHIVED') throw new ConflictException('Seul un programme archivé peut être restauré.');
    await this.database.client
      .update(awarenessPrograms)
      .set({ status: 'PAUSED', nextRunAt: null, pausedAt: new Date(), completedAt: null, updatedAt: new Date() })
      .where(eq(awarenessPrograms.id, id));
    return this.get(organizationId, id);
  }

  async setMode(organizationId: string, id: string, mode: 'MANUAL_APPROVAL' | 'AUTOMATIC') {
    await this.findOrThrow(organizationId, id);
    await this.database.client.update(awarenessPrograms).set({ mode, updatedAt: new Date() }).where(eq(awarenessPrograms.id, id));
    return this.get(organizationId, id);
  }

  async getRuns(organizationId: string, id: string, page = 1, limit = RUN_PAGE_SIZE) {
    const program = await this.findOrThrow(organizationId, id);
    const boundedLimit = Math.min(100, Math.max(1, limit));
    const boundedPage = Math.max(1, page);
    const runs = await this.database.client
      .select()
      .from(awarenessProgramRuns)
      .where(eq(awarenessProgramRuns.programId, id))
      .orderBy(desc(awarenessProgramRuns.scheduledAt))
      .limit(boundedLimit)
      .offset((boundedPage - 1) * boundedLimit);

    // A TRAINING run having created N assignments (targetCount) only says a course was chosen for N people — it says
    // nothing about whether the invitation e-mail itself actually went out (CourseInviteService delivers it
    // asynchronously, after the run has already finished). `cycleKey` is exactly how processTrainingRun stamped
    // each assignment it created for this run (its own `scheduledAt`, as an ISO string), so it's the join key back.
    const inviteSummaryByCycle = program.kind === 'TRAINING' ? await this.inviteSummaryByCycleKey(organizationId, id, runs.map((r) => r.scheduledAt.toISOString())) : new Map();
    const items = runs.map((run) => ({ ...run, inviteSummary: inviteSummaryByCycle.get(run.scheduledAt.toISOString()) ?? null }));

    // How many cycles the programme has had, whatever the page asked for: the history can say "12 cycles" and the figures never count only the page loaded.
    // `completed` = cycles that went through; `assigning` = those among them that really handed a course to someone.
    const [counts] = await this.database.client
      .select({
        total: sql<number>`count(*)::int`,
        completed: sql<number>`(count(*) filter (where ${awarenessProgramRuns.status} = 'COMPLETED'))::int`,
        assigning: sql<number>`(count(*) filter (where ${awarenessProgramRuns.status} = 'COMPLETED' and ${awarenessProgramRuns.targetCount} > 0))::int`,
      })
      .from(awarenessProgramRuns)
      .where(eq(awarenessProgramRuns.programId, id));

    return { items, page: boundedPage, pageSize: boundedLimit, summary: { total: counts?.total ?? 0, completed: counts?.completed ?? 0, assigning: counts?.assigning ?? 0 } };
  }

  /** `{ sent, failed, pending }` per cycle — `pending` covers both NOT_SENT (not dispatched yet, rare: the batch is
   * fire-and-forget right after the run) and PENDING (dispatched, no provider response yet). */
  private async inviteSummaryByCycleKey(organizationId: string, programId: string, cycleKeys: string[]) {
    const map = new Map<string, { sent: number; failed: number; pending: number }>();
    if (cycleKeys.length === 0) return map;
    const rows = await this.database.client
      .select({ cycleKey: trainingAssignments.cycleKey, inviteStatus: trainingAssignments.inviteStatus })
      .from(trainingAssignments)
      .where(and(eq(trainingAssignments.organizationId, organizationId), eq(trainingAssignments.programId, programId), inArray(trainingAssignments.cycleKey, cycleKeys)));
    for (const row of rows) {
      if (!row.cycleKey) continue;
      const entry = map.get(row.cycleKey) ?? { sent: 0, failed: 0, pending: 0 };
      if (row.inviteStatus === 'SENT') entry.sent += 1;
      else if (row.inviteStatus === 'FAILED') entry.failed += 1;
      else entry.pending += 1;
      map.set(row.cycleKey, entry);
    }
    return map;
  }

  async getRun(organizationId: string, id: string, runId: string) {
    await this.findOrThrow(organizationId, id);
    const [run] = await this.database.client
      .select()
      .from(awarenessProgramRuns)
      .where(and(eq(awarenessProgramRuns.id, runId), eq(awarenessProgramRuns.programId, id)));
    if (!run) throw new NotFoundException('Exécution introuvable.');
    return run;
  }

  /** Who exactly this TRAINING cycle reached, and what happened to each of them — the per-run aggregate counts
   * (inviteSummary, targetCount) already shown in Historique answer "how many", never "which person got which
   * course, and did their invite or their course itself actually go through". Same `cycleKey` join as
   * `inviteSummaryByCycleKey`, just without collapsing the rows. */
  async getRunRecipients(organizationId: string, id: string, runId: string) {
    const program = await this.findOrThrow(organizationId, id);
    if (program.kind !== 'TRAINING') return { items: [] };
    const [run] = await this.database.client
      .select({ scheduledAt: awarenessProgramRuns.scheduledAt })
      .from(awarenessProgramRuns)
      .where(and(eq(awarenessProgramRuns.id, runId), eq(awarenessProgramRuns.programId, id)));
    if (!run) throw new NotFoundException('Exécution introuvable.');

    const rows = await this.database.client
      .select({
        employeeId: employees.id,
        firstName: employees.firstName,
        lastName: employees.lastName,
        email: employees.email,
        trainingId: trainingAssignments.trainingId,
        trainingTitle: trainingModules.title,
        status: trainingAssignments.status,
        score: trainingAssignments.score,
        inviteStatus: trainingAssignments.inviteStatus,
        inviteError: trainingAssignments.inviteError,
        completedAt: trainingAssignments.completedAt,
        dueAt: trainingAssignments.dueAt,
      })
      .from(trainingAssignments)
      .innerJoin(employees, eq(employees.id, trainingAssignments.employeeId))
      .innerJoin(trainingModules, eq(trainingModules.id, trainingAssignments.trainingId))
      .where(and(
        eq(trainingAssignments.organizationId, organizationId),
        eq(trainingAssignments.programId, id),
        eq(trainingAssignments.cycleKey, run.scheduledAt.toISOString()),
      ))
      .orderBy(employees.lastName, employees.firstName);

    return { items: rows.map((r) => ({ ...r, employeeName: `${r.firstName} ${r.lastName}`.trim() })) };
  }

  /** Reuses CampaignAnalyticsService.compareCampaigns verbatim — the program's "progression over
   * time" is nothing but the standard cross-campaign comparison already used on the Reports page,
   * scoped to this program's own generated campaigns. No second metrics formula. */
  async getAnalytics(organizationId: string, id: string) {
    await this.findOrThrow(organizationId, id);
    const runs = await this.database.client
      .select({ campaignId: awarenessProgramRuns.campaignId, scheduledAt: awarenessProgramRuns.scheduledAt })
      .from(awarenessProgramRuns)
      .where(and(eq(awarenessProgramRuns.programId, id), isNotNull(awarenessProgramRuns.campaignId)))
      .orderBy(awarenessProgramRuns.scheduledAt);

    const campaignIds = runs.map((run) => run.campaignId).filter((cid): cid is string => Boolean(cid));
    // Every run of the program, in run order — no cap (a weekly program passes 50 runs within a year).
    const campaignComparisons = await this.analytics.compareCampaigns(organizationId, campaignIds, null);
    return { campaigns: campaignComparisons };
  }

  /** getAnalytics' own counterpart for a TRAINING program: click/report rate never applies here (a training run has
   * no campaignId), so "progression" means completion rate and average score instead, read straight off
   * `training_assignments` and grouped by `cycleKey` — one point per row already shown in Historique. */
  async getTrainingStats(organizationId: string, id: string) {
    const program = await this.findOrThrow(organizationId, id);
    if (program.kind !== 'TRAINING') return { overall: null, cycles: [] };

    const rows = await this.database.client
      .select({ cycleKey: trainingAssignments.cycleKey, status: trainingAssignments.status, score: trainingAssignments.score })
      .from(trainingAssignments)
      // The people still in the company: someone who left keeps an open assignment that nobody can finish, which would pull the rate down.
      .innerJoin(employees, eq(employees.id, trainingAssignments.employeeId))
      .where(and(eq(trainingAssignments.organizationId, organizationId), eq(trainingAssignments.programId, id), eq(employees.status, 'ACTIVE'), isNull(employees.deletedAt)));

    type Bucket = { assigned: number; completed: number; scoreSum: number; scoreCount: number };
    const addRow = (bucket: Bucket, row: (typeof rows)[number]) => {
      bucket.assigned += 1;
      if (row.status === 'COMPLETED') bucket.completed += 1;
      if (row.score !== null) { bucket.scoreSum += row.score; bucket.scoreCount += 1; }
    };
    const overall: Bucket = { assigned: 0, completed: 0, scoreSum: 0, scoreCount: 0 };
    const byCycle = new Map<string, Bucket>();
    for (const row of rows) {
      addRow(overall, row);
      if (!row.cycleKey) continue;
      const bucket = byCycle.get(row.cycleKey) ?? { assigned: 0, completed: 0, scoreSum: 0, scoreCount: 0 };
      addRow(bucket, row);
      byCycle.set(row.cycleKey, bucket);
    }

    const summarize = (b: Bucket) => ({ assigned: b.assigned, completed: b.completed, completionRate: b.assigned > 0 ? b.completed / b.assigned : 0, avgScore: b.scoreCount > 0 ? Math.round(b.scoreSum / b.scoreCount) : null });
    const cycles = [...byCycle.entries()].sort(([a], [b]) => a.localeCompare(b)).map(([cycleKey, bucket]) => ({ cycleKey, ...summarize(bucket) }));

    return { overall: summarize(overall), cycles };
  }

  /** The day of the month the program was meant to run on (see computeNextRunAt's `anchorDay`). */
  private anchorDayOf(program: typeof awarenessPrograms.$inferSelect): number | undefined {
    try { return extractDayInTimezone(program.startAt, program.timezone); } catch { return undefined; }
  }

  async findOrThrow(organizationId: string, id: string) {
    const [program] = await this.database.client
      .select()
      .from(awarenessPrograms)
      .where(and(eq(awarenessPrograms.id, id), eq(awarenessPrograms.organizationId, organizationId)));
    if (!program) throw new NotFoundException('Programme introuvable.');
    return program;
  }

  /** COMPLETED runs only, newest first — the ordered history the decision engine reasons over. */
  async completedRunHistory(programId: string) {
    return this.database.client
      .select()
      .from(awarenessProgramRuns)
      .where(and(eq(awarenessProgramRuns.programId, programId), eq(awarenessProgramRuns.status, 'COMPLETED'), isNotNull(awarenessProgramRuns.campaignId)))
      .orderBy(awarenessProgramRuns.completedAt);
  }

  async hasCampaignInFlight(organizationId: string, programId: string) {
    const rows = await this.database.client
      .select({ id: campaigns.id })
      .from(campaigns)
      .where(and(eq(campaigns.organizationId, organizationId), eq(campaigns.programId, programId), inArray(campaigns.status, [...NON_TERMINAL_CAMPAIGN_STATUSES])));
    return rows.length > 0;
  }

  private async resolveGroupNames(organizationId: string, programs: Array<typeof awarenessPrograms.$inferSelect>) {
    const groupIds = [...new Set(programs.map((p) => p.groupId).filter((id): id is string => Boolean(id)))];
    if (groupIds.length === 0) return new Map<string, string>();
    const rows = await this.database.client.select({ id: groups.id, name: groups.name }).from(groups).where(and(eq(groups.organizationId, organizationId), inArray(groups.id, groupIds)));
    return new Map(rows.map((r) => [r.id, r.name]));
  }

  private async resolveAudienceCounts(organizationId: string, programs: Array<typeof awarenessPrograms.$inferSelect>) {
    const counts = new Map<string, number>();
    // Small numbers of programs per org at this stage — a per-program count query each is
    // simpler and clearer than a single grouped query across two different audience shapes.
    for (const program of programs) {
      // An archived program sends nothing and its list entry is hidden by default: its audience is not recomputed on every page view.
      counts.set(program.id, program.status === 'ARCHIVED' ? 0 : await this.countAudience(organizationId, program));
    }
    return counts;
  }

  private async countAudience(organizationId: string, program: typeof awarenessPrograms.$inferSelect) {
    const employees = await this.resolveAudience(organizationId, program);
    return employees.length;
  }

  /** The actual employees a run of this program would target right now — used both for the
   * list/detail "N employees" count and, at execution time, as the campaign's real recipients.
   * Always live: a program never freezes its audience, so someone who joined last week is
   * automatically included in next month's campaign without anyone touching the program. */
  async resolveAudience(organizationId: string, program: typeof awarenessPrograms.$inferSelect) {
    const base = await this.baseAudience(organizationId, program);
    const excluded = await this.excludedEmployeeIds(organizationId, program.id);
    return excluded.size === 0 ? base : base.filter((employee) => !excluded.has(employee.id));
  }

  private async baseAudience(organizationId: string, program: typeof awarenessPrograms.$inferSelect) {
    if (program.audienceType === 'GROUP') {
      return program.groupId ? this.employeesService.listActiveByGroups(organizationId, [program.groupId]) : [];
    }
    if (program.audienceType === 'SELECTION') {
      const members = await this.database.client.select().from(awarenessProgramAudience).where(eq(awarenessProgramAudience.programId, program.id));
      const groupIds = members.flatMap((m) => (m.groupId ? [m.groupId] : []));
      const employeeIds = members.flatMap((m) => (m.employeeId ? [m.employeeId] : []));
      const [byGroup, byId] = await Promise.all([
        groupIds.length > 0 ? this.employeesService.listActiveByGroups(organizationId, groupIds) : Promise.resolve([]),
        employeeIds.length > 0 ? this.employeesService.listActiveByIds(organizationId, employeeIds) : Promise.resolve([]),
      ]);
      const unique = new Map([...byGroup, ...byId].map((e) => [e.id, e]));
      return [...unique.values()];
    }
    return this.employeesService.listAllActive(organizationId);
  }

  /** Everyone in a group this program excludes — an exclusion always wins over the audience's own rule. */
  private async excludedEmployeeIds(organizationId: string, programId: string) {
    const rows = await this.database.client
      .select({ employeeId: employeeGroups.employeeId })
      .from(awarenessProgramExclusions)
      .innerJoin(groups, eq(groups.id, awarenessProgramExclusions.groupId))
      .innerJoin(employeeGroups, eq(employeeGroups.groupId, awarenessProgramExclusions.groupId))
      .where(and(eq(awarenessProgramExclusions.programId, programId), eq(groups.organizationId, organizationId)));
    return new Set(rows.map((r) => r.employeeId));
  }

  /** A copy of the configuration as a DRAFT. Never copies AUTOMATIC mode: duplicating must not switch on unattended sending. */
  async duplicate(organizationId: string, createdBy: string, programId: string, options: { keepReportEmail: boolean } = { keepReportEmail: true }) {
    const [source] = await this.database.client.select().from(awarenessPrograms).where(and(eq(awarenessPrograms.id, programId), eq(awarenessPrograms.organizationId, organizationId)));
    if (!source) throw new NotFoundException('Programme introuvable.');
    const pool = await this.database.client.select().from(awarenessProgramTrainings).where(eq(awarenessProgramTrainings.programId, programId));
    const exclusions = await this.database.client.select().from(awarenessProgramExclusions).where(eq(awarenessProgramExclusions.programId, programId));
    const audience = await this.database.client.select().from(awarenessProgramAudience).where(eq(awarenessProgramAudience.programId, programId));

    // "(copie)", then "(copie 2)", … : a copy never collides with a programme that already has the name.
    let copyName = `${source.name} (copie)`;
    for (let n = 2; ; n += 1) {
      try { await this.assertNameAvailable(organizationId, copyName); break; } catch { copyName = `${source.name} (copie ${n})`; }
    }
    const copy = await this.database.client.transaction(async (tx) => {
      const [row] = await tx
        .insert(awarenessPrograms)
        .values({
          organizationId,
          name: copyName,
          description: source.description,
          kind: source.kind,
          objective: source.objective,
          frequency: source.frequency,
          timezone: source.timezone,
          runHour: source.runHour,
          startAt: new Date(Date.now() + 24 * 60 * 60 * 1000),
          audienceType: source.audienceType,
          groupId: source.groupId,
          trainingStrategy: source.trainingStrategy,
          selectionStrategy: source.selectionStrategy,
          poolMode: source.poolMode,
          reminderAfterDays: source.reminderAfterDays,
          deadlineDays: source.deadlineDays,
          cooldownDays: source.cooldownDays,
          weeklyCap: source.weeklyCap,
          currentDifficulty: 'EASY',
          mode: 'MANUAL_APPROVAL',
          // Kept only for someone who may export reports (campaigns/report-mail-permission.ts).
          sendReportEmail: options.keepReportEmail && source.sendReportEmail,
          reportRecipients: options.keepReportEmail ? source.reportRecipients : [],
          welcomeNewHires: source.welcomeNewHires,
          riskFocus: source.riskFocus,
          createdBy,
        })
        .returning();
      if (pool.length > 0) await tx.insert(awarenessProgramTrainings).values(pool.map((p) => ({ programId: row.id, trainingId: p.trainingId, position: p.position })));
      if (exclusions.length > 0) await tx.insert(awarenessProgramExclusions).values(exclusions.map((e) => ({ programId: row.id, groupId: e.groupId })));
      if (audience.length > 0) await tx.insert(awarenessProgramAudience).values(audience.map((a) => ({ programId: row.id, groupId: a.groupId, employeeId: a.employeeId })));
      return row;
    });
    return this.get(organizationId, copy.id);
  }

  /** True when the schedule for the NEXT cycle was shortened to ProgramExecutionService's 14-day
   * retest follow-up instead of the program's regular cadence — surfaced so the admin sees WHY a
   * campaign is arriving sooner than usual instead of silently wondering (see
   * docs/architecture/campaign-automation.md §"Cycle de retest"). Derived read-only from the last
   * completed run's own stored decision, never recomputed — a run's decision is made once. */
  private isRetestFollowUp(latestRun: typeof awarenessProgramRuns.$inferSelect | undefined): boolean {
    if (!latestRun) return false;
    const context = latestRun.decisionContext as { recommendRetest?: boolean } | null;
    return context?.recommendRetest === true;
  }

  /** A PLANNED run is a proposal already sitting in front of a human in a MANUAL_APPROVAL program —
   * surfaced on both list() and get() so "something needs your attention" is visible without
   * opening every program one by one (the ergonomic gap this was added to close). Exposes the full
   * Decision Trace already written to `decisionContext` at decision time (program-execution.service.ts)
   * — nothing here is recomputed, so approving is always looking at exactly the reasoning that will
   * be acted on, never a fresher recalculation. */
  private async pendingProposalByProgram(programIds: string[]) {
    type Proposal = {
      id: string;
      scenarioName: string | null;
      scenarioCategory: string | null;
      scenarioLearningObjectives: string[] | null;
      trainingTitle: string | null;
      difficulty: string | null;
      reasonCode: string | null;
      reason: string | null;
      recommendTraining: boolean;
      recommendRetest: boolean;
      audienceCount: number;
      targetCount: number;
    };
    const map = new Map<string, Proposal>();
    if (programIds.length === 0) return map;
    const rows = await this.database.client
      .select()
      .from(awarenessProgramRuns)
      .where(and(inArray(awarenessProgramRuns.programId, programIds), eq(awarenessProgramRuns.status, 'PLANNED')));
    for (const row of rows) {
      const context = (row.decisionContext ?? {}) as Partial<{
        scenarioName: string; scenarioCategory: string; scenarioLearningObjectives: string[]; trainingTitle: string; difficulty: string;
        reasonCode: string; reason: string; recommendTraining: boolean; recommendRetest: boolean; audienceCount: number;
      }>;
      map.set(row.programId, {
        id: row.id,
        scenarioName: context.scenarioName ?? null,
        scenarioCategory: context.scenarioCategory ?? null,
        scenarioLearningObjectives: context.scenarioLearningObjectives ?? null,
        trainingTitle: context.trainingTitle ?? null,
        difficulty: context.difficulty ?? null,
        reasonCode: context.reasonCode ?? null,
        reason: context.reason ?? null,
        recommendTraining: context.recommendTraining ?? false,
        recommendRetest: context.recommendRetest ?? false,
        audienceCount: context.audienceCount ?? row.targetCount,
        targetCount: row.targetCount,
      });
    }
    return map;
  }

  private async latestCompletedRunByProgram(programIds: string[]) {
    const rows = await this.database.client
      .select()
      .from(awarenessProgramRuns)
      .where(and(inArray(awarenessProgramRuns.programId, programIds), eq(awarenessProgramRuns.status, 'COMPLETED')))
      .orderBy(desc(awarenessProgramRuns.completedAt));
    const map = new Map<string, typeof awarenessProgramRuns.$inferSelect>();
    for (const row of rows) {
      if (!map.has(row.programId)) map.set(row.programId, row);
    }
    return map;
  }

  private async activeCampaignCountByProgram(organizationId: string, programIds: string[]) {
    if (programIds.length === 0) return new Map<string, number>();
    const rows = await this.database.client
      .select({ programId: campaigns.programId })
      .from(campaigns)
      .where(
        and(
          eq(campaigns.organizationId, organizationId),
          inArray(campaigns.programId, programIds),
          inArray(campaigns.status, [...NON_TERMINAL_CAMPAIGN_STATUSES]),
          isNotNull(campaigns.programId),
        ),
      );
    const map = new Map<string, number>();
    for (const row of rows) {
      if (!row.programId) continue;
      map.set(row.programId, (map.get(row.programId) ?? 0) + 1);
    }
    return map;
  }
}
