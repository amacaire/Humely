import { ConflictException, Injectable, Logger } from '@nestjs/common';
import { randomInt } from 'crypto';
import { and, asc, eq, inArray, isNull, or } from 'drizzle-orm';
import { DatabaseService } from '../db/database.service';
import { awarenessProgramRuns, awarenessPrograms, awarenessProgramTrainings, campaigns, trainingAssignments, trainingModules } from '../db/schema';
import { CourseLearningService } from '../training/course-learning.service';
import { decideTraining, type HistoryEntry } from './training-selection';
import { ModulesService } from '../modules/modules.service';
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
import { computeNextRunAt, computeRetestFollowUpAt, computeRetryAt } from './scheduling';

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
    const claimed = await this.claimRun(program.id, program.organizationId, program.nextRunAt);
    if (!claimed) return;
    await this.processRun(program, claimed);
  }

  /** The "[Lancer maintenant]" action — same pipeline as a scheduled run, same guards, just with
   * scheduledAt = now instead of the program's regular slot. */
  async runNow(organizationId: string, programId: string) {
    const program = await this.programsService.findOrThrow(organizationId, programId);
    await this.modules.assertEnabled(organizationId, program.kind === 'TRAINING' ? 'TRAINING' : 'SIMULATOR');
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
    await this.processRun(program, claimed);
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
    if (program.kind === 'TRAINING') return this.approveTrainingRun(program, run);
    if (await this.programsService.hasCampaignInFlight(organizationId, programId)) {
      throw new ConflictException('Une campagne générée par ce programme est déjà en cours.');
    }

    const decisionContext = (run.decisionContext ?? {}) as Record<string, unknown>;
    const audience = await this.programsService.resolveAudience(organizationId, program);
    if (audience.length === 0) {
      await this.finishRun(run.id, 'SKIPPED', { decisionContext: { ...decisionContext, reasonCode: 'NO_EMPLOYEES' } });
      throw new AppException('NO_EMPLOYEES', "Plus aucun employé dans l'audience ciblée : la proposition a été annulée.");
    }

    const scenario = { id: decisionContext.scenarioId as string, name: (decisionContext.scenarioName as string) ?? 'Scénario' };
    const training = decisionContext.trainingId ? { id: decisionContext.trainingId as string, title: (decisionContext.trainingTitle as string) ?? 'Formation' } : null;

    await this.launchDecidedCampaign(program, run, scenario, training, audience, decisionContext);
    return this.programsService.getRun(organizationId, programId, runId);
  }

  async dismissRun(organizationId: string, programId: string, runId: string) {
    await this.programsService.findOrThrow(organizationId, programId);
    const run = await this.programsService.getRun(organizationId, programId, runId);
    if (run.status !== 'PLANNED') {
      throw new ConflictException('Cette proposition ne peut plus être écartée.');
    }
    await this.finishRun(run.id, 'CANCELLED', {});
    return { id: run.id, cancelled: true };
  }

  // ---------------------------------------------------------------------------------------------

  private async processRun(program: Program, run: ProgramRun) {
    await this.database.client.update(awarenessProgramRuns).set({ status: 'RUNNING', startedAt: new Date(), updatedAt: new Date() }).where(eq(awarenessProgramRuns.id, run.id));

    try {
      if (program.kind === 'TRAINING') {
        await this.processTrainingRun(program, run);
        return;
      }

      if (await this.programsService.hasCampaignInFlight(program.organizationId, program.id)) {
        await this.finishRun(run.id, 'SKIPPED', { decisionContext: { reasonCode: 'CAMPAIGN_ALREADY_RUNNING', reason: 'Une campagne de ce programme est déjà en cours ; nouvelle tentative rapprochée.' } });
        await this.rescheduleRetry(program);
        await this.recordEvent(program, run, 'AutomaticCampaignSkipped', { reason: 'campaign_in_flight' });
        return;
      }

      // A MANUAL_APPROVAL program can have a proposal sitting unapproved when the next cadence
      // slot comes due — without this check that would silently pile up a second "Prochaine
      // campagne" proposal instead of waiting for the client to act on the first one.
      if (await this.hasPendingProposal(program.id, run.id)) {
        await this.finishRun(run.id, 'SKIPPED', { decisionContext: { reasonCode: 'PROPOSAL_PENDING', reason: "Une proposition de campagne est déjà en attente d'approbation pour ce programme." } });
        await this.rescheduleRetry(program);
        await this.recordEvent(program, run, 'AutomaticCampaignSkipped', { reason: 'proposal_pending' });
        return;
      }

      const audience = await this.programsService.resolveAudience(program.organizationId, program);
      if (audience.length === 0) {
        await this.finishRun(run.id, 'SKIPPED', { decisionContext: { reasonCode: 'NO_EMPLOYEES', reason: "Aucun employé dans l'audience ciblée : aucune campagne générée pour ce cycle." } });
        await this.advanceSchedule(program);
        await this.recordEvent(program, run, 'AutomaticCampaignSkipped', { reason: 'no_employees' });
        return;
      }

      const material = await this.buildDecisionMaterial(program.organizationId, program);
      if (material.scenarios.length === 0) {
        await this.finishRun(run.id, 'FAILED', { errorMessage: 'Aucun scénario disponible.', decisionContext: { reasonCode: 'NO_SCENARIO_AVAILABLE' } });
        await this.alertRunFailed(program, 'Aucun scénario n’est disponible pour ce programme : choisissez-en un pour que les prochaines campagnes partent.');
        await this.advanceSchedule(program);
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
        await this.advanceSchedule(program, { retestFollowUp: difficultyDecision.recommendRetest });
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
      await this.advanceSchedule(program, { retestFollowUp: difficultyDecision.recommendRetest });
    } catch (error) {
      const message = error instanceof Error ? error.message : 'Erreur inconnue';
      this.logger.error(`Program run ${run.id} failed: ${message}`, error instanceof Error ? error.stack : undefined);
      await this.finishRun(run.id, 'FAILED', { errorMessage: message });
      await this.alertRunFailed(program, message);
      await this.advanceSchedule(program);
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

    const { result } = await this.campaignQueue.launchCampaign(program.organizationId, campaign.id);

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

  /** A locked product stops its programs at the next due slot: nothing is claimed, so unlocking resumes the normal cadence. */
  private async isModuleLocked(program: Program) {
    try {
      await this.modules.assertEnabled(program.organizationId, program.kind === 'TRAINING' ? 'TRAINING' : 'SIMULATOR');
      return false;
    } catch {
      return true;
    }
  }

  /** One cycle of a TRAINING program: no phishing campaign. Each person in the audience gets at most one course from the
   * program's pool, chosen by training-selection.ts from their own history, sent through the ordinary course invitation. */
  private async processTrainingRun(program: Program, run: ProgramRun) {
    // Same rule as a simulation program: one proposal at a time — the next slot waits for the person to decide on the first.
    if (program.mode === 'MANUAL_APPROVAL' && await this.hasPendingProposal(program.id, run.id)) {
      await this.finishRun(run.id, 'SKIPPED', { decisionContext: { reasonCode: 'PROPOSAL_PENDING', reason: "Une proposition de formations est déjà en attente d'approbation pour ce programme." } });
      await this.rescheduleRetry(program);
      await this.recordEvent(program, run, 'AutomaticCampaignSkipped', { reason: 'proposal_pending' });
      return;
    }
    const pool = await this.trainingPool(program);
    if (pool.length === 0) {
      await this.finishRun(run.id, 'SKIPPED', { decisionContext: { reasonCode: 'NO_COURSE_AVAILABLE', reason: 'Aucune formation publiée dans ce programme : rien à envoyer pour ce cycle.' } });
      await this.advanceSchedule(program);
      await this.recordEvent(program, run, 'AutomaticCampaignSkipped', { reason: 'no_course_available' });
      return;
    }

    const audience = await this.programsService.resolveAudience(program.organizationId, program);
    if (audience.length === 0) {
      await this.finishRun(run.id, 'SKIPPED', { decisionContext: { reasonCode: 'NO_EMPLOYEES', reason: "Aucun employé dans l'audience ciblée : aucune formation envoyée pour ce cycle." } });
      await this.advanceSchedule(program);
      await this.recordEvent(program, run, 'AutomaticCampaignSkipped', { reason: 'no_employees' });
      return;
    }

    const now = new Date();
    const history = await this.loadTrainingHistory(program, audience.map((e) => e.id), pool.map((c) => c.trainingId), now);
    const reasonCounts: Record<string, number> = {};
    const byTraining = new Map<string, string[]>();
    for (const person of audience) {
      const decision = decideTraining({
        pool,
        history: history.entries.get(person.id) ?? [],
        strategy: program.selectionStrategy,
        cooldownDays: program.cooldownDays,
        weeklyCap: program.weeklyCap,
        assignmentsInLast7Days: history.recentByProgram.get(person.id) ?? 0,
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
            reasonCounts, strategy: program.selectionStrategy, poolSize: pool.length, audienceCount: audience.length,
            plan: plan.map((item) => ({ ...item, title: titleOf.get(item.trainingId) ?? null })),
            trainingTitle,
            reasonCode: 'TRAINING_CYCLE_PROPOSED',
            reason: `${planned} personne${planned > 1 ? 's' : ''} sur ${audience.length} recevrai${planned > 1 ? 'ent' : 't'} une formation (${plan.map((item) => titleOf.get(item.trainingId) ?? 'formation').join(', ')}).`,
          },
          updatedAt: new Date(),
        })
        .where(eq(awarenessProgramRuns.id, run.id));
      await this.advanceSchedule(program);
      await this.recordEvent(program, run, 'TrainingProgramRunProposed', { planned, audienceCount: audience.length });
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
      decisionContext: { reasonCounts, strategy: program.selectionStrategy, poolSize: pool.length, audienceCount: audience.length },
      resultSummary: { created, notAssigned: audience.length - created },
    });
    await this.advanceSchedule(program);
    await this.recordEvent(program, run, 'TrainingProgramRunCompleted', { created, audienceCount: audience.length });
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
      .returning({ id: awarenessProgramRuns.id });
    if (!claimed) throw new ConflictException('Cette proposition ne peut plus être approuvée.');

    const context = (run.decisionContext ?? {}) as Record<string, unknown>;
    const plan = Array.isArray(context.plan) ? (context.plan as Array<{ trainingId: string; employeeIds: string[] }>) : [];
    const planned = plan.reduce((sum, item) => sum + item.employeeIds.length, 0);
    try {
      const now = new Date();
      const dueAt = program.deadlineDays ? new Date(now.getTime() + program.deadlineDays * 24 * 60 * 60 * 1000) : null;
      let created = 0;
      for (const item of plan) {
        const result = await this.courseLearning.assignForProgram(program.organizationId, program.id, run.scheduledAt.toISOString(), item.trainingId, item.employeeIds, dueAt);
        created += result.created;
      }
      await this.finishRun(run.id, 'COMPLETED', { targetCount: created, resultSummary: { created, notAssigned: planned - created } });
      await this.recordEvent(program, run, 'TrainingProgramRunApproved', { created, planned });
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
    const audience = await this.programsService.resolveAudience(program.organizationId, program);
    if (pool.length === 0 || audience.length === 0) {
      return { nextRunAt: program.nextRunAt, kind: 'TRAINING' as const, blocked: true, reasonCode: pool.length === 0 ? 'NO_COURSE_AVAILABLE' : 'NO_EMPLOYEES', audienceCount: audience.length, willAssign: 0, byTraining: [], reasonCounts: {} };
    }
    const now = new Date();
    const history = await this.loadTrainingHistory(program, audience.map((e) => e.id), pool.map((c) => c.trainingId), now);
    const reasonCounts: Record<string, number> = {};
    const perTraining = new Map<string, string[]>();
    for (const person of audience) {
      const decision = decideTraining({
        pool,
        history: history.entries.get(person.id) ?? [],
        strategy: program.selectionStrategy,
        cooldownDays: program.cooldownDays,
        weeklyCap: program.weeklyCap,
        assignmentsInLast7Days: history.recentByProgram.get(person.id) ?? 0,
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
    return { nextRunAt: program.nextRunAt, kind: 'TRAINING' as const, blocked: false, reasonCode: null, audienceCount: audience.length, willAssign, byTraining, reasonCounts };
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
    const recentByProgram = new Map<string, number>();
    const lastByProgram = new Map<string, string>();
    const lastProgramAt = new Map<string, number>();
    const weekAgo = new Date(now.getTime() - 7 * 24 * 60 * 60 * 1000);
    const CHUNK = 500;

    for (let i = 0; i < employeeIds.length; i += CHUNK) {
      const chunk = employeeIds.slice(i, i + CHUNK);
      const rows = await this.database.client
        .select({ employeeId: trainingAssignments.employeeId, trainingId: trainingAssignments.trainingId, status: trainingAssignments.status, score: trainingAssignments.score, completedAt: trainingAssignments.completedAt, programId: trainingAssignments.programId, createdAt: trainingAssignments.createdAt })
        .from(trainingAssignments)
        .where(and(eq(trainingAssignments.organizationId, program.organizationId), inArray(trainingAssignments.employeeId, chunk), inArray(trainingAssignments.trainingId, trainingIds)));

      for (const row of rows) {
        entries.set(row.employeeId, [...(entries.get(row.employeeId) ?? []), { trainingId: row.trainingId, status: row.status, score: row.score, completedAt: row.completedAt }]);
        if (row.programId !== program.id) continue;
        if (row.createdAt >= weekAgo) recentByProgram.set(row.employeeId, (recentByProgram.get(row.employeeId) ?? 0) + 1);
        const at = row.createdAt.getTime();
        if (at > (lastProgramAt.get(row.employeeId) ?? -Infinity)) {
          lastProgramAt.set(row.employeeId, at);
          lastByProgram.set(row.employeeId, row.trainingId);
        }
      }
    }
    return { entries, recentByProgram, lastByProgram };
  }

  private async claimRun(programId: string, organizationId: string, scheduledAt: Date) {
    const [inserted] = await this.database.client
      .insert(awarenessProgramRuns)
      .values({ programId, organizationId, status: 'PENDING', scheduledAt, targetCount: 0 })
      .onConflictDoNothing({ target: [awarenessProgramRuns.programId, awarenessProgramRuns.scheduledAt] })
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

  /** `retestFollowUp: true` means this run's decision recommended verifying that the training
   * actually landed (see ProgramDecisionService's VERY_HIGH_CLICK_RATE / HIGH_CLICK_RATE branches)
   * — the next cycle then arrives on computeRetestFollowUpAt's fixed 14-day check, anchored to now,
   * instead of waiting out the program's regular WEEKLY/MONTHLY/QUARTERLY cadence anchored to the
   * slot that just ran. Every regular run still re-evaluates from scratch (a good result reverts to
   * the normal cadence on its own next pass), so this never permanently shortens a program's rhythm. */
  private async advanceSchedule(program: Program, options: { retestFollowUp?: boolean } = {}) {
    const nextRunAt = options.retestFollowUp
      ? computeRetestFollowUpAt(new Date())
      : computeNextRunAt(program.nextRunAt ?? new Date(), program.frequency, program.timezone, program.runHour);
    await this.database.client.update(awarenessPrograms).set({ nextRunAt, lastRunAt: new Date(), updatedAt: new Date() }).where(eq(awarenessPrograms.id, program.id));
  }

  private async rescheduleRetry(program: Program) {
    const nextRunAt = computeRetryAt(new Date());
    await this.database.client.update(awarenessPrograms).set({ nextRunAt, updatedAt: new Date() }).where(eq(awarenessPrograms.id, program.id));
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
