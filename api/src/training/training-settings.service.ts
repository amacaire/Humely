import { BadRequestException, Injectable, NotFoundException } from '@nestjs/common';
import { and, eq, isNull, sql } from 'drizzle-orm';
import { DatabaseService } from '../db/database.service';
import { EmailService } from '../campaigns/email.service';
import { employees, organizations } from '../db/schema';
import { CourseInviteService } from './course-invite.service';
import { CourseLearningService } from './course-learning.service';
import { TrainingRepository } from './training.repository';
import {
  sanitizeCourseEmailSettings, sanitizeTrainingSettings, substituteCourseEmailTokens,
  type CourseEmailSettings, type TrainingSettings,
} from './engine/settings';

const EXAMPLE_COURSE_NAME = 'Exemple de formation';
const EXAMPLE_FIRST_NAME = 'Camille';

@Injectable()
export class TrainingSettingsService {
  constructor(
    private readonly database: DatabaseService,
    private readonly trainings: TrainingRepository,
    private readonly courseLearning: CourseLearningService,
    private readonly invites: CourseInviteService,
    private readonly email: EmailService,
  ) {}

  private get db() { return this.database.client; }

  async getTrainingSettings(organizationId: string): Promise<TrainingSettings> {
    const [org] = await this.db.select({ settings: organizations.trainingSettings }).from(organizations).where(eq(organizations.id, organizationId));
    return sanitizeTrainingSettings(org?.settings).settings;
  }

  /** Every mandatory course id must be one this organization can actually assign (a published course, its own
   * or a Humely platform one) — the same visibility rule `assign()` itself enforces, checked here so a bad id
   * never sits silently in storage until an employee is created and the assignment then just does nothing. */
  async updateTrainingSettings(organizationId: string, raw: unknown) {
    const { settings, errors } = sanitizeTrainingSettings(raw);
    if (errors.length > 0) throw new BadRequestException({ statusCode: 400, message: errors.join(' '), errors });

    for (const trainingId of settings.mandatoryCourseIds) {
      const training = await this.trainings.findVisibleFull(organizationId, trainingId);
      if (!training || training.status !== 'PUBLISHED' || !training.publishedVersionId) {
        throw new BadRequestException(`Un cours obligatoire sélectionné n’est plus disponible ou publié (${trainingId}).`);
      }
    }

    await this.db.update(organizations).set({ trainingSettings: settings }).where(eq(organizations.id, organizationId));
    return settings;
  }

  async getCourseEmailSettings(organizationId: string): Promise<CourseEmailSettings> {
    const [org] = await this.db.select({ settings: organizations.courseEmailSettings }).from(organizations).where(eq(organizations.id, organizationId));
    return sanitizeCourseEmailSettings(org?.settings).settings;
  }

  async updateCourseEmailSettings(organizationId: string, raw: unknown) {
    const { settings, errors } = sanitizeCourseEmailSettings(raw);
    if (errors.length > 0) throw new BadRequestException({ statusCode: 400, message: errors.join(' '), errors });
    await this.db.update(organizations).set({ courseEmailSettings: settings }).where(eq(organizations.id, organizationId));
    return settings;
  }

  /** What a draft (possibly unsaved) set of course-email settings would render — reuses the exact same renderer
   * and fake example data as the existing per-course assignment-dialog preview, just fed custom copy instead. */
  private async renderDraft(organizationId: string, raw: unknown, variant: 'invitation' | 'reminder') {
    const { settings } = sanitizeCourseEmailSettings(raw);
    const [org] = await this.db.select({ name: organizations.name }).from(organizations).where(eq(organizations.id, organizationId));
    const orgName = org?.name ?? '';
    const reminder = variant === 'reminder';
    const vars = { firstName: EXAMPLE_FIRST_NAME, companyName: orgName, courseName: EXAMPLE_COURSE_NAME };
    const subjectTemplate = reminder ? settings.reminderSubject : settings.invitationSubject;
    const bodyTemplate = reminder ? settings.reminderBody : settings.invitationBody;
    const mail = this.invites.preview({
      orgName,
      courseTitle: EXAMPLE_COURSE_NAME,
      reminder,
      customSubject: !settings.useDefaultTheme && subjectTemplate ? substituteCourseEmailTokens(subjectTemplate, vars) : null,
      customBody: !settings.useDefaultTheme && bodyTemplate ? substituteCourseEmailTokens(bodyTemplate, vars) : null,
    });
    return { settings, mail };
  }

  async previewCourseEmail(organizationId: string, raw: unknown, variant: 'invitation' | 'reminder') {
    const { mail } = await this.renderDraft(organizationId, raw, variant);
    return { subject: mail.subject, html: mail.html };
  }

  async sendTestCourseEmail(organizationId: string, raw: unknown, variant: 'invitation' | 'reminder', toEmail: string) {
    const { settings, mail } = await this.renderDraft(organizationId, raw, variant);
    const result = await this.email.sendTransactional({
      organizationId, to: toEmail, subject: mail.subject, html: mail.html, text: mail.text,
      fromNameOverride: settings.senderName, fromEmailOverride: settings.senderEmail,
    });
    if (!result.delivered) throw new BadRequestException('Aucun serveur d’envoi configuré : configurez l’e-mail (SMTP) de l’organisation avant d’envoyer un test.');
    return { sent: true };
  }

  /** The "Envoyer un rappel unique maintenant" button: same recipients and cadence rule as the automatic cron
   * (training-reminder-scheduler.service.ts), but ignores the "last reminder was recent" gate. */
  async remindNow(organizationId: string) {
    const settings = await this.getTrainingSettings(organizationId);
    if (!settings.reminderEnabled) throw new NotFoundException('Les rappels de cours ne sont pas activés pour cette organisation.');
    const sent = await this.courseLearning.remindStaleManualAssignments(organizationId, settings.reminderFrequencyDays, { ignoreCadence: true });
    return { sent, ...(await this.reminderReach(organizationId)) };
  }

  /** How many active people chose, from their own space, not to receive reminders: a relaunch silently skips them, so staff must be able to see it. */
  async reminderReach(organizationId: string) {
    const [{ optedOut }] = await this.database.client
      .select({ optedOut: sql<number>`count(*)::int` })
      .from(employees)
      .where(and(eq(employees.organizationId, organizationId), eq(employees.status, 'ACTIVE'), isNull(employees.deletedAt), eq(employees.remindersEnabled, false)));
    return { optedOut };
  }
}
