import { HttpStatus, Injectable, Logger, OnModuleDestroy } from '@nestjs/common';
import { Queue, Worker } from 'bullmq';
import Redis from 'ioredis';
import { and, countDistinct, eq, inArray, isNull, sql } from 'drizzle-orm';
import { DatabaseService } from '../db/database.service';
import { campaignEvents, campaignRecipients, organizations } from '../db/schema';
import { EmailService } from './email.service';
import { CampaignsService, ResolvedCampaignEmail } from './campaigns.service';
import { escapeHtml } from '../common/html-sanitizer';
import { formatCampaignDate, renderCampaignEmailBody, renderPlainTemplate } from '../common/template-renderer';
import { CacheService } from '../common/cache.service';
import { AppException } from '../common/app-exception';
import { friendlySmtpError } from '../smtp/smtp-errors';
import { ModulesService } from '../modules/modules.service';
import { hashToken } from '../common/tokens';
import { decryptSecret, encryptSecret } from '../common/crypto';
import { deliveryOutcome, maySend } from './delivery-state';

const NO_SMTP_REASON = "Aucun serveur SMTP n’est configuré pour votre organisation. Renseignez-le dans Paramètres > SMTP avant de lancer une campagne.";
const DELIVERY_ATTEMPTS = 3;
const JOB_TOKEN_PURPOSE = 'campaign-job';

export type CampaignDeliveryJob = {
  campaignId: string;
  organizationId: string;
  campaignName: string;
  companyName: string;
  email: ResolvedCampaignEmail;
  /** `sealedToken`: the recipient's tracking token, encrypted (encryptSecret, purpose `campaign-job`) — a job sits in Redis, and a failed one
   * stays there for a week: whoever reads Redis must not be able to click or report in the name of the recipients. `rawToken`: only in a
   * job queued before tokens were sealed. */
  recipients: Array<{ recipientId: string; email: string; firstName: string; lastName: string; sealedToken?: string; rawToken?: string }>;
};

@Injectable()
export class CampaignQueueService implements OnModuleDestroy {
  private readonly logger = new Logger(CampaignQueueService.name);
  private readonly enabled = process.env.REDIS_ENABLED !== 'false' && Boolean(process.env.REDIS_URL);
  private readonly queue: Queue<CampaignDeliveryJob> | null;
  private readonly worker: Worker<CampaignDeliveryJob> | null;
  private readonly connections: Redis[] = [];

  constructor(
    private readonly database: DatabaseService,
    private readonly emailService: EmailService,
    private readonly campaignsService: CampaignsService,
    private readonly cache: CacheService,
    private readonly modules: ModulesService,
  ) {
    const redisUrl = process.env.REDIS_URL;
    if (!this.enabled || !redisUrl) {
      this.logger.warn('REDIS_URL is not configured; campaign launch will run in local mode.');
      this.queue = null;
      this.worker = null;
      return;
    }

    const redisOptions = {
      maxRetriesPerRequest: 1,
      enableOfflineQueue: false,
      lazyConnect: true,
      retryStrategy: () => null,
    } as const;
    const queueConnection = new Redis(redisUrl, redisOptions);
    const workerConnection = new Redis(redisUrl, {
      ...redisOptions,
      maxRetriesPerRequest: null,
    });
    this.connections.push(queueConnection, workerConnection);
    this.queue = new Queue<CampaignDeliveryJob>('campaign-delivery', { connection: queueConnection });
    this.worker = new Worker<CampaignDeliveryJob>('campaign-delivery', (job) => this.process(job.data), {
      connection: workerConnection,
      concurrency: 5,
    });
    // Jobs finished before tokens were sealed (and before finished jobs stopped being kept) still hold recipients' raw tracking tokens and
    // addresses: removed at start-up. The database holds everything a finished job knew; a failed one is kept a week for diagnosis.
    void this.queue.clean(0, 10_000, 'completed')
      .then(() => this.queue?.clean(7 * 24 * 3600 * 1000, 10_000, 'failed'))
      .catch((error) => this.logger.warn(`campaign queue clean-up skipped: ${error instanceof Error ? error.message : 'unknown error'}`));
    this.worker.on('failed', (job, error) => {
      this.logger.error(`Campaign job ${job?.id ?? 'unknown'} failed`, error);
      // Out of retries (the database or Redis kept failing): the campaign must not stay RUNNING for ever with nobody told. Recipients
      // already sent keep their e-mail; markFailed never overwrites a paused or cancelled campaign.
      if (job && job.attemptsMade >= DELIVERY_ATTEMPTS) {
        void this.campaignsService
          .markFailed(job.data.organizationId, job.data.campaignId, 'L’envoi a été interrompu par une erreur technique répétée. Les e-mails déjà partis restent valables.')
          .catch((cause) => this.logger.error(`campaign ${job.data.campaignId} could not be marked failed`, cause));
      }
    });
  }

  /** Used by the manual launch endpoint — claims the campaign itself via CampaignsService.launch(). */
  async launchCampaign(organizationId: string, campaignId: string) {
    // Checked before launch() claims the row, so a campaign that cannot be sent stays DRAFT and the user
    // gets the reason immediately instead of a campaign that goes through the whole pipeline for nothing.
    const sender = await this.emailService.senderFor(organizationId);
    if (sender.mode === 'none') {
      throw new AppException('SMTP_NOT_CONFIGURED', NO_SMTP_REASON, HttpStatus.CONFLICT);
    }
    const { campaign, email, companyName, recipients } = await this.campaignsService.launch(organizationId, campaignId);
    return this.deliver(organizationId, campaign, email, companyName, recipients);
  }

  /** "Reprendre": the same gates as a launch (a sending server, the module), then only the recipients nothing was sent to yet. */
  async resumeCampaign(organizationId: string, campaignId: string) {
    const sender = await this.emailService.senderFor(organizationId);
    if (sender.mode === 'none') {
      throw new AppException('SMTP_NOT_CONFIGURED', NO_SMTP_REASON, HttpStatus.CONFLICT);
    }
    const prepared = await this.campaignsService.resume(organizationId, campaignId);
    if (!prepared) return { campaignId, recipients: 0, completed: true };
    const { campaign, email, companyName, recipients } = prepared;
    const { result } = await this.deliver(organizationId, campaign, email, companyName, recipients);
    return { campaignId, recipients: recipients.length, ...result };
  }

  /** Used by the scheduled-campaign cron, which has already atomically claimed the row (flipped it
   * to QUEUED) in its own bulk UPDATE before calling this — see CampaignSchedulerService. */
  async launchClaimedCampaign(organizationId: string, claimed: Parameters<CampaignsService['launchClaimed']>[1]) {
    // A campaign scheduled while the organisation could send, due after it no longer can (trial over, subscription lapsed, module locked): it is not sent, and it
    // ends FAILED with the reason instead of staying claimed for ever. The manual launch passes the same gate through ModuleGuard.
    try {
      await this.modules.assertEnabled(organizationId, 'SIMULATOR');
    } catch (error) {
      await this.campaignsService.markFailed(organizationId, claimed.id, error instanceof Error ? error.message : 'Votre offre ne permet pas d’envoyer cette campagne.');
      throw error;
    }
    const { campaign, email, companyName, recipients } = await this.campaignsService.launchClaimed(organizationId, claimed);
    return this.deliver(organizationId, campaign, email, companyName, recipients);
  }

  private async deliver(
    organizationId: string,
    campaign: Awaited<ReturnType<CampaignsService['launch']>>['campaign'],
    email: ResolvedCampaignEmail,
    companyName: string,
    recipients: Array<{ recipientId: string; email: string; firstName: string; lastName: string; rawToken: string }>,
  ) {
    const result = await this.enqueue({
      campaignId: campaign.id,
      organizationId,
      campaignName: campaign.name,
      companyName,
      email,
      recipients: recipients.map(({ rawToken, ...recipient }) => ({ ...recipient, sealedToken: encryptSecret(rawToken, JOB_TOKEN_PURPOSE) })),
    });

    return { campaign, recipients, result };
  }

  async enqueue(job: CampaignDeliveryJob) {
    if (!this.queue) {
      await this.process(job);
      return { mode: 'local', jobId: `local-${Date.now()}` };
    }

    try {
      const queued = await this.queue.add('deliver-campaign', job, {
        // Retrying is safe: each recipient is claimed once (process()), so a retry only sends to whoever was not reached yet.
        attempts: DELIVERY_ATTEMPTS,
        backoff: { type: 'exponential', delay: 2000 },
        // A job carries the recipients' addresses and their sealed tokens: a finished job is not kept in Redis, a failed one only a week.
        removeOnComplete: true,
        removeOnFail: { age: 7 * 24 * 3600, count: 100 },
      });

      return { mode: 'redis', jobId: queued.id };
    } catch (error) {
      this.logger.warn(`Redis unavailable; processing campaign locally: ${error instanceof Error ? error.message : 'connection error'}`);
      await this.process(job);
      return { mode: 'local', jobId: `local-${Date.now()}` };
    }
  }

  private async process(job: CampaignDeliveryJob) {
    // An organisation suspended or archived between "launch" and "the worker picks it up" sends nothing: the campaign ends FAILED, with why.
    if (this.database.enabled) {
      const [org] = await this.database.client.select({ isActive: organizations.isActive }).from(organizations).where(eq(organizations.id, job.organizationId));
      if (!org?.isActive) {
        await this.campaignsService.markFailed(job.organizationId, job.campaignId, 'Organisation suspendue ou archivée : aucun e-mail n’a été envoyé.');
        return;
      }
    }
    // Re-checked by the worker: a job can wait in the queue while the organisation's right to send ends.
    try {
      await this.modules.assertEnabled(job.organizationId, 'SIMULATOR');
    } catch (error) {
      await this.campaignsService.markFailed(job.organizationId, job.campaignId, error instanceof Error ? error.message : 'Votre offre ne permet plus d’envoyer cette campagne.');
      return;
    }
    // Paused, cancelled or failed while the job waited: nothing is sent, and the campaign keeps the status a person gave it.
    if (!(await this.campaignsService.markRunning(job.organizationId, job.campaignId))) {
      this.logger.log(`Campaign ${job.campaignId} is no longer sending: job ignored`);
      return;
    }

    // Scheduled campaigns skip the launch-time check above, so the worker repeats it: with no SMTP at all,
    // every send would be a silent no-op, and the campaign must end FAILED rather than COMPLETED.
    const sender = await this.emailService.senderFor(job.organizationId);
    if (sender.mode === 'none') {
      await this.campaignsService.markFailed(job.organizationId, job.campaignId, NO_SMTP_REASON);
      return;
    }

    // A retry, or a job still running when its campaign was resumed, carries people already reached: only the others are queued.
    const pending = this.database.enabled
      ? new Set((await this.database.client
        .select({ id: campaignRecipients.id })
        .from(campaignRecipients)
        .where(and(eq(campaignRecipients.campaignId, job.campaignId), isNull(campaignRecipients.dispatchedAt), inArray(campaignRecipients.id, job.recipients.map((r) => r.recipientId))))).map((r) => r.id))
      : new Set(job.recipients.map((r) => r.recipientId));
    const toSend = job.recipients.filter((r) => pending.has(r.recipientId));
    if (this.database.enabled && toSend.length > 0) {
      await this.database.client.insert(campaignEvents).values(
        toSend.map((recipient) => ({
          campaignId: job.campaignId,
          organizationId: job.organizationId,
          campaignRecipientId: recipient.recipientId,
          eventType: 'QUEUED' as const,
        })),
      );
    }

    const apiUrl = process.env.API_URL ?? 'http://localhost:3001';
    const rawBody = job.email.contentType === 'PLAINTEXT'
      ? escapeHtml(job.email.bodyHtml).replace(/\n/g, '<br/>')
      : job.email.bodyHtml;
    let failureCount = 0;
    let firstError: string | null = null;
    let interrupted = false;
    // One sender for the whole job: SMTP settings read once, one connection reused (EmailService.openSimulationSender).
    let mailer: Awaited<ReturnType<EmailService['openSimulationSender']>>;
    try {
      mailer = await this.emailService.openSimulationSender(job.organizationId);
    } catch (error) {
      // A sending server that cannot be used at all (refused host): retrying changes nothing, the campaign stops with the reason.
      await this.campaignsService.markFailed(job.organizationId, job.campaignId, `Aucun e-mail n’a pu être envoyé. ${friendlySmtpError(error)}`);
      return;
    }
    try {
      for (const recipient of toSend) {
        // A pause or a cancellation takes effect before the next e-mail: the status is read again for every recipient.
        if (this.database.enabled && !maySend(await this.campaignsService.currentStatus(job.organizationId, job.campaignId))) {
          interrupted = true;
          break;
        }
        const rawToken = recipient.sealedToken ? decryptSecret(recipient.sealedToken, JOB_TOKEN_PURPOSE) : recipient.rawToken;
        if (!rawToken) continue;
        // The claim: this recipient is taken by exactly one sender, ever (a retry or a second job skips it). The token's hash is written in
        // the same statement, so the stored hash is always the one of the link this e-mail carries.
        if (this.database.enabled) {
          const claimed = await this.database.client
            .update(campaignRecipients)
            .set({ dispatchedAt: new Date(), trackingTokenHash: hashToken(rawToken) })
            .where(and(eq(campaignRecipients.id, recipient.recipientId), isNull(campaignRecipients.dispatchedAt)))
            .returning({ id: campaignRecipients.id });
          if (claimed.length === 0) continue;
        }
        // The campaign's own destination: a per-recipient click-tracking URL that TrackingService resolves (at click
        // time) to whichever landing page this campaign selected, or to the reveal page otherwise — see the doc
        // comment on TemplateVariables.link. Authored in a template as the literal placeholder `{{link}}`.
        const clickUrl = `${apiUrl}/t/${rawToken}`;
        const variables = {
          first_name: recipient.firstName,
          last_name: recipient.lastName,
          email: recipient.email,
          company_name: job.companyName,
          campaign_name: job.campaignName,
          campaign_date: formatCampaignDate(),
          link: clickUrl,
        };

        // A single recipient's send failure (bad address, transient SMTP error) must never abort
        // delivery to the rest of the campaign — each recipient is isolated and recorded on its own.
        try {
          const result = await mailer.send({
            organizationId: job.organizationId,
            to: recipient.email,
            subject: renderPlainTemplate(job.email.subject, variables),
            senderName: job.email.senderName,
            bodyHtml: renderCampaignEmailBody(rawBody, variables),
            text: job.email.text ? renderPlainTemplate(job.email.text, variables) : undefined,
            pixelUrl: `${apiUrl}/t/${rawToken}/pixel`,
            reportToken: rawToken,
          });
          // sendSimulationEmail reports "nothing was sent" as a value, not an exception: treat it as a failure, never as a send.
          if (!result.delivered) {
            throw new Error('SMTP transport unavailable');
          }

          if (this.database.enabled) {
            await this.database.client.insert(campaignEvents).values({
              campaignId: job.campaignId,
              organizationId: job.organizationId,
              campaignRecipientId: recipient.recipientId,
              eventType: 'SENT',
            });
            // The recipient row itself says it was sent: what the Cyber League (a simulation with no click, streaks), the team and
            // pilotage report rates, and the link lifetimes read. Only moves a PENDING recipient forward — never overwrites a
            // status the person already reached (a report can land before this write).
            await this.database.client
              .update(campaignRecipients)
              .set({ status: sql`case when ${campaignRecipients.status} = 'PENDING' then 'SENT'::recipient_status else ${campaignRecipients.status} end`, sentAt: sql`coalesce(${campaignRecipients.sentAt}, now() at time zone 'UTC')` })
              .where(eq(campaignRecipients.id, recipient.recipientId));
          }
        } catch (error) {
          failureCount += 1;
          firstError ??= friendlySmtpError(error);
          this.logger.warn(`Simulation email failed for recipient ${recipient.recipientId}: ${error instanceof Error ? error.message : 'unknown error'}`);
          if (this.database.enabled) {
            await this.database.client.insert(campaignEvents).values({
              campaignId: job.campaignId,
              organizationId: job.organizationId,
              campaignRecipientId: recipient.recipientId,
              eventType: 'FAILED',
            });
            // Only downgrades a recipient still at PENDING/SENT — never overwrites a status they've
            // already progressed past (OPENED/CLICKED/REPORTED/...). Delivery-failure bookkeeping
            // racing behind a near-instant report (the "Report Phishing" button can fire before our
            // own send-confirmation write lands) must never clobber that the employee already did
            // the right thing.
            await this.database.client
              .update(campaignRecipients)
              .set({ status: 'FAILED' })
              .where(and(eq(campaignRecipients.id, recipient.recipientId), inArray(campaignRecipients.status, ['PENDING', 'SENT'])));
          }
        }
      }
    } finally {
      mailer.close();
    }

    if (this.database.enabled) {
      await this.cache.invalidateDashboard(job.organizationId);
    }
    // Paused or cancelled half-way: the campaign keeps that status, and whoever was not reached stays PENDING (a resume sends to them).
    if (interrupted) return;

    // Decided over the whole campaign, not this job: a resumed or retried job may itself have had little or nothing left to send.
    let campaignSent = toSend.length - failureCount;
    if (this.database.enabled) {
      const [row] = await this.database.client
        .select({ n: countDistinct(campaignEvents.campaignRecipientId) })
        .from(campaignEvents)
        .where(and(eq(campaignEvents.campaignId, job.campaignId), eq(campaignEvents.eventType, 'SENT')));
      campaignSent = Number(row?.n ?? 0);
    }
    if (deliveryOutcome(campaignSent, failureCount) === 'FAILED') {
      await this.campaignsService.markFailed(
        job.organizationId,
        job.campaignId,
        `Aucun e-mail n’a pu être envoyé. ${firstError ?? 'Vérifiez la configuration SMTP.'}`,
      );
    } else {
      await this.campaignsService.markCompleted(job.organizationId, job.campaignId);
    }
  }

  async onModuleDestroy() {
    await this.worker?.close();
    await this.queue?.close();
    await Promise.all(this.connections.map((connection) => connection.quit()));
  }
}
