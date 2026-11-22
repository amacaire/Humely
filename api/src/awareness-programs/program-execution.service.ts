import { ConflictException, Injectable, Logger } from '@nestjs/common';
import { randomInt } from 'crypto';
import { and, asc, desc, eq, inArray, isNotNull, isNull, lt, lte, ne, or } from 'drizzle-orm';
import { DatabaseService } from '../db/database.service';
import { awarenessProgramRuns, awarenessPrograms, awarenessProgramTrainings, campaigns, employees, organizations, riskSnapshots, trainingAssignments, trainingModules } from '../db/schema';
import { CURRENT_MODEL } from '../risk/engine';
import { isWithinSendingWindow, sanitizeSendingHours } from '../common/sending-window';
import { safeTimeZone } from '../common/zoned-time';
import { CourseLearningService } from '../training/course-learning.service';
import { decideTraining, stillEligible, type HistoryEntry } from './training-selection';
import { ModulesService } from '../modules/modules.service';
import { EntitlementsService } from '../commercial/entitlements.service';
import { AuditService } from '../audit/audit.service';
import { AppException } from '../common/app-exception';
import { CampaignsService } from '../campaigns/campaigns.service';
import { CampaignQueueService } from '../campaigns/campaign-queue.service';
import { CampaignAnalyticsService } from '../campaigns/campaign-analytics.service';
import { ScenariosService } from '../scenarios/scenarios.service';
import { TrainingService } from '../training/training.service';
import { AwarenessProgramsService } from './awareness-programs.service';
import { NotificationsService } from '../notifications/notifications.service';
import { groupKeys, truncate } from '../notifications/notification-rules';
import { ProgramDecisionService, type Difficulty, type ProgramCampaignHistoryPoint, type ScenarioOption } from './program-decision.service';
import { computeNextRunAt, computeRetestFollowUpAt, computeRetryAt, extractDayInTimezone, PROPOSAL_EXPIRY_DAYS, PROPOSAL_REMINDER_DAYS, STALE_RUN_MINUTES } from './scheduling';

const HISTORY_WINDOW = 6;

type Program = typeof awarenessPrograms.$inferSelect;
type ProgramRun = typeof awarenessProgramRuns.$inferSelect;

/** A library-seeded scenario carries `learningObjectiveKeys`/`retest.focus` in its `library` jsonb (see
 * library-content.ts#materialize); an organization's own custom scenario has none — both are valid `ScenarioOption`s,
 * just without a skill match to prefer on. */
function toScenarioOption(row: { id: string; name: string; category: string; difficulty: string; library?: unknown; trainingId?: string | null }): ScenarioOption {
  const lib = (row.library ?? {}) as { learningObjectiveKeys?: unknown; retest?: { focus?: unknown } };
  const strings = (v: unknown): string[] | undefined => (Array.isArray(v) ? v.filter((x): x is string => typeof x === 'string') : undefined);
  return { id: row.id, name: row.name, category: row.category, difficulty: row.difficulty, learningObjectiveKeys: strings(lib.learningObjectiveKeys), retestFocus: strings(lib.retest?.focus), trainingId: row.trainingId ?? null };
}

/** Orchestrates one program run end to end: resolves the live audience, asks
 * ProgramDecisionService for a difficulty/scenario/training decision, then either drafts a
 * proposal (MANUAL_APPROVAL) or drives it straight through the existing campaign engine
 * (AUTOMATIC) — CampaignsService.create() + CampaignQueueService.launchCampaign(), the exact same
 * two calls a human uses from the Campaigns page. This service never sends an email itself. */
@Injectable()
export class ProgramExecutionService {
  private readonly logger = new Logger(ProgramExecutionService.name);

  constructor(
    private readonly database: DatabaseService,
    private readonly programsService: AwarenessProgramsService,
    private readonly decisionService: ProgramDecisionService,
    private readonly scenariosService: ScenariosService,
    private readonly trainingService: TrainingService,
    private readonly campaignsService: CampaignsService,
    private readonly campaignQueue: CampaignQueueService,
    private readonly analytics: CampaignAnalyticsService,
    private readonly audit: AuditService,
    private readonly notifications: NotificationsService,
    private readonly courseLearning: CourseLearningService,
    private readonly modules: ModulesService,
    private readonly entitlements: EntitlementsService,
  ) {}

  /** Read-only — computes exactly what a real run would decide right now, without writing
   * anything. Backs the program detail page's "Prochaine campagne" section and GET .../next-run,
   * so that preview is never a mock: it's the live decision engine run one step short of persisting. */
  async previewNextRun(organizationId: string, program: Program) {
    if (program.kind === 'TRAINING') return this.previewTrainingCycle(program);
    const audience = await this.programsService.resolveAudience(organizationId, program);
    if (audience.length === 0) {
      return { nextRunAt: program.nextRunAt, blocked: true, reasonCode: 'NO_EMPLOYEES', reason: "Aucun employé dans l'audience ciblée pour le moment.", audienceCount: 0 };
    }

    const material = await this.buildDecisionMaterial(organizationId, program);
    if (!material.scenarios.length) {
      return { nextRunAt: program.nextRunAt, blocked: true, reasonCode: 'NO_SCENARIO_AVAILABLE', reason: 'Aucun scénario disponible pour cette organisation.', audienceCount: audience.length };
    }

    const decision = this.decisionService.decideDifficulty(material.history, program.currentDifficulty as Difficulty);
    const scenario = this.decisionService.pickScenario(material.scenarios, decision.difficulty, material.recentScenarioIds);
    const training = program.trainingStrategy === 'NONE' ? null : this.decisionService.pickTraining(material.trainings, scenario);

    return {
      nextRunAt: program.nextRunAt,
      blocked: false,
      audienceCount: audience.length,
      difficulty: decision.difficulty,
      reasonCode: decision.reasonCode,
      reason: decision.reason,
      recommendTraining: decision.recommendTraining,
      recommendRetest: decision.recommendRetest,
      scenario: scenario ? { id: scenario.id, name: scenario.name, category: scenario.category, learningObjectiveKeys: scenario.learningObjectiveKeys ?? null } : null,
      training: training ? { id: training.id, title: training.title } : null,
    };
  }

  /** Called by the scheduler for a program whose next_run_at is due. Silently no-ops if another
   * process already claimed this exact slot (see the unique index on awareness_program_runs). */
  async executeDueProgram(program: Program) {
    if (!program.nextRunAt) return;
    if (await this.isModuleLocked(program)) return;
    // Another run of this program is still in flight (or was cut short: recoverStaleRuns releases it): this slot waits, it never doubles it.
    if (await this.hasNonTerminalRun(program.id)) return;
    const claimed = await this.claimRun(program.id, program.organizationId, program.nextRunAt);
    if (!claimed) return;
    await this.processRun(program, claimed);
  }

  /** The "[Lancer maintenant]" action — same pipeline as a scheduled run, same guards, just with
   * scheduledAt = now instead of the program's regular slot. */
  async runNow(organizationId: string, programId: string) {
    const program = await this.programsService.findOrThrow(organizationId, programId);
    await this.modules.assertEnabled(organizationId, program.kind === 'TRAINING' ? 'TRAINING' : 'SIMULATOR');
    await this.entitlements.assertFeature(organizationId, 'programs.automation');
    if (!['ACTIVE', 'PAUSED', 'DRAFT'].includes(program.status)) {
      throw new ConflictException(`Impossible de lancer un programme au statut ${program.status}.`);
    }
    if (await this.programsService.hasCampaignInFlight(organizationId, programId)) {
      throw new ConflictException('Une campagne générée par ce programme est déjà en cours.');
    }
    if (await this.hasNonTerminalRun(programId)) {
      throw new ConflictException('Une exécution est déjà en cours pour ce programme.');
    }
    if (await this.hasPendingProposal(programId)) {
      throw new ConflictException("Une proposition de campagne est déjà en attente d'approbation pour ce programme.");
    }

    const claimed = await this.claimRun(program.id, organizationId, new Date());
    if (!claimed) {
      throw new ConflictException('Une exécution est déjà en cours pour ce programme.');
    }
    // A manual launch leaves the program's calendar alone: the next scheduled slot stays where it was.
    await this.processRun(program, claimed, { manual: true });
    return this.programsService.getRun(organizationId, programId, claimed.id);
  }

  /** A human approving a MANUAL_APPROVAL proposal — takes the decision already stored on the
   * PLANNED run (made once, at decision time, never re-rolled) and drives it through the same
   * create+launch path AUTOMATIC mode uses. */
  async approveRun(organizationId: string, programId: string, runId: string) {
    const program = await this.programsService.findOrThrow(organizationId, programId);
    const run = await this.programsService.getRun(organizationId, programId, runId);
    if (run.status !== 'PLANNED') {
      throw new ConflictException('Cette proposition ne peut plus être approuvée.');
    }
    if (program.status === 'ARCHIVED') throw new ConflictException('Ce programme est archivé : sa proposition ne peut plus être approuvée.');
    if (program.kind === 'TRAINING') return this.approveTrainingRun(program, run);
    if (await this.programsService.hasCampaignInFlight(organizationId, programId)) {
      throw new ConflictException('Une campagne générée par ce programme est déjà en cours.');
    }

    // The claim: PLANNED → RUNNING in one statement, so two approvals landing together (a double click, two administrators) launch ONE
    // campaign — three simultaneous approvals used to create and send three. The partial unique index on active runs also refuses it
    // while another run of the programme is in flight.
    const claimed = await this.claimProposal(run.id);
    if (!claimed) throw new ConflictException('Cette proposition est déjà en cours d’approbation ou a déjà été traitée.');

    const decisionContext = (run.decisionContext ?? {}) as Record<string, unknown>;
    try {
      const audience = await this.programsService.resolveAudience(organizationId, program);
      if (audience.length === 0) {
        await this.finishRun(run.id, 'SKIPPED', { decisionContext: { ...decisionContext, reasonCode: 'NO_EMPLOYEES' } });
        throw new AppException('NO_EMPLOYEES', "Plus aucun employé dans l'audience ciblée : la proposition a été annulée.");
      }

      const scenario = { id: decisionContext.scenarioId as string, name: (decisionContext.scenarioName as string) ?? 'Scénario' };
      const training = decisionContext.trainingId ? { id: decisionContext.trainingId as string, title: (decisionContext.trainingTitle as string) ?? 'Formation' } : null;

      await this.launchDecidedCampaign(program, run, scenario, training, audience, decisionContext);
    } catch (error) {
      // Nothing was sent (a missing sending server, an unpublished scenario…): the proposal waits again, so it can be approved once fixed.
      await this.database.client.update(awarenessProgramRuns).set({ status: 'PLANNED', updatedAt: new Date() }).where(and(eq(awarenessProgramRuns.id, run.id), eq(awarenessProgramRuns.status, 'RUNNING')));
      throw error;
    }
    return this.programsService.getRun(organizationId, programId, runId);
  }

  /** PLANNED → RUNNING, atomically. `false` when someone else already took it (or another run of the programme is active). */
  private async claimProposal(runId: string): Promise<boolean> {
    try {
      const rows = await this.database.client
        .update(awarenessProgramRuns)
        .set({ status: 'RUNNING', startedAt: new Date(), updatedAt: new Date() })
        .where(and(eq(awarenessProgramRuns.id, runId), eq(awarenessProgramRuns.status, 'PLANNED')))
        .returning({ id: awarenessProgramRuns.id });
      return rows.length > 0;
    } catch (error) {
      // awareness_program_runs_one_active_idx: another run of this programme is PENDING/RUNNING right now.
      if ((error as { code?: string; cause?: { code?: string } }).code === '23505' || (error as { cause?: { code?: string } }).cause?.code === '23505') return false;
      throw error;
    }
  }

  async dismissRun(organizationId: string, programId: string, runId: string) {
    await this.programsService.findOrThrow(organizationId, programId);
    const run = await this.programsService.getRun(organizationId, programId, runId);
    if (run.status !== 'PLANNED') {
      throw new ConflictException('Cette proposition ne peut plus être écartée.');
    }
    // Conditional, like the approval's claim: a proposal being approved at this very moment is not cancelled under its feet.
    const rows = await this.database.client
      .update(awarenessProgramRuns)
      .set({ status: 'CANCELLED', completedAt: new Date(), updatedAt: new Date() })
      .where(and(eq(awarenessProgramRuns.id, run.id), eq(awarenessProgramRuns.status, 'PLANNED')))
      .returning({ id: awarenessProgramRuns.id });
    if (rows.length === 0) throw new ConflictException('Cette proposition ne peut plus être écartée.');
    return { id: run.id, cancelled: true };
  }

  // ---------------------------------------------------------------------------------------------

  private async processRun(program: Program, run: ProgramRun, options: { manual?: boolean } = {}) {
    await this.database.client.update(awarenessProgramRuns).set({ status: 'RUNNING', startedAt: new Date(), updatedAt: new Date() }).where(eq(awarenessProgramRuns.id, run.id));

    try {
      if (program.kind === 'TRAINING') {
        await this.processTrainingRun(program, run, options);
        return;
      }

      if (await this.programsService.hasCampaignInFlight(program.organizationId, program.id)) {
        await this.recordSkip(program, run, 'CAMPAIGN_ALREADY_RUNNING', 'Une campagne de ce programme est déjà en cours ; nouvelle tentative rapprochée.', 30, options);
        return;
      }

      // A MANUAL_APPROVAL program can have a proposal sitting unapproved when the next cadence
      // slot comes due — without this check that would silently pile up a second "Prochaine
      // campagne" proposal instead of waiting for the client to act on the first one.
      if (await this.hasPendingProposal(program.id, run.id)) {
        await this.recordSkip(program, run, 'PROPOSAL_PENDING', "Une proposition de campagne est déjà en attente d'approbation pour ce programme.", 60, options);
        return;
      }

      const audience = await this.programsService.resolveAudience(program.organizationId, program);
      if (audience.length === 0) {
        await this.finishRun(run.id, 'SKIPPED', { decisionContext: { reasonCode: 'NO_EMPLOYEES', reason: "Aucun employé dans l'audience ciblée : aucune campagne générée pour ce cycle." } });
        await this.advanceSchedule(program, options);
        await this.recordEvent(program, run, 'AutomaticCampaignSkipped', { reason: 'no_employees' });
        return;
      }

      const material = await this.buildDecisionMaterial(program.organizationId, program);
      if (material.scenarios.length === 0) {
        await this.finishRun(run.id, 'FAILED', { errorMessage: 'Aucun scénario disponible.', decisionContext: { reasonCode: 'NO_SCENARIO_AVAILABLE' } });
        await this.alertRunFailed(program, 'Aucun scénario n’est disponible pour ce programme : choisissez-en un pour que les prochaines campagnes partent.');
        await this.advanceSchedule(program, options);
        await this.recordEvent(program, run, 'PROGRAM_RUN_FAILED', { reason: 'no_scenario_available' });
        return;
      }

      const difficultyDecision = this.decisionService.decideDifficulty(material.history, program.currentDifficulty as Difficulty);
      const scenario = this.decisionService.pickScenario(material.scenarios, difficultyDecision.difficulty, material.recentScenarioIds)!;
      const training = program.trainingStrategy === 'NONE' ? null : this.decisionService.pickTraining(material.trainings, scenario);

      const decisionContext = {
        difficulty: difficultyDecision.difficulty,
        reasonCode: difficultyDecision.reasonCode,
        reason: difficultyDecision.reason,
        recommendTraining: difficultyDecision.recommendTraining,
        recommendRetest: difficultyDecision.recommendRetest,
        scenarioId: scenario.id,
        scenarioName: scenario.name,
        scenarioCategory: scenario.category,
        // What this scenario teaches (library scenarios only) — lets the approval UI show WHY it
        // was picked for a retest, not just that it was (pickScenario's own doc comment explains the rule).
        scenarioLearningObjectives: scenario.learningObjectiveKeys ?? null,
        trainingId: training?.id ?? null,
        trainingTitle: training?.title ?? null,
        audienceCount: audience.length,
      };

      await this.database.client
        .update(awarenessProgramRuns)
        .set({ selectedScenarioId: scenario.id, selectedTrainingId: training?.id, targetCount: audience.length, decisionContext, updatedAt: new Date() })
        .where(eq(awarenessProgramRuns.id, run.id));

      if (program.mode === 'MANUAL_APPROVAL') {
        await this.database.client.update(awarenessProgramRuns).set({ status: 'PLANNED', updatedAt: new Date() }).where(eq(awarenessProgramRuns.id, run.id));
        await this.advanceSchedule(program, { ...options, retestFollowUp: difficultyDecision.recommendRetest });
        await this.recordEvent(program, run, 'AutomaticCampaignScheduled', { mode: 'manual_approval', scenarioId: scenario.id, difficulty: difficultyDecision.difficulty });
        await this.notifications.notifyUsersWithPermission(program.organizationId, 'programs.activate', {
          type: 'PROGRAM_APPROVAL_NEEDED',
          title: `Campagne à approuver — ${program.name}`,
          link: `/programs/${program.id}`,
          // One waiting proposal per programme and person: a second one that arrives before the first is handled joins it.
          groupKey: groupKeys.programApproval(program.id),
          regroupBody: '{count} propositions attendent votre approbation.',
        });
        return;
      }

      const refreshedRun = { ...run, decisionContext };
      await this.launchDecidedCampaign(program, refreshedRun, scenario, training, audience, decisionContext);
      await this.advanceSchedule(program, { ...options, retestFollowUp: difficultyDecision.recommendRetest });
    } catch (error) {
      const message = error instanceof Error ? error.message : 'Erreur inconnue';
      this.logger.error(`Program run ${run.id} failed: ${message}`, error instanceof Error ? error.stack : undefined);
      await this.finishRun(run.id, 'FAILED', { errorMessage: message });
      await this.alertRunFailed(program, message);
      await this.advanceSchedule(program, options);
      await this.recordEvent(program, run, 'PROGRAM_RUN_FAILED', { reason: message });
    }
  }

  private async launchDecidedCampaign(
    program: Program,
    run: ProgramRun,
    scenario: { id: string; name: string },
    training: { id: string; title: string } | null,
    audience: Array<{ id: string }>,
    decisionContext: Record<string, unknown>,
  ) {
    const cycleLabel = new Date(run.scheduledAt).toLocaleDateString('fr-FR', { day: 'numeric', month: 'long', year: 'numeric' });
    const campaign = await this.campaignsService.create(program.organizationId, program.createdBy ?? program.organizationId, {
      name: `${program.name} — ${cycleLabel}`,
      objective: program.objective as 'REDUCE_CLICKS' | 'IMPROVE_REPORTING' | 'TEST_TEAM' | 'RAISE_AWARENESS',
      scenarioId: scenario.id,
      trainingId: training?.id,
      employeeIds: audience.map((employee) => employee.id),
      // The program's own choice, made once at creation, applied to every cycle it generates.
      sendReportEmail: program.sendReportEmail,
      reportRecipients: program.reportRecipients as string[],
    });

    await this.database.client.update(campaigns).set({ programId: program.id }).where(eq(campaigns.id, campaign.id));

    let result: Awaited<ReturnType<CampaignQueueService['launchCampaign']>>['result'];
    try {
      ({ result } = await this.campaignQueue.launchCampaign(program.organizationId, campaign.id));
    } catch (error) {
      // The draft just created must not stay behind: as a DRAFT it counted as "a campaign of this programme in flight" and blocked every
      // later cycle and approval for good. It ends FAILED, with the reason, which is what happened (nothing was sent).
      await this.campaignsService.markFailed(program.organizationId, campaign.id, error instanceof Error ? error.message : 'Le lancement a échoué.');
      throw error;
    }

    await this.database.client
      .update(awarenessPrograms)
      .set({ currentDifficulty: decisionContext.difficulty as string, lastRunAt: new Date(), updatedAt: new Date() })
      .where(eq(awarenessPrograms.id, program.id));

    await this.finishRun(run.id, 'COMPLETED', {
      campaignId: campaign.id,
      resultSummary: { recipientCount: audience.length, deliveryMode: result.mode },
    });

    await this.recordEvent(program, run, 'AutomaticCampaignScheduled', {
      campaignId: campaign.id,
      scenarioId: scenario.id,
      difficulty: decisionContext.difficulty,
      mode: program.mode,
    });
  }

  private async buildDecisionMaterial(organizationId: string, program: Program) {
    const [scenarios, trainings, runs] = await Promise.all([
      this.scenariosService.list(organizationId),
      this.trainingService.list(organizationId),
      this.programsService.completedRunHistory(program.id),
    ]);

    const recentRuns = runs.slice(-HISTORY_WINDOW);
    const history: ProgramCampaignHistoryPoint[] = [];
    for (const run of recentRuns) {
      if (!run.campaignId) continue;
      const [campaignRow] = await this.database.client.select({ status: campaigns.status }).from(campaigns).where(eq(campaigns.id, run.campaignId));
      // A campaign whose delivery hasn't finished yet has no stable click/report rate — excluding
      // it (rather than using a partial, still-moving number) is what keeps the decision honest.
      if (!campaignRow || campaignRow.status !== 'COMPLETED') continue;
      const report = await this.analytics.getReport(organizationId, run.campaignId);
      const trainingCompletionRate = await this.trainingCompletionRateFor(organizationId, run.campaignId);
      history.push({ sent: report.kpis.sent, clickRate: report.kpis.clickRate, reportRate: report.kpis.reportRate, trainingCompletionRate });
    }

    const recentScenarioIds = recentRuns
      .slice(-2)
      .map((run) => run.selectedScenarioId)
      .filter((id): id is string => Boolean(id));

    return { scenarios: scenarios.map(toScenarioOption), trainings, history, recentScenarioIds };
  }

  /** Training is only ever assigned to someone who actually clicked (tracking.service.ts —
   * `trainingStrategy` does not change this today, a separate pre-existing gap, not something this
   * reads around: it only means "assigned" and "clicked" happen to be the same population right
   * now). `trainingAssignments.campaignId` already links every assignment back to the exact campaign
   * it came from, so completion rate needs no new signal — null when the campaign had none at all. */
  private async trainingCompletionRateFor(organizationId: string, campaignId: string): Promise<number | null> {
    const rows = await this.database.client
      .select({ status: trainingAssignments.status })
      .from(trainingAssignments)
      .where(and(eq(trainingAssignments.organizationId, organizationId), eq(trainingAssignments.campaignId, campaignId)));
    if (rows.length === 0) return null;
    return rows.filter((r) => r.status === 'COMPLETED').length / rows.length;
  }

  /** A locked product — or an offer without automatic programmes — stops its programs at the next due slot: nothing is claimed, so unlocking resumes the normal cadence. */
  private async isModuleLocked(program: Program) {
    try {
      await this.modules.assertEnabled(program.organizationId, program.kind === 'TRAINING' ? 'TRAINING' : 'SIMULATOR');
      await this.entitlements.assertFeature(program.organizationId, 'programs.automation');
      return false;
    } catch {
      return true;
    }
  }

  /** One cycle of a TRAINING program: no phishing campaign. Each person in the audience gets at most one course from the
   * program's pool, chosen by training-selection.ts from their own history, sent through the ordinary course invitation. */
  private async processTrainingRun(program: Program, run: ProgramRun, options: { manual?: boolean } = {}) {
    // Same rule as a simulation program: one proposal at a time — the next slot waits for the person to decide on the first.
    if (program.mode === 'MANUAL_APPROVAL' && await this.hasPendingProposal(program.id, run.id)) {
      await this.recordSkip(program, run, 'PROPOSAL_PENDING', "Une proposition de formations est déjà en attente d'approbation pour ce programme.", 60, options);
      return;
    }
    const pool = await this.trainingPool(program);
    if (pool.length === 0) {
      await this.finishRun(run.id, 'SKIPPED', { decisionContext: { reasonCode: 'NO_COURSE_AVAILABLE', reason: 'Aucune formation publiée dans ce programme : rien à envoyer pour ce cycle.' } });
      await this.advanceSchedule(program, options);
      await this.recordEvent(program, run, 'AutomaticCampaignSkipped', { reason: 'no_course_available' });
      return;
    }

    const { audience, everyone, notPriority } = await this.cycleAudience(program);
    if (everyone === 0) {
      await this.finishRun(run.id, 'SKIPPED', { decisionContext: { reasonCode: 'NO_EMPLOYEES', reason: "Aucun employé dans l'audience ciblée : aucune formation envoyée pour ce cycle." } });
      await this.advanceSchedule(program, options);
      await this.recordEvent(program, run, 'AutomaticCampaignSkipped', { reason: 'no_employees' });
      return;
    }

    const now = new Date();
    const history = await this.loadTrainingHistory(program, audience.map((e) => e.id), pool.map((c) => c.trainingId), now);
    const reasonCounts: Record<string, number> = notPriority > 0 ? { NOT_PRIORITY: notPriority } : {};
    const byTraining = new Map<string, string[]>();
    for (const person of audience) {
      const decision = decideTraining({
        pool,
        history: history.entries.get(person.id) ?? [],
        strategy: program.selectionStrategy,
        cooldownDays: program.cooldownDays,
        weeklyCap: program.weeklyCap,
        assignmentsInLast7Days: history.recentAcrossPrograms.get(person.id) ?? 0,
        lastProgramTrainingId: history.lastByProgram.get(person.id) ?? null,
        now,
        pickIndex: (n) => randomInt(n),
      });
      reasonCounts[decision.reasonCode] = (reasonCounts[decision.reasonCode] ?? 0) + 1;
      if (decision.trainingId) byTraining.set(decision.trainingId, [...(byTraining.get(decision.trainingId) ?? []), person.id]);
    }

    // MANUAL_APPROVAL: the cycle is decided now (who gets which course — stored, never re-rolled) and waits for a person to
    // approve it, exactly like a simulation proposal. Nothing is assigned and no invitation leaves before that approval.
    // A cycle with nothing to hand out (everyone already covered) has nothing to approve: it completes empty, as in AUTOMATIC.
    const plan = [...byTraining].map(([trainingId, employeeIds]) => ({ trainingId, employeeIds }));
    const planned = plan.reduce((sum, item) => sum + item.employeeIds.length, 0);
    if (program.mode === 'MANUAL_APPROVAL' && planned > 0) {
      const titles = await this.database.client.select({ id: trainingModules.id, title: trainingModules.title }).from(trainingModules).where(inArray(trainingModules.id, plan.map((item) => item.trainingId)));
      const titleOf = new Map(titles.map((t) => [t.id, t.title]));
      const trainingTitle = plan.length === 1 ? titleOf.get(plan[0].trainingId) ?? null : `${plan.length} formations`;
      await this.database.client
        .update(awarenessProgramRuns)
        .set({
          status: 'PLANNED',
          selectedTrainingId: plan.length === 1 ? plan[0].trainingId : null,
          targetCount: planned,
          decisionContext: {
            reasonCounts, strategy: program.selectionStrategy, poolSize: pool.length, audienceCount: everyone,
            plan: plan.map((item) => ({ ...item, title: titleOf.get(item.trainingId) ?? null })),
            trainingTitle,
            reasonCode: 'TRAINING_CYCLE_PROPOSED',
            reason: `${planned} personne${planned > 1 ? 's' : ''} sur ${everyone} recevrai${planned > 1 ? 'ent' : 't'} une formation (${plan.map((item) => titleOf.get(item.trainingId) ?? 'formation').join(', ')}).`,
          },
          updatedAt: new Date(),
        })
        .where(eq(awarenessProgramRuns.id, run.id));
      await this.advanceSchedule(program, options);
      await this.recordEvent(program, run, 'TrainingProgramRunProposed', { planned, audienceCount: everyone });
      await this.notifications.notifyUsersWithPermission(program.organizationId, 'programs.activate', {
        type: 'PROGRAM_APPROVAL_NEEDED',
        title: `Formations à approuver — ${program.name}`,
        link: `/programs/${program.id}`,
        groupKey: groupKeys.programApproval(program.id),
        regroupBody: '{count} propositions attendent votre approbation.',
      });
      return;
    }

    const cycleKey = run.scheduledAt.toISOString();
    const dueAt = program.deadlineDays ? new Date(now.getTime() + program.deadlineDays * 24 * 60 * 60 * 1000) : null;
    let created = 0;
    for (const [trainingId, employeeIds] of byTraining) {
      const result = await this.courseLearning.assignForProgram(program.organizationId, program.id, cycleKey, trainingId, employeeIds, dueAt);
      created += result.created;
    }

    await this.finishRun(run.id, 'COMPLETED', {
      targetCount: created,
      decisionContext: { reasonCounts, strategy: program.selectionStrategy, poolSize: pool.length, audienceCount: everyone, riskFocus: program.riskFocus },
      resultSummary: { created, notAssigned: everyone - created },
    });
    await this.advanceSchedule(program, options);
    await this.recordEvent(program, run, 'TrainingProgramRunCompleted', { created, audienceCount: everyone });
  }

  /** A person approving a training cycle proposed under MANUAL_APPROVAL: hands out exactly the stored plan (decided once, at
   * proposal time). Claimed with a conditional update so a double click or two approvers can never assign twice; people who
   * left in the meantime are skipped by assignForProgram itself (active employees only), and the deadline runs from now. */
  private async approveTrainingRun(program: Program, run: ProgramRun) {
    await this.modules.assertEnabled(program.organizationId, 'TRAINING');
    const [claimed] = await this.database.client
      .update(awarenessProgramRuns)
      .set({ status: 'RUNNING', startedAt: new Date(), updatedAt: new Date() })
      .where(and(eq(awarenessProgramRuns.id, run.id), eq(awarenessProgramRuns.status, 'PLANNED')))
      .returning({ id: awarenessProgramRuns.id })
      .catch((error: unknown) => {
        // Another run of this program is in flight: the database refuses a second one (one active run per program).
        if (((error as { code?: string; cause?: { code?: string } }).code ?? (error as { cause?: { code?: string } }).cause?.code) === '23505') throw new ConflictException('Une exécution est déjà en cours pour ce programme : réessayez dans un instant.');
        throw error;
      });
    if (!claimed) throw new ConflictException('Cette proposition ne peut plus être approuvée.');

    const context = (run.decisionContext ?? {}) as Record<string, unknown>;
    const storedPlan = Array.isArray(context.plan) ? (context.plan as Array<{ trainingId: string; employeeIds: string[] }>) : [];
    const planned = storedPlan.reduce((sum, item) => sum + item.employeeIds.length, 0);
    try {
      const now = new Date();
      // The plan was decided when the proposal was made, possibly days ago. Each person is checked again against what has happened since
      // (a course finished or opened meanwhile, the weekly ceiling reached by another program): nobody receives a course they no longer need.
      const history = await this.loadTrainingHistory(program, [...new Set(storedPlan.flatMap((item) => item.employeeIds))], [...new Set(storedPlan.map((item) => item.trainingId))], now);
      const plan = storedPlan.map((item) => ({
        ...item,
        employeeIds: item.employeeIds.filter((employeeId) => stillEligible({ trainingId: item.trainingId, history: history.entries.get(employeeId) ?? [], now, cooldownDays: program.cooldownDays, weeklyCap: program.weeklyCap, assignmentsInLast7Days: history.recentAcrossPrograms.get(employeeId) ?? 0 })),
      }));
      const dueAt = program.deadlineDays ? new Date(now.getTime() + program.deadlineDays * 24 * 60 * 60 * 1000) : null;
      let created = 0;
      for (const item of plan) {
        const result = await this.courseLearning.assignForProgram(program.organizationId, program.id, run.scheduledAt.toISOString(), item.trainingId, item.employeeIds, dueAt);
        created += result.created;
      }
      const dropped = planned - plan.reduce((sum, item) => sum + item.employeeIds.length, 0);
      await this.finishRun(run.id, 'COMPLETED', { targetCount: created, resultSummary: { created, notAssigned: planned - created, droppedOnApproval: dropped } });
      await this.recordEvent(program, run, 'TrainingProgramRunApproved', { created, planned, droppedOnApproval: dropped });
    } catch (error) {
      const message = error instanceof Error ? error.message : 'Erreur inconnue';
      this.logger.error(`Training run ${run.id} approval failed: ${message}`, error instanceof Error ? error.stack : undefined);
      await this.finishRun(run.id, 'FAILED', { errorMessage: message });
      throw error;
    }
    return this.programsService.getRun(program.organizationId, program.id, run.id);
  }

  /** What the next cycle would hand out, computed exactly as a real run would and then discarded. */
  private async previewTrainingCycle(program: Program) {
    const pool = await this.trainingPool(program);
    const { audience, everyone, notPriority } = await this.cycleAudience(program);
    if (pool.length === 0 || everyone === 0) {
      return { nextRunAt: program.nextRunAt, kind: 'TRAINING' as const, blocked: true, reasonCode: pool.length === 0 ? 'NO_COURSE_AVAILABLE' : 'NO_EMPLOYEES', audienceCount: everyone, willAssign: 0, byTraining: [], reasonCounts: {} };
    }
    const now = new Date();
    const history = await this.loadTrainingHistory(program, audience.map((e) => e.id), pool.map((c) => c.trainingId), now);
    const reasonCounts: Record<string, number> = notPriority > 0 ? { NOT_PRIORITY: notPriority } : {};
    const perTraining = new Map<string, string[]>();
    for (const person of audience) {
      const decision = decideTraining({
        pool,
        history: history.entries.get(person.id) ?? [],
        strategy: program.selectionStrategy,
        cooldownDays: program.cooldownDays,
        weeklyCap: program.weeklyCap,
        assignmentsInLast7Days: history.recentAcrossPrograms.get(person.id) ?? 0,
        lastProgramTrainingId: history.lastByProgram.get(person.id) ?? null,
        now,
        // A preview shows the first candidate, not a random draw: it must never look like a commitment.
        pickIndex: () => 0,
      });
      reasonCounts[decision.reasonCode] = (reasonCounts[decision.reasonCode] ?? 0) + 1;
      if (decision.trainingId) perTraining.set(decision.trainingId, [...(perTraining.get(decision.trainingId) ?? []), person.id]);
    }
    const titles = perTraining.size === 0 ? new Map<string, string>() : new Map((await this.database.client
      .select({ id: trainingModules.id, title: trainingModules.title })
      .from(trainingModules)
      .where(inArray(trainingModules.id, [...perTraining.keys()]))).map((r) => [r.id, r.title]));
    // `audience` already carries full employee rows (resolveAudience → listActiveBy*), so naming each recipient
    // costs nothing extra — no second query, just a lookup into what's already in memory.
    const employeeById = new Map(audience.map((e) => [e.id, e]));
    const byTraining = [...perTraining.entries()].map(([trainingId, employeeIds]) => ({
      trainingId,
      title: titles.get(trainingId) ?? '',
      count: employeeIds.length,
      recipients: employeeIds.map((employeeId) => {
        const employee = employeeById.get(employeeId);
        return { employeeId, name: employee ? `${employee.firstName} ${employee.lastName}`.trim() : '' };
      }),
    }));
    const willAssign = byTraining.reduce((sum, t) => sum + t.count, 0);
    return { nextRunAt: program.nextRunAt, kind: 'TRAINING' as const, blocked: false, reasonCode: null, audienceCount: everyone, willAssign, byTraining, reasonCounts };
  }

  /** Who a cycle of a TRAINING program considers: the whole audience, or — with "Cibler les personnes à risque" — those whose Human Risk level is high plus
   * those not measured yet (no evidence is not a reason to leave someone out). The levels are read server-side only and never shown here. */
  private async cycleAudience(program: Program) {
    const everyone = await this.programsService.resolveAudience(program.organizationId, program);
    if (!program.riskFocus || everyone.length === 0) return { audience: everyone, everyone: everyone.length, notPriority: 0 };
    const priority = await this.riskPriorityIds(program.organizationId, everyone.map((e) => e.id));
    const audience = everyone.filter((e) => priority.has(e.id));
    return { audience, everyone: everyone.length, notPriority: everyone.length - audience.length };
  }

  private async riskPriorityIds(organizationId: string, employeeIds: string[]) {
    const latest = new Map<string, { level: string | null; score: number | null }>();
    const CHUNK = 500;
    for (let i = 0; i < employeeIds.length; i += CHUNK) {
      const rows = await this.database.client
        .select({ employeeId: riskSnapshots.employeeId, level: riskSnapshots.riskLevel, score: riskSnapshots.score })
        .from(riskSnapshots)
        .where(and(eq(riskSnapshots.organizationId, organizationId), eq(riskSnapshots.calculationVersion, CURRENT_MODEL.version), inArray(riskSnapshots.employeeId, employeeIds.slice(i, i + CHUNK))))
        .orderBy(desc(riskSnapshots.calculatedOn));
      for (const row of rows) if (!latest.has(row.employeeId)) latest.set(row.employeeId, { level: row.level, score: row.score });
    }
    return new Set(employeeIds.filter((id) => {
      const snapshot = latest.get(id);
      return !snapshot || snapshot.score === null || snapshot.level === 'HIGH' || snapshot.level === 'VERY_HIGH';
    }));
  }

  /** Programs with "Accueillir les nouvelles recrues": someone who joined the audience after the program was created and has received nothing from it yet
   * gets a course without waiting for the next cycle. AUTOMATIC mode only (a proposal per arrival would be noise), inside the sending hours, once per person. */
  async welcomeNewHires(now = new Date()) {
    const programs = await this.database.client
      .select({ program: awarenessPrograms, timezone: organizations.timezone, sendingHours: organizations.sendingHours })
      .from(awarenessPrograms)
      .innerJoin(organizations, eq(organizations.id, awarenessPrograms.organizationId))
      .where(and(eq(awarenessPrograms.kind, 'TRAINING'), eq(awarenessPrograms.status, 'ACTIVE'), eq(awarenessPrograms.mode, 'AUTOMATIC'), eq(awarenessPrograms.welcomeNewHires, true), lte(awarenessPrograms.startAt, now), isNull(organizations.automationPausedAt), eq(organizations.isActive, true)));
    let welcomed = 0;
    for (const { program, timezone, sendingHours } of programs) {
      try {
        if (!isWithinSendingWindow(now, safeTimeZone(timezone), sanitizeSendingHours(sendingHours))) continue;
        if (await this.isModuleLocked(program)) continue;
        const recent = new Date(now.getTime() - 60 * 86_400_000);
        const audience = (await this.programsService.resolveAudience(program.organizationId, program)).filter((e) => e.createdAt > program.createdAt && e.createdAt >= recent);
        if (audience.length === 0) continue;
        const already = await this.database.client.select({ employeeId: trainingAssignments.employeeId }).from(trainingAssignments).where(and(eq(trainingAssignments.programId, program.id), inArray(trainingAssignments.employeeId, audience.map((e) => e.id))));
        const taken = new Set(already.map((r) => r.employeeId));
        let candidates = audience.filter((e) => !taken.has(e.id));
        if (candidates.length === 0) continue;
        if (program.riskFocus) {
          const priority = await this.riskPriorityIds(program.organizationId, candidates.map((e) => e.id));
          candidates = candidates.filter((e) => priority.has(e.id));
          if (candidates.length === 0) continue;
        }
        const pool = await this.trainingPool(program);
        if (pool.length === 0) continue;
        const claimed = await this.claimRun(program.id, program.organizationId, now);
        if (!claimed) continue; // a cycle is in flight: the next pass picks these people up
        try {
          await this.database.client.update(awarenessProgramRuns).set({ status: 'RUNNING', startedAt: now, updatedAt: now }).where(eq(awarenessProgramRuns.id, claimed.id));
          const history = await this.loadTrainingHistory(program, candidates.map((e) => e.id), pool.map((c) => c.trainingId), now);
          const reasonCounts: Record<string, number> = {};
          const byTraining = new Map<string, string[]>();
          for (const person of candidates) {
            const decision = decideTraining({ pool, history: history.entries.get(person.id) ?? [], strategy: program.selectionStrategy, cooldownDays: program.cooldownDays, weeklyCap: program.weeklyCap, assignmentsInLast7Days: history.recentAcrossPrograms.get(person.id) ?? 0, lastProgramTrainingId: history.lastByProgram.get(person.id) ?? null, now, pickIndex: (n) => randomInt(n) });
            reasonCounts[decision.reasonCode] = (reasonCounts[decision.reasonCode] ?? 0) + 1;
            if (decision.trainingId) byTraining.set(decision.trainingId, [...(byTraining.get(decision.trainingId) ?? []), person.id]);
          }
          const dueAt = program.deadlineDays ? new Date(now.getTime() + program.deadlineDays * 86_400_000) : null;
          let created = 0;
          for (const [trainingId, employeeIds] of byTraining) created += (await this.courseLearning.assignForProgram(program.organizationId, program.id, claimed.scheduledAt.toISOString(), trainingId, employeeIds, dueAt)).created;
          await this.finishRun(claimed.id, 'COMPLETED', {
            targetCount: created,
            decisionContext: { reasonCode: 'WELCOME_NEW_HIRES', reason: `${candidates.length} nouvelle${candidates.length > 1 ? 's' : ''} recrue${candidates.length > 1 ? 's' : ''} : accueil sans attendre le prochain cycle.`, reasonCounts, strategy: program.selectionStrategy, poolSize: pool.length, audienceCount: candidates.length },
            resultSummary: { created, notAssigned: candidates.length - created },
          });
          await this.recordEvent(program, claimed, 'TrainingProgramNewHiresWelcomed', { created, candidates: candidates.length });
          welcomed += created;
        } catch (error) {
          const message = error instanceof Error ? error.message : 'Erreur inconnue';
          await this.finishRun(claimed.id, 'FAILED', { errorMessage: message });
          await this.alertRunFailed(program, message);
        }
      } catch (error) {
        this.logger.warn(`new-hire welcome for program ${program.id} failed: ${(error as Error).message}`);
      }
    }
    return welcomed;
  }

  /** Only courses a person could actually receive now: published, and either this organization's or a platform course. */
  private async trainingPool(program: Program) {
    if (program.poolMode === 'AUTO') {
      const published = await this.database.client
        .select({ trainingId: trainingModules.id, status: trainingModules.status, publishedVersionId: trainingModules.publishedVersionId, organizationId: trainingModules.organizationId })
        .from(trainingModules)
        .where(and(eq(trainingModules.status, 'PUBLISHED'), or(isNull(trainingModules.organizationId), eq(trainingModules.organizationId, program.organizationId))))
        .orderBy(asc(trainingModules.title));
      return published.filter((r) => r.publishedVersionId !== null).map((r) => ({ trainingId: r.trainingId }));
    }
    const rows = await this.database.client
      .select({ trainingId: awarenessProgramTrainings.trainingId, status: trainingModules.status, publishedVersionId: trainingModules.publishedVersionId, organizationId: trainingModules.organizationId })
      .from(awarenessProgramTrainings)
      .innerJoin(trainingModules, eq(trainingModules.id, awarenessProgramTrainings.trainingId))
      .where(eq(awarenessProgramTrainings.programId, program.id))
      .orderBy(asc(awarenessProgramTrainings.position));
    return rows
      .filter((r) => r.status === 'PUBLISHED' && r.publishedVersionId !== null && (r.organizationId === null || r.organizationId === program.organizationId))
      .map((r) => ({ trainingId: r.trainingId }));
  }

  /** Every assignment the audience has for the pool, read in chunks — one query per chunk, never one per person. */
  private async loadTrainingHistory(program: Program, employeeIds: string[], trainingIds: string[], now: Date) {
    const entries = new Map<string, HistoryEntry[]>();
    // Assignments handed out in the last 7 days by ANY program of the organisation: the weekly ceiling protects the person, not one program's count.
    const recentAcrossPrograms = new Map<string, number>();
    const lastByProgram = new Map<string, string>();
    const lastProgramAt = new Map<string, number>();
    const weekAgo = new Date(now.getTime() - 7 * 24 * 60 * 60 * 1000);
    const CHUNK = 500;
    const trainingIdSet = new Set(trainingIds);

    for (let i = 0; i < employeeIds.length; i += CHUNK) {
      const chunk = employeeIds.slice(i, i + CHUNK);
      const rows = await this.database.client
        .select({ employeeId: trainingAssignments.employeeId, trainingId: trainingAssignments.trainingId, status: trainingAssignments.status, score: trainingAssignments.score, completedAt: trainingAssignments.completedAt, programId: trainingAssignments.programId, createdAt: trainingAssignments.createdAt })
        .from(trainingAssignments)
        .where(and(eq(trainingAssignments.organizationId, program.organizationId), inArray(trainingAssignments.employeeId, chunk)));

      for (const row of rows) {
        if (trainingIdSet.has(row.trainingId)) entries.set(row.employeeId, [...(entries.get(row.employeeId) ?? []), { trainingId: row.trainingId, status: row.status, score: row.score, completedAt: row.completedAt }]);
        if (row.programId !== null && row.createdAt >= weekAgo) recentAcrossPrograms.set(row.employeeId, (recentAcrossPrograms.get(row.employeeId) ?? 0) + 1);
        if (row.programId !== program.id) continue;
        const at = row.createdAt.getTime();
        if (at > (lastProgramAt.get(row.employeeId) ?? -Infinity)) {
          lastProgramAt.set(row.employeeId, at);
          lastByProgram.set(row.employeeId, row.trainingId);
        }
      }
    }
    return { entries, recentAcrossPrograms, lastByProgram };
  }

  private async claimRun(programId: string, organizationId: string, scheduledAt: Date) {
    const [inserted] = await this.database.client
      .insert(awarenessProgramRuns)
      .values({ programId, organizationId, status: 'PENDING', scheduledAt, targetCount: 0 })
      // No target: either unique index refuses — the slot was already taken, or another run of this program is in flight.
      .onConflictDoNothing()
      .returning();
    return inserted ?? null;
  }

  private async hasNonTerminalRun(programId: string) {
    const rows = await this.database.client
      .select({ id: awarenessProgramRuns.id })
      .from(awarenessProgramRuns)
      .where(and(eq(awarenessProgramRuns.programId, programId), inArray(awarenessProgramRuns.status, ['PENDING', 'RUNNING'])));
    return rows.length > 0;
  }

  /** A PLANNED run is a proposal already waiting on a human — `excludeRunId` lets processRun ask
   * "is there some *other* pending proposal" without tripping over the very row it's updating. */
  private async hasPendingProposal(programId: string, excludeRunId?: string) {
    const rows = await this.database.client
      .select({ id: awarenessProgramRuns.id })
      .from(awarenessProgramRuns)
      .where(and(eq(awarenessProgramRuns.programId, programId), eq(awarenessProgramRuns.status, 'PLANNED')));
    return rows.some((row) => row.id !== excludeRunId);
  }

  /** A scheduled run that failed: nobody was there to see it. Whoever can activate programmes is told (once per programme until they handle it). Never throws. */
  private async alertRunFailed(program: Program, message: string) {
    try {
      await this.notifications.notifyUsersWithPermission(program.organizationId, 'programs.activate', {
        type: 'PROGRAM_RUN_FAILED',
        title: `Programme « ${program.name} » : l’exécution a échoué`,
        body: truncate(message, 200),
        link: `/programs/${program.id}`,
        groupKey: groupKeys.programFailed(program.id),
        regroupBody: '{count} exécutions échouées de suite. Dernière cause : ' + truncate(message, 140),
      });
    } catch (error) {
      this.logger.warn(`programme failure notification not sent (programme=${program.id}): ${(error as Error).message}`);
    }
  }

  private async finishRun(runId: string, status: 'COMPLETED' | 'SKIPPED' | 'FAILED' | 'CANCELLED', patch: Partial<typeof awarenessProgramRuns.$inferInsert>) {
    await this.database.client
      .update(awarenessProgramRuns)
      .set({ status, completedAt: new Date(), updatedAt: new Date(), ...patch })
      .where(eq(awarenessProgramRuns.id, runId));
  }

  /** The day of the month the program was meant to run on, so a monthly cadence started on the 31st returns to the 31st after a short month. */
  private anchorDayOf(program: Program): number | undefined {
    try { return extractDayInTimezone(program.startAt, safeTimeZone(program.timezone)); } catch { return undefined; }
  }

  /** `retestFollowUp: true` means this run's decision recommended verifying that the training
   * actually landed (see ProgramDecisionService's VERY_HIGH_CLICK_RATE / HIGH_CLICK_RATE branches)
   * — the next cycle then arrives on computeRetestFollowUpAt's fixed 14-day check, anchored to now,
   * instead of waiting out the program's regular WEEKLY/MONTHLY/QUARTERLY cadence anchored to the
   * slot that just ran. Every regular run still re-evaluates from scratch (a good result reverts to
   * the normal cadence on its own next pass), so this never permanently shortens a program's rhythm.
   * `manual: true` (a "Lancer maintenant"): only the last-run date moves — the calendar of scheduled slots is untouched. */
  private async advanceSchedule(program: Program, options: { retestFollowUp?: boolean; manual?: boolean } = {}) {
    if (options.manual) {
      await this.database.client.update(awarenessPrograms).set({ lastRunAt: new Date(), updatedAt: new Date() }).where(eq(awarenessPrograms.id, program.id));
      return;
    }
    const nextRunAt = options.retestFollowUp
      ? computeRetestFollowUpAt(new Date())
      : computeNextRunAt(program.nextRunAt ?? new Date(), program.frequency, program.timezone, program.runHour, this.anchorDayOf(program));
    await this.database.client.update(awarenessPrograms).set({ nextRunAt, lastRunAt: new Date(), updatedAt: new Date() }).where(eq(awarenessPrograms.id, program.id));
  }

  private async rescheduleRetry(program: Program, minutes = 15) {
    const nextRunAt = computeRetryAt(new Date(), minutes);
    await this.database.client.update(awarenessPrograms).set({ nextRunAt, updatedAt: new Date() }).where(eq(awarenessPrograms.id, program.id));
  }

  /** A slot that cannot run because something is already waiting (a proposal, a campaign in flight). The first such skip is recorded; the
   * same skip repeating just counts on that record instead of adding a line every time — a program left waiting for days used to add a "Ignorée"
   * line and an audit event every 15 minutes. A manual launch never reschedules anything. */
  private async recordSkip(program: Program, run: ProgramRun, reasonCode: string, reason: string, retryMinutes: number, options: { manual?: boolean } = {}) {
    const [previous] = await this.database.client
      .select()
      .from(awarenessProgramRuns)
      .where(and(eq(awarenessProgramRuns.programId, program.id), ne(awarenessProgramRuns.id, run.id), lt(awarenessProgramRuns.scheduledAt, run.scheduledAt)))
      .orderBy(desc(awarenessProgramRuns.scheduledAt))
      .limit(1);
    const previousCode = (previous?.decisionContext as { reasonCode?: string } | null)?.reasonCode;
    if (previous && previous.status === 'SKIPPED' && previousCode === reasonCode) {
      const summary = (previous.resultSummary ?? {}) as { repeats?: number };
      await this.database.client.update(awarenessProgramRuns).set({ resultSummary: { ...summary, repeats: (summary.repeats ?? 1) + 1, lastSeenAt: new Date().toISOString() }, updatedAt: new Date() }).where(eq(awarenessProgramRuns.id, previous.id));
      await this.database.client.delete(awarenessProgramRuns).where(eq(awarenessProgramRuns.id, run.id));
    } else {
      await this.finishRun(run.id, 'SKIPPED', { decisionContext: { reasonCode, reason }, resultSummary: { repeats: 1 } });
      await this.recordEvent(program, run, 'AutomaticCampaignSkipped', { reason: reasonCode.toLowerCase() });
    }
    if (!options.manual) await this.rescheduleRetry(program, retryMinutes);
  }

  // --- self-healing ------------------------------------------------------------------------------------------------------------------

  /** A run left PENDING or RUNNING by a process that stopped under it would otherwise block its program for good (the slot is taken, "Lancer
   * maintenant" is refused). It is closed as FAILED, the schedule moves on if the run was the program's own slot, and whoever manages programs is told. */
  async recoverStaleRuns(now = new Date()) {
    const cutoff = new Date(now.getTime() - STALE_RUN_MINUTES * 60_000);
    const stale = await this.database.client
      .update(awarenessProgramRuns)
      .set({ status: 'FAILED', completedAt: now, updatedAt: now, errorMessage: 'Exécution interrompue avant la fin (arrêt du service). Les formations déjà assignées sont conservées ; le programme reprend au prochain cycle.' })
      .where(and(inArray(awarenessProgramRuns.status, ['PENDING', 'RUNNING']), lt(awarenessProgramRuns.updatedAt, cutoff)))
      .returning();
    for (const run of stale) {
      const [program] = await this.database.client.select().from(awarenessPrograms).where(eq(awarenessPrograms.id, run.programId));
      if (!program) continue;
      try {
        if (program.status === 'ACTIVE' && program.nextRunAt && program.nextRunAt.getTime() <= run.scheduledAt.getTime()) await this.advanceSchedule(program);
        await this.alertRunFailed(program, 'L’exécution a été interrompue avant la fin (arrêt du service). Vérifiez les formations assignées dans l’historique ; le programme reprend au prochain cycle.');
        await this.recordEvent(program, run, 'PROGRAM_RUN_FAILED', { reason: 'interrupted' });
      } catch (error) {
        this.logger.warn(`stale run ${run.id} recovery follow-up failed: ${(error as Error).message}`);
      }
    }
    return stale.length;
  }

  /** A proposal nobody handled: a reminder after PROPOSAL_REMINDER_DAYS, then withdrawn after PROPOSAL_EXPIRY_DAYS rather than sent on stale information. */
  async handleStaleProposals(now = new Date()) {
    const rows = await this.database.client
      .select({ run: awarenessProgramRuns, program: awarenessPrograms })
      .from(awarenessProgramRuns)
      .innerJoin(awarenessPrograms, eq(awarenessPrograms.id, awarenessProgramRuns.programId))
      .innerJoin(organizations, eq(organizations.id, awarenessPrograms.organizationId))
      .where(and(eq(awarenessProgramRuns.status, 'PLANNED'), eq(organizations.isActive, true)));
    let reminded = 0;
    let expired = 0;
    for (const { run, program } of rows) {
      const ageDays = (now.getTime() - run.createdAt.getTime()) / 86_400_000;
      const context = (run.decisionContext ?? {}) as Record<string, unknown>;
      try {
        if (ageDays >= PROPOSAL_EXPIRY_DAYS || program.status === 'ARCHIVED') {
          const [closed] = await this.database.client
            .update(awarenessProgramRuns)
            .set({ status: 'CANCELLED', completedAt: now, updatedAt: now, decisionContext: { ...context, reasonCode: program.status === 'ARCHIVED' ? 'PROGRAM_ARCHIVED' : 'PROPOSAL_EXPIRED', reason: program.status === 'ARCHIVED' ? 'Le programme a été archivé : la proposition a été retirée.' : `La proposition n’a pas été traitée en ${PROPOSAL_EXPIRY_DAYS} jours : elle a été retirée plutôt qu’envoyée sur des informations périmées.` } })
            .where(and(eq(awarenessProgramRuns.id, run.id), eq(awarenessProgramRuns.status, 'PLANNED')))
            .returning({ id: awarenessProgramRuns.id });
          if (!closed) continue;
          expired += 1;
          await this.recordEvent(program, run, 'PROGRAM_RUN_EXPIRED', { ageDays: Math.floor(ageDays) });
          if (program.status !== 'ARCHIVED') {
            await this.notifications.notifyUsersWithPermission(program.organizationId, 'programs.activate', {
              type: 'PROGRAM_APPROVAL_NEEDED',
              title: `Proposition retirée — ${program.name}`,
              body: `Elle attendait votre décision depuis ${PROPOSAL_EXPIRY_DAYS} jours. Le prochain cycle en proposera une nouvelle.`,
              link: `/programs/${program.id}`,
              groupKey: groupKeys.programProposalStale(program.id),
              regroupBody: '{count} propositions ont été retirées faute de réponse.',
            });
          }
        } else if (ageDays >= PROPOSAL_REMINDER_DAYS && !context.reminderSentAt) {
          const [marked] = await this.database.client
            .update(awarenessProgramRuns)
            .set({ decisionContext: { ...context, reminderSentAt: now.toISOString() } })
            .where(and(eq(awarenessProgramRuns.id, run.id), eq(awarenessProgramRuns.status, 'PLANNED')))
            .returning({ id: awarenessProgramRuns.id });
          if (!marked) continue;
          reminded += 1;
          await this.notifications.notifyUsersWithPermission(program.organizationId, 'programs.activate', {
            type: 'PROGRAM_APPROVAL_NEEDED',
            title: `Rappel : proposition en attente — ${program.name}`,
            body: `Elle attend votre décision depuis ${Math.floor(ageDays)} jours et sera retirée au bout de ${PROPOSAL_EXPIRY_DAYS} jours.`,
            link: `/programs/${program.id}`,
            groupKey: groupKeys.programProposalStale(program.id),
            regroupBody: '{count} propositions attendent toujours votre décision.',
          });
        }
      } catch (error) {
        this.logger.warn(`stale proposal ${run.id} handling failed: ${(error as Error).message}`);
      }
    }
    return { reminded, expired };
  }

  /** The skipped lines older than three months carry no decision anyone will look at again: removed once a day. */
  async purgeOldSkippedRuns(now = new Date()) {
    const cutoff = new Date(now.getTime() - 90 * 86_400_000);
    const removed = await this.database.client.delete(awarenessProgramRuns).where(and(eq(awarenessProgramRuns.status, 'SKIPPED'), lt(awarenessProgramRuns.scheduledAt, cutoff))).returning({ id: awarenessProgramRuns.id });
    return removed.length;
  }

  /** Once per assignment: whoever manages a program is told how many people are past their due date, so a deadline is more than a date on a screen. */
  async notifyOverdue(now = new Date()) {
    const rows = await this.database.client
      .select({ id: trainingAssignments.id, programId: trainingAssignments.programId, organizationId: trainingAssignments.organizationId })
      .from(trainingAssignments)
      .innerJoin(awarenessPrograms, eq(awarenessPrograms.id, trainingAssignments.programId))
      .innerJoin(employees, eq(employees.id, trainingAssignments.employeeId))
      .innerJoin(organizations, eq(organizations.id, trainingAssignments.organizationId))
      .where(and(
        isNotNull(trainingAssignments.dueAt), lt(trainingAssignments.dueAt, now), isNull(trainingAssignments.overdueNotifiedAt),
        inArray(trainingAssignments.status, ['ASSIGNED', 'IN_PROGRESS', 'RETAKE_REQUIRED']),
        eq(employees.status, 'ACTIVE'), isNull(employees.deletedAt), ne(awarenessPrograms.status, 'ARCHIVED'), eq(organizations.isActive, true),
      ))
      .limit(2000);
    const byProgram = new Map<string, { organizationId: string; ids: string[] }>();
    for (const row of rows) {
      if (!row.programId) continue;
      const entry = byProgram.get(row.programId) ?? { organizationId: row.organizationId, ids: [] };
      entry.ids.push(row.id);
      byProgram.set(row.programId, entry);
    }
    let notified = 0;
    for (const [programId, entry] of byProgram) {
      try {
        // Claimed before telling anyone: the same assignment is never announced twice, even if two instances run this at once.
        const claimed = await this.database.client.update(trainingAssignments).set({ overdueNotifiedAt: now }).where(and(inArray(trainingAssignments.id, entry.ids), isNull(trainingAssignments.overdueNotifiedAt))).returning({ id: trainingAssignments.id });
        if (claimed.length === 0) continue;
        const [program] = await this.database.client.select({ name: awarenessPrograms.name }).from(awarenessPrograms).where(eq(awarenessPrograms.id, programId));
        await this.notifications.notifyUsersWithPermission(entry.organizationId, 'programs.activate', {
          type: 'PROGRAM_APPROVAL_NEEDED',
          title: `${claimed.length} personne${claimed.length > 1 ? 's' : ''} en retard — ${program?.name ?? 'programme'}`,
          body: 'La date limite est dépassée. Relancez-les ou prolongez l’échéance depuis le rapport de formation.',
          link: `/programs/${programId}`,
          groupKey: groupKeys.programOverdue(programId),
          regroupBody: '{count} annonces de retard sur ce programme.',
        });
        notified += claimed.length;
      } catch (error) {
        this.logger.warn(`overdue notification for program ${programId} failed: ${(error as Error).message}`);
      }
    }
    return notified;
  }

  private async recordEvent(program: Program, run: ProgramRun, action: string, metadata: Record<string, unknown>) {
    await this.audit.record({
      organizationId: program.organizationId,
      actorEmail: 'system@phishaware',
      action,
      resourceType: 'awareness_program',
      resourceId: program.id,
      metadata: { runId: run.id, ...metadata },
    });
  }
}
