import { BrandingService } from '../organizations/branding.service';
import { sanitizeContacts } from '../organizations/contacts';
import { BadRequestException, GoneException, Injectable, NotFoundException } from '@nestjs/common';
import { and, count, eq, inArray, isNotNull, ne, or, sql } from 'drizzle-orm';
import { DatabaseService } from '../db/database.service';
import {
  campaignEvents,
  campaignRecipients,
  campaigns,
  emailTemplates,
  employees,
  learningEvents,
  learningSessions,
  organizations,
  scenarios,
  scenarioVersions,
  trainingModules,
  trainingVersions,
} from '../db/schema';
import { hashToken } from '../common/tokens';
import type { EmailTemplateSnapshot } from '../campaigns/template-snapshot';
import { resolveCampaignEmail } from '../campaigns/resolve-email';
import { buildReplayHtml } from './replay-html';
import { formatCampaignDate } from '../common/template-renderer';
import { CacheService } from '../common/cache.service';
import { EmployeePortalService } from '../employees/employee-portal.service';
import { GamificationService } from '../gamification/gamification.service';
import { RiskQueueService } from '../risk/risk-queue.service';
import { TrainingService } from '../training/training.service';
import { questionsOf } from '../training/course-scoring';
import type { CourseDocument } from '../training/course-content';
import {
  buildTeachableMoment,
  dominantFlagType,
  gradeAnswer,
  isLearningComplete,
  isTokenExpired,
  pathFromFacts,
  recurringTypes,
  requiredFlagsToExplore,
  sanitizeEventMetadata,
  sanitizeLearningSettings,
  validateTeachableMoment,
  type CuratedContent,
  type FlagType,
  type LearningEventType,
  type LearningPath,
  type LearningState,
  type Locale,
  type OrgLearningSettings,
  type ScenarioInput,
  type BehaviourFact,
  type StrengthMeasure,
} from './engine';

const DEFAULT_TTL_DAYS = 180;

/** Events a browser may report. The rest (viewed, quiz answered/completed, learning completed) are server-decided. */
export const CLIENT_EVENT_TYPES = ['TEACHABLE_MOMENT_STARTED', 'RED_FLAG_VIEWED', 'RED_FLAG_EXPLORED', 'SPOT_COMPLETED', 'QUIZ_STARTED'] as const;
export type ClientEventType = (typeof CLIENT_EVENT_TYPES)[number];

/** The course recommended on /s/:token (see LearningService.assignedTraining). The link to it is a redirect resolved at click time, never part of this object. */
export type AssignedTraining = {
  title: string;
  description: string | null;
  category: string | null;
  thumbnailUrl: string | null;
  durationMinutes: number | null;
  difficulty: 'BEGINNER' | 'INTERMEDIATE' | 'ADVANCED' | null;
  objectives: string[];
  questionCount: number;
  status: 'ASSIGNED' | 'IN_PROGRESS' | 'COMPLETED';
};

const EMPTY_STATE: LearningState = { revealViewed: false, started: false, flagsExplored: [], answers: {} };

function readState(raw: unknown): LearningState {
  const value = (raw && typeof raw === 'object' ? raw : {}) as Partial<LearningState>;
  return {
    revealViewed: value.revealViewed === true,
    started: value.started === true,
    flagsExplored: Array.isArray(value.flagsExplored) ? value.flagsExplored.filter((x): x is string => typeof x === 'string') : [],
    answers: value.answers && typeof value.answers === 'object' ? (value.answers as LearningState['answers']) : {},
    spot: value.spot,
  };
}

function toLocale(value: unknown): Locale | null {
  return value === 'fr' || value === 'en' ? value : null;
}

@Injectable()
export class LearningService {
  constructor(
    private readonly database: DatabaseService,
    private readonly cache: CacheService,
    private readonly riskQueue: RiskQueueService,
    private readonly gamification: GamificationService,
    private readonly training: TrainingService,
    private readonly portal: EmployeePortalService,
    private readonly branding: BrandingService,
  ) {}

  // ---------------------------------------------------------------------------------------------
  // Context resolution
  // ---------------------------------------------------------------------------------------------

  private fail(code: 'INVALID' | 'EXPIRED'): never {
    throw new GoneException({
      statusCode: 410,
      code,
      message: code === 'EXPIRED' ? 'Ce lien d’apprentissage a expiré.' : 'Ce lien d’apprentissage n’est plus valide.',
    });
  }

  private async resolve(rawToken: string) {
    if (typeof rawToken !== 'string' || rawToken.length < 8 || rawToken.length > 200) this.fail('INVALID');
    const [row] = await this.database.client
      .select({ recipient: campaignRecipients, campaign: campaigns, employee: employees, organization: organizations, version: scenarioVersions, emailTemplate: emailTemplates })
      .from(campaignRecipients)
      .innerJoin(campaigns, eq(campaigns.id, campaignRecipients.campaignId))
      .innerJoin(employees, eq(employees.id, campaignRecipients.employeeId))
      .innerJoin(organizations, eq(organizations.id, campaigns.organizationId))
      .leftJoin(scenarioVersions, eq(scenarioVersions.id, campaigns.scenarioVersionId))
      .leftJoin(emailTemplates, eq(emailTemplates.id, campaigns.emailTemplateId))
      .where(eq(campaignRecipients.trackingTokenHash, hashToken(rawToken)));

    // Same answer for "unknown", "erased person", "inactive organisation" and "not started campaign": nothing to learn from the error.
    if (!row || !row.organization.isActive || row.employee.deletedAt || row.campaign.status === 'DRAFT') this.fail('INVALID');

    const ttl = Number(process.env.LEARNING_TOKEN_TTL_DAYS ?? DEFAULT_TTL_DAYS);
    const reference = row.campaign.startedAt ?? row.recipient.sentAt ?? row.recipient.createdAt;
    if (isTokenExpired(reference, new Date(), Number.isFinite(ttl) ? ttl : DEFAULT_TTL_DAYS)) this.fail('EXPIRED');
    return row;
  }

  /** What the person really did, in order (engine/path.ts): a report counts as a detection only when it came first. An
   * interaction set aside as late still tells what the person did; one set aside as a scanner's tells nothing about them. */
  private async derivePath(recipientId: string): Promise<{ path: LearningPath; reportedAfter: boolean }> {
    const rows = await this.database.client
      .select({ type: campaignEvents.eventType, metadata: campaignEvents.metadata, at: campaignEvents.occurredAt })
      .from(campaignEvents)
      .where(and(eq(campaignEvents.campaignRecipientId, recipientId), inArray(campaignEvents.eventType, ['REPORTED', 'FORM_SUBMITTED', 'CLICKED', 'VISITED', 'EXCLUDED_INTERACTION'])));
    const behaviour = new Set(['REPORTED', 'FORM_SUBMITTED', 'CLICKED', 'VISITED']);
    const facts: BehaviourFact[] = [];
    for (const row of rows) {
      const meta = (row.metadata ?? {}) as { kind?: string; reason?: string };
      const type = row.type === 'EXCLUDED_INTERACTION' ? (meta.reason === 'late' ? meta.kind : undefined) : row.type;
      if (type && behaviour.has(type)) facts.push({ type: type as BehaviourFact['type'], at: row.at });
    }
    return pathFromFacts(facts);
  }

  /** What the simulated page measured for this person: nothing, or a strength level kept anonymously or on their record. */
  private strengthOf(recipient: { strengthRecordedAt: Date | null; passwordStrengthLevel: string | null }): StrengthMeasure {
    if (!recipient.strengthRecordedAt) return 'none';
    return recipient.passwordStrengthLevel ? 'identified' : 'anonymous';
  }

  /** The message the campaign really sent: the same rule as the delivery (campaigns/resolve-email.ts), never a second reading of the data. */
  private sentEmail(row: Awaited<ReturnType<LearningService['resolve']>>) {
    return resolveCampaignEmail({
      scenarioVersion: row.version,
      snapshot: row.campaign.emailTemplateId ? (row.campaign.emailTemplateSnapshot as EmailTemplateSnapshot | null) : null,
      liveTemplate: row.emailTemplate,
    });
  }

  private scenarioInput(row: Awaited<ReturnType<LearningService['resolve']>>): { input: ScenarioInput; language: Locale | null } {
    const hasLandingPage = Boolean(row.campaign.landingPageTemplateId);
    const sent = this.sentEmail(row);
    if (row.version) {
      const authorRedFlags = Array.isArray(row.version.redFlags) ? (row.version.redFlags as unknown[]).filter((x): x is string => typeof x === 'string') : [];
      return {
        input: { hasScenario: true, name: row.version.name, category: row.version.category, difficulty: row.version.difficulty, senderName: row.version.senderName, senderEmail: row.version.senderEmail, subject: sent?.subject ?? row.version.subject, bodyHtml: sent?.bodyHtml ?? row.version.bodyHtml, authorRedFlags, hasLandingPage },
        language: null,
      };
    }
    if (row.emailTemplate) {
      // A custom e-mail template has no sender/category/difficulty of its own: none is made up.
      return { input: { hasScenario: true, subject: sent?.subject ?? row.emailTemplate.subject, bodyHtml: sent?.bodyHtml ?? row.emailTemplate.body, authorRedFlags: [], hasLandingPage }, language: toLocale(row.emailTemplate.language) };
    }
    return { input: { hasScenario: false, hasLandingPage }, language: null };
  }

  /** The person's other learning sessions: the recurring weak spots (adaptive ordering), and whether they have been here before. */
  private async previousSessions(organizationId: string, employeeId: string, exceptRecipientId: string): Promise<{ types: FlagType[]; returning: boolean }> {
    const rows = await this.database.client
      .select({ type: learningSessions.dominantFlagType })
      .from(learningSessions)
      .where(and(eq(learningSessions.organizationId, organizationId), eq(learningSessions.employeeId, employeeId), ne(learningSessions.recipientId, exceptRecipientId), isNotNull(learningSessions.startedAt)));
    return { types: recurringTypes(rows.map((r) => (r.type as FlagType | null) ?? null)), returning: rows.length > 0 };
  }

  private async build(row: Awaited<ReturnType<LearningService['resolve']>>, locale: Locale, path: LearningPath, reportedAfter = false) {
    const { input } = this.scenarioInput(row);
    const sentAt = row.recipient.sentAt ?? row.campaign.startedAt ?? row.recipient.createdAt;
    const settings = sanitizeLearningSettings(row.organization.learningSettings).settings;
    const previous = await this.previousSessions(row.organization.id, row.employee.id, row.recipient.id);
    const built = buildTeachableMoment({
      scenario: input,
      path,
      locale,
      organizationName: row.organization.name,
      firstName: row.employee.firstName,
      lastName: row.employee.lastName,
      campaignName: row.campaign.name,
      campaignDate: formatCampaignDate(sentAt),
      curated: (row.version?.library as { teachable?: CuratedContent } | null)?.teachable ?? null,
      settings,
      securityContact: sanitizeContacts(row.organization.contacts).securityContact ?? null,
      previousDominantTypes: previous.types,
      returning: previous.returning,
      reportedAfterFailure: reportedAfter,
      strength: this.strengthOf(row.recipient),
    });
    // The organisation's logo next to its name in the page header (Paramètres → Général).
    const { logoUrl } = await this.branding.publicBranding(row.organization.id);
    // The message as it was received, in its real layout (the engine itself only ever reads its text).
    const sent = this.sentEmail(row);
    const html = built.moment.scenario.present && sent
      ? buildReplayHtml(sent, { firstName: row.employee.firstName, lastName: row.employee.lastName, companyName: row.organization.name, campaignName: row.campaign.name, campaignDate: sentAt })
      : null;
    const scenario = { ...built.moment.scenario, html, sentAt: row.recipient.sentAt ? row.recipient.sentAt.toISOString() : null };
    return { ...built, moment: { ...built.moment, scenario, brand: { ...built.moment.brand, logoUrl } } };
  }

  // ---------------------------------------------------------------------------------------------
  // Public experience
  // ---------------------------------------------------------------------------------------------

  async getMoment(rawToken: string, requestedLang?: string) {
    const row = await this.resolve(rawToken);
    const { language } = this.scenarioInput(row);
    const locale: Locale = toLocale(requestedLang) ?? language ?? 'fr';
    const { path, reportedAfter } = await this.derivePath(row.recipient.id);
    const { moment } = await this.build(row, locale, path, reportedAfter);
    const dominant = dominantFlagType(moment.redFlags);

    // Loading the page creates nothing: a mail scanner running the page's JavaScript must not count as someone who opened it.
    // The session starts with the person's first action ("Commencer" — see ensureSession).
    const [session] = await this.database.client.select().from(learningSessions).where(eq(learningSessions.recipientId, row.recipient.id));
    if (session && !session.completedAt) {
      // Not completed yet: keep the session aligned with what is being served (e.g. the person reported after opening).
      await this.database.client
        .update(learningSessions)
        .set({ contentVersion: moment.contentVersion, locale, path, dominantFlagType: dominant, updatedAt: new Date() })
        .where(eq(learningSessions.id, session.id));
    }

    const state = readState(session?.state);
    return {
      moment,
      progress: {
        revealViewed: state.revealViewed,
        flagsExplored: state.flagsExplored,
        answeredQuestions: Object.keys(state.answers),
        spot: state.spot ?? null,
        completed: Boolean(session?.completedAt),
      },
      // Offered only after a counted click or submission: nothing is assigned for a scanner, or for someone who only reported.
      ...(await this.assignedTrainingFor(row, path)),
    };
  }

  /** The remedial course a campaign auto-assigns when someone clicks (see TrainingService.assign, called from
   * TrackingService at click time) — surfaced here so the one moment the person is most receptive isn't also
   * the one place that never mentions it. Only the title: the actual link is a redirect (see trainingRedirectUrl
   * below), minted fresh each time it's followed rather than embedded as a one-shot raw token in this response —
   * a token can never be recovered once only its hash is stored, so reusing one here would work on the first
   * page view and silently stop working on every one after it. `null` whenever there's genuinely nothing to
   * point at: no training linked to this campaign, or the linked module has no Course Studio content to play
   * (see assign()'s own doc comment — a module that only ever had the legacy inline quiz can't be resolved by
   * /cours/:token). */
  private async assignedTrainingFor(row: Awaited<ReturnType<LearningService['resolve']>>, path: LearningPath): Promise<{ assignedTrainingTitle: string | null; assignedTraining: AssignedTraining | null }> {
    if (path !== 'CLICKED' && path !== 'CREDENTIAL') return { assignedTrainingTitle: null, assignedTraining: null };
    const training = await this.assignedTraining(row).catch(() => null);
    return { assignedTrainingTitle: training?.title ?? null, assignedTraining: training };
  }

  /** What the person is told about the course: the module's own presentation (title, description, cover, duration, level), the objectives and
   * question count of the version they would play, and where they stand in it. Nothing is made up: a field the course does not have is `null`/empty. */
  private async assignedTraining(row: Awaited<ReturnType<LearningService['resolve']>>): Promise<AssignedTraining | null> {
    if (!row.campaign.trainingId) return null;
    const assignment = await this.training.assign(row.organization.id, row.campaign.trainingId, row.employee.id, row.campaign.id);
    if (!assignment.versionId) return null;
    const [module] = await this.database.client
      .select({ title: trainingModules.title, description: trainingModules.description, category: trainingModules.category, thumbnailUrl: trainingModules.thumbnailUrl, durationMinutes: trainingModules.durationMinutes, difficulty: trainingModules.difficulty })
      .from(trainingModules)
      .where(eq(trainingModules.id, row.campaign.trainingId));
    if (!module) return null;
    const [version] = await this.database.client.select({ content: trainingVersions.content }).from(trainingVersions).where(eq(trainingVersions.id, assignment.versionId));
    const doc = version?.content as CourseDocument | undefined;
    const objectives = Array.isArray(doc?.objectives) ? doc.objectives.filter((o): o is string => typeof o === 'string' && o.trim().length > 0).slice(0, 3) : [];
    return {
      title: module.title,
      description: module.description?.trim() || null,
      category: module.category || null,
      thumbnailUrl: module.thumbnailUrl || null,
      durationMinutes: module.durationMinutes ?? null,
      difficulty: (module.difficulty as AssignedTraining['difficulty']) ?? null,
      objectives,
      questionCount: doc && Array.isArray(doc.sections) ? questionsOf(doc).length : 0,
      status: assignment.status === 'IN_PROGRESS' || assignment.status === 'COMPLETED' ? assignment.status : 'ASSIGNED',
    };
  }

  /** "Mon espace" on /s/:token. A simulation e-mail is meant to be forwarded to IT, so this token never opens the space itself:
   * the link goes to the person's own address, whoever clicked. */
  async portalLinkFor(rawToken: string) {
    const row = await this.resolve(rawToken);
    const { sent, devPath } = await this.portal.sendLinkTo(row.organization.id, row.employee.id);
    return { sent, ...(devPath ? { _devPath: devPath } : {}) };
  }

  /** Where the "go to your course" button on /s/:token actually goes — resolved fresh on every click (see
   * assignedTrainingTitle's own doc comment for why this can't just be a link handed out in the JSON above).
   * Falls back to the post-phishing page itself if there's nothing to send the person to (link visited twice
   * in two tabs, assignment unassigned since, module never published) — never a dead end. */
  async trainingRedirectUrl(rawToken: string, appUrl: string): Promise<string> {
    const base = `${appUrl.replace(/\/$/, '')}/s/${encodeURIComponent(rawToken)}`;
    const row = await this.resolve(rawToken);
    if (!row.campaign.trainingId) return base;
    const assignment = await this.training.assign(row.organization.id, row.campaign.trainingId, row.employee.id, row.campaign.id);
    const token = await this.training.regenerateAccessToken(assignment.id);
    return token ? `${appUrl.replace(/\/$/, '')}/cours/${token}` : base;
  }

  private async recordEvent(row: { organization: { id: string }; campaign: { id: string }; recipient: { id: string }; employee: { id: string } }, type: LearningEventType, dedupeKey: string, metadata: unknown) {
    const inserted = await this.database.client
      .insert(learningEvents)
      .values({ organizationId: row.organization.id, campaignId: row.campaign.id, recipientId: row.recipient.id, employeeId: row.employee.id, type, dedupeKey, metadata: sanitizeEventMetadata(type, metadata) })
      .onConflictDoNothing({ target: [learningEvents.recipientId, learningEvents.dedupeKey] })
      .returning({ id: learningEvents.id });
    return inserted.length > 0;
  }

  /** Serialised read-modify-write of the session state (row lock), so parallel taps can't lose an update. */
  private async mutateState<T>(recipientId: string, fn: (state: LearningState) => { state: LearningState; result: T }): Promise<{ result: T; completedAt: Date | null; contentVersion: string; locale: Locale; path: LearningPath; startedAt: Date | null }> {
    return this.database.client.transaction(async (tx) => {
      const [session] = await tx.select().from(learningSessions).where(eq(learningSessions.recipientId, recipientId)).for('update');
      if (!session) throw new NotFoundException('Session d’apprentissage introuvable.');
      const { state, result } = fn(readState(session.state));
      const startedAt = session.startedAt ?? (state.started ? new Date() : null);
      await tx.update(learningSessions).set({ state, startedAt, updatedAt: new Date() }).where(eq(learningSessions.id, session.id));
      return { result, completedAt: session.completedAt, contentVersion: session.contentVersion, locale: (toLocale(session.locale) ?? 'fr') as Locale, path: session.path as LearningPath, startedAt };
    });
  }

  /** The session of a person who acted on the page; created by their first action, once (the unique index absorbs a race). */
  private async ensureSession(row: Awaited<ReturnType<LearningService['resolve']>>, requestedLocale?: string) {
    const [existing] = await this.database.client.select().from(learningSessions).where(eq(learningSessions.recipientId, row.recipient.id));
    if (existing) return existing;
    const locale: Locale = toLocale(requestedLocale) ?? this.scenarioInput(row).language ?? 'fr';
    const { path, reportedAfter } = await this.derivePath(row.recipient.id);
    const { moment } = await this.build(row, locale, path, reportedAfter);
    const [created] = await this.database.client
      .insert(learningSessions)
      .values({ organizationId: row.organization.id, campaignId: row.campaign.id, recipientId: row.recipient.id, employeeId: row.employee.id, contentVersion: moment.contentVersion, locale, path, state: EMPTY_STATE, dominantFlagType: dominantFlagType(moment.redFlags) })
      .onConflictDoNothing()
      .returning();
    if (created) await this.recordEvent(row, 'TEACHABLE_MOMENT_VIEWED', 'viewed', { path, contentVersion: moment.contentVersion });
    return created ?? (await this.database.client.select().from(learningSessions).where(eq(learningSessions.recipientId, row.recipient.id)))[0];
  }

  private async sessionMoment(row: Awaited<ReturnType<LearningService['resolve']>>, requestedLocale?: string) {
    const session = await this.ensureSession(row, requestedLocale);
    const locale = toLocale(session.locale) ?? 'fr';
    const built = await this.build(row, locale, session.path as LearningPath, (await this.derivePath(row.recipient.id)).reportedAfter);
    return { session, ...built };
  }

  async recordClientEvent(rawToken: string, input: { type: ClientEventType; locale?: string; flagId?: string; found?: number; total?: number }) {
    const row = await this.resolve(rawToken);
    const { moment } = await this.sessionMoment(row, input.locale);
    const flagIds = new Set(moment.redFlags.map((f) => f.id));

    let dedupeKey: string = input.type === 'QUIZ_STARTED' ? 'quiz-started' : input.type.toLowerCase();
    let metadata: Record<string, unknown> = {};
    if (input.type === 'RED_FLAG_VIEWED' || input.type === 'RED_FLAG_EXPLORED') {
      if (!input.flagId || !flagIds.has(input.flagId)) throw new BadRequestException('Indice inconnu.');
      dedupeKey = `${input.type === 'RED_FLAG_VIEWED' ? 'flag-viewed' : 'flag-explored'}:${input.flagId}`;
      metadata = { flagId: input.flagId };
    }
    if (input.type === 'SPOT_COMPLETED') {
      const total = input.total ?? 0;
      const found = input.found ?? 0;
      if (!Number.isInteger(total) || !Number.isInteger(found) || total < 0 || found < 0 || found > total || total > flagIds.size) throw new BadRequestException('Résultat invalide.');
      metadata = { found, total };
    }

    await this.mutateState(row.recipient.id, (state) => {
      const next = { ...state, flagsExplored: [...state.flagsExplored] };
      if (input.type === 'TEACHABLE_MOMENT_STARTED') {
        next.started = true;
        next.revealViewed = true;
      }
      if (input.type === 'RED_FLAG_EXPLORED' && input.flagId && !next.flagsExplored.includes(input.flagId)) next.flagsExplored.push(input.flagId);
      if (input.type === 'SPOT_COMPLETED' && !next.spot) next.spot = { found: Number(metadata.found), total: Number(metadata.total) };
      return { state: next, result: null };
    });
    const recorded = await this.recordEvent(row, input.type, dedupeKey, metadata);
    return { recorded };
  }

  async answerQuiz(rawToken: string, questionId: string, answers: number[]) {
    const row = await this.resolve(rawToken);
    const { moment, keys } = await this.sessionMoment(row);
    const question = moment.quiz.find((q) => q.id === questionId);
    const key = keys.find((k) => k.questionId === questionId);
    if (!question || !key) throw new BadRequestException('Question inconnue.');
    const graded = gradeAnswer(key, answers, question.options.length);
    if (!graded.valid) throw new BadRequestException('Réponse invalide.');
    if (question.kind === 'single' && answers.length !== 1) throw new BadRequestException('Réponse invalide.');

    const outcome = await this.mutateState(row.recipient.id, (state) => {
      const previous = state.answers[questionId];
      if (previous) return { state, result: { first: false, correct: previous.correct } };
      return { state: { ...state, answers: { ...state.answers, [questionId]: { correct: graded.correct } } }, result: { first: true, correct: graded.correct } };
    });

    if (outcome.result.first) {
      await this.recordEvent(row, 'QUIZ_STARTED', 'quiz-started', {});
      await this.recordEvent(row, 'QUIZ_ANSWERED', `quiz-answered:${questionId}`, { questionId, correct: graded.correct });
    }
    const [fresh] = await this.database.client.select({ state: learningSessions.state }).from(learningSessions).where(eq(learningSessions.recipientId, row.recipient.id));
    const state = readState(fresh?.state);
    const allAnswered = moment.quiz.every((q) => state.answers[q.id] !== undefined);
    if (allAnswered) {
      const correctCount = moment.quiz.filter((q) => state.answers[q.id]?.correct).length;
      await this.recordEvent(row, 'QUIZ_COMPLETED', 'quiz-completed', { correctCount, total: moment.quiz.length });
    }
    const completion = allAnswered ? await this.tryComplete(row, moment.redFlags.length, moment.quiz.map((q) => q.id)) : { completed: false };

    return {
      correct: outcome.result.correct,
      // The answer key is only ever revealed once this question has been answered.
      correctAnswers: key.correct,
      explanation: outcome.result.correct ? key.explanationCorrect : key.explanationIncorrect,
      alreadyAnswered: !outcome.result.first,
      quizCompleted: allAnswered,
      completed: completion.completed,
      reward: (completion as { reward?: unknown }).reward ?? null,
    };
  }

  private async tryComplete(row: Awaited<ReturnType<LearningService['resolve']>>, totalFlags: number, quizIds: string[]) {
    const [session] = await this.database.client.select().from(learningSessions).where(eq(learningSessions.recipientId, row.recipient.id));
    if (!session) return { completed: false };
    if (session.completedAt) return { completed: true, alreadyCompleted: true };
    if (!isLearningComplete(readState(session.state), totalFlags, quizIds)) return { completed: false };

    const now = new Date();
    // completedAt is set once: the WHERE clause makes a concurrent second completion a no-op.
    const updated = await this.database.client
      .update(learningSessions)
      .set({ completedAt: now, updatedAt: now })
      .where(and(eq(learningSessions.id, session.id), sql`${learningSessions.completedAt} is null`))
      .returning({ id: learningSessions.id });
    if (updated.length === 0) return { completed: true, alreadyCompleted: true };

    const started = session.startedAt ?? session.createdAt;
    const seconds = Math.max(0, Math.min(100_000, Math.round((now.getTime() - started.getTime()) / 1000)));
    await this.recordEvent(row, 'LEARNING_COMPLETED', 'completed', { seconds, contentVersion: session.contentVersion });
    await this.cache.invalidateDashboard(row.organization.id);
    // Feeds the training dimension, the derived retest and the intervention measurement of the risk engine.
    this.riskQueue.requestRecalculation(row.organization.id, 'TRAINING_COMPLETED');
    // Immediate reward derived from the recorded completion (idempotent: completedAt is set once above). Never blocks.
    const reward = await this.gamification.awardXP({ organizationId: row.organization.id, employeeId: row.employee.id, eventType: 'LEARNING_COMPLETED', sourceId: session.id });
    return { completed: true, alreadyCompleted: false, reward };
  }

  async complete(rawToken: string) {
    const row = await this.resolve(rawToken);
    const { moment } = await this.sessionMoment(row);
    const result = await this.tryComplete(row, moment.redFlags.length, moment.quiz.map((q) => q.id));
    if (!result.completed) {
      const [session] = await this.database.client.select().from(learningSessions).where(eq(learningSessions.recipientId, row.recipient.id));
      const state = readState(session?.state);
      return {
        completed: false,
        missing: {
          revealViewed: !state.revealViewed,
          flagsToExplore: Math.max(0, requiredFlagsToExplore(moment.redFlags.length) - new Set(state.flagsExplored).size),
          questionsToAnswer: moment.quiz.filter((q) => state.answers[q.id] === undefined).length,
        },
      };
    }
    return { completed: true, alreadyCompleted: Boolean((result as { alreadyCompleted?: boolean }).alreadyCompleted), reward: (result as { reward?: unknown }).reward ?? null };
  }

  // ---------------------------------------------------------------------------------------------
  // Organisation settings
  // ---------------------------------------------------------------------------------------------

  async getSettings(organizationId: string): Promise<OrgLearningSettings> {
    const [org] = await this.database.client.select({ settings: organizations.learningSettings }).from(organizations).where(eq(organizations.id, organizationId));
    return sanitizeLearningSettings(org?.settings).settings;
  }

  async updateSettings(organizationId: string, raw: unknown) {
    const { settings, errors } = sanitizeLearningSettings(raw);
    if (errors.length > 0) throw new BadRequestException({ statusCode: 400, message: errors.join(' '), errors });
    await this.database.client.update(organizations).set({ learningSettings: settings }).where(eq(organizations.id, organizationId));
    return settings;
  }

  // ---------------------------------------------------------------------------------------------
  // Admin preview
  // ---------------------------------------------------------------------------------------------

  async preview(organizationId: string, scenarioId: string, options: { lang?: string; path?: string; withLandingPage?: boolean }) {
    const [scenario] = await this.database.client
      .select()
      .from(scenarios)
      .where(and(eq(scenarios.id, scenarioId), or(eq(scenarios.organizationId, organizationId), sql`${scenarios.organizationId} is null`)));
    if (!scenario) throw new NotFoundException('Scénario introuvable.');

    const locale: Locale = toLocale(options.lang) ?? toLocale(scenario.language) ?? 'fr';
    const paths: LearningPath[] = ['DETECTED', 'CREDENTIAL', 'CLICKED', 'VIEWED'];
    const path = paths.find((p) => p === options.path) ?? 'CLICKED';
    const settings = await this.getSettings(organizationId);
    const [org] = await this.database.client.select({ name: organizations.name, contacts: organizations.contacts }).from(organizations).where(eq(organizations.id, organizationId));
    const authorRedFlags = Array.isArray(scenario.redFlags) ? (scenario.redFlags as unknown[]).filter((x): x is string => typeof x === 'string') : [];

    const { moment, keys } = buildTeachableMoment({
      scenario: { hasScenario: true, name: scenario.name, category: scenario.category, difficulty: scenario.difficulty, senderName: scenario.senderName, senderEmail: scenario.senderEmail, subject: scenario.subject, bodyHtml: scenario.bodyHtml, authorRedFlags, hasLandingPage: options.withLandingPage === true || Boolean(scenario.landingPageTemplateId) },
      path,
      locale,
      organizationName: org?.name ?? '',
      firstName: 'Alex',
      lastName: 'Martin',
      campaignName: scenario.name,
      campaignDate: formatCampaignDate(),
      curated: (scenario.library as { teachable?: CuratedContent } | null)?.teachable ?? null,
      settings,
      securityContact: sanitizeContacts(org?.contacts).securityContact ?? null,
    });
    // The same replay as a recipient's, with sample names (an e-mail template of the campaign is not known here: the scenario's own message).
    const html = moment.scenario.present
      ? buildReplayHtml({ subject: scenario.subject, senderName: scenario.senderName, bodyHtml: scenario.bodyHtml, contentType: 'HTML' }, { firstName: 'Alex', lastName: 'Martin', companyName: org?.name ?? '', campaignName: scenario.name, campaignDate: new Date() })
      : null;
    const withHtml = { ...moment, scenario: { ...moment.scenario, html } };
    // Admin-only: the answer key is included so the content can be reviewed. No session/event is written.
    return { preview: true, moment: withHtml, answerKey: keys, validation: validateTeachableMoment(moment) };
  }

  // ---------------------------------------------------------------------------------------------
  // Reporting
  // ---------------------------------------------------------------------------------------------

  /** Learning KPIs for an organisation, optionally narrowed to one campaign. Counts only — no personal detail. */
  async summarize(organizationId: string, campaignId?: string) {
    // Sessions someone began. Older rows created by merely loading the page (possibly by a scanner) are not counted.
    const scope = and(eq(learningSessions.organizationId, organizationId), isNotNull(learningSessions.startedAt), campaignId ? eq(learningSessions.campaignId, campaignId) : undefined);

    const [totals] = await this.database.client
      .select({
        opened: count(),
        started: sql<number>`count(*) filter (where ${learningSessions.startedAt} is not null)`.mapWith(Number),
        completed: sql<number>`count(*) filter (where ${learningSessions.completedAt} is not null)`.mapWith(Number),
        avgSeconds: sql<number | null>`avg(extract(epoch from (${learningSessions.completedAt} - coalesce(${learningSessions.startedAt}, ${learningSessions.createdAt})))) filter (where ${learningSessions.completedAt} is not null)`,
      })
      .from(learningSessions)
      .where(scope);

    const byPath = await this.database.client
      .select({ path: learningSessions.path, opened: count(), completed: sql<number>`count(*) filter (where ${learningSessions.completedAt} is not null)`.mapWith(Number) })
      .from(learningSessions)
      .where(scope)
      .groupBy(learningSessions.path);

    const byFlag = await this.database.client
      .select({ type: learningSessions.dominantFlagType, sessions: count() })
      .from(learningSessions)
      .where(and(scope, isNotNull(learningSessions.dominantFlagType)))
      .groupBy(learningSessions.dominantFlagType);

    const quiz = await this.database.client
      .select({
        answered: count(),
        correct: sql<number>`count(*) filter (where (${learningEvents.metadata}->>'correct')::boolean)`.mapWith(Number),
      })
      .from(learningEvents)
      .where(and(eq(learningEvents.organizationId, organizationId), eq(learningEvents.type, 'QUIZ_ANSWERED'), ...(campaignId ? [eq(learningEvents.campaignId, campaignId)] : [])));

    const opened = Number(totals?.opened ?? 0);
    const completed = Number(totals?.completed ?? 0);
    const avg = totals?.avgSeconds === null || totals?.avgSeconds === undefined ? null : Math.round(Number(totals.avgSeconds));
    return {
      opened,
      started: Number(totals?.started ?? 0),
      completed,
      completionRate: opened > 0 ? Math.round((completed / opened) * 100) : null,
      // Approximation: completed_at − started_at (no active-time tracking).
      averageSeconds: avg,
      quizCorrectRate: Number(quiz[0]?.answered ?? 0) > 0 ? Math.round((Number(quiz[0].correct) / Number(quiz[0].answered)) * 100) : null,
      byPath: byPath.map((p) => ({ path: p.path, opened: Number(p.opened), completed: p.completed })),
      byFlagType: byFlag.map((f) => ({ type: f.type as string, sessions: Number(f.sessions) })).sort((a, b) => b.sessions - a.sessions),
    };
  }

  /** Campaign-scoped learning report (tenant-checked). `reached` = recipients to whom the page was really offered: a counted click,
   * visit or submission (or a late one) leads to it, and anyone who began it obviously had it. Someone who only reported from
   * their mailbox never receives it, and a link scanner is nobody. */
  async campaignReport(organizationId: string, campaignId: string) {
    const [campaign] = await this.database.client.select({ id: campaigns.id, name: campaigns.name }).from(campaigns).where(and(eq(campaigns.id, campaignId), eq(campaigns.organizationId, organizationId)));
    if (!campaign) throw new NotFoundException('Campagne introuvable.');
    const [reached] = await this.database.client
      .select({ total: count() })
      .from(campaignRecipients)
      .where(and(
        eq(campaignRecipients.campaignId, campaignId),
        sql`(exists (select 1 from ${campaignEvents} where ${campaignEvents.campaignRecipientId} = ${campaignRecipients.id} and (${campaignEvents.eventType} in ('CLICKED', 'VISITED', 'FORM_SUBMITTED') or (${campaignEvents.eventType} = 'EXCLUDED_INTERACTION' and ${campaignEvents.metadata}->>'reason' = 'late' and ${campaignEvents.metadata}->>'kind' in ('CLICKED', 'VISITED', 'FORM_SUBMITTED'))))
          or exists (select 1 from ${learningSessions} where ${learningSessions.recipientId} = ${campaignRecipients.id} and ${learningSessions.startedAt} is not null))`,
      ));
    return { campaignId, campaignName: campaign.name, reached: Number(reached?.total ?? 0), ...(await this.summarize(organizationId, campaignId)) };
  }
}
