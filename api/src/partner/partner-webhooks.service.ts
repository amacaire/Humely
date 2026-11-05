import { BadRequestException, ConflictException, Injectable, Logger, NotFoundException } from '@nestjs/common';
import { Cron } from '@nestjs/schedule';
import { and, desc, eq, lte, sql } from 'drizzle-orm';
import { randomBytes, randomUUID } from 'node:crypto';
import { lookup } from 'node:dns/promises';
import { DatabaseService } from '../db/database.service';
import { partnerWebhookDeliveries, partnerWebhooks, users } from '../db/schema';
import { AuditService } from '../audit/audit.service';
import { decryptSecret, encryptSecret } from '../common/crypto';
import {
  DISABLE_AFTER_FAILURES, MAX_WEBHOOKS_PER_ACCOUNT, buildEnvelope, checkWebhookUrl, cleanEvents, isPrivateAddress, newSecret, nextAttemptAt, signPayload, type WebhookEvent,
} from './partner-webhooks';

const TIMEOUT_MS = 8000;
const allowInsecure = () => process.env.NODE_ENV !== 'production';

/**
 * Webhooks of the partner API: Humely tells the reseller's software (PSA, CRM) what happened. Each delivery is signed, retried with a growing delay, and
 * recorded. Because OUR server calls an address chosen by a customer: HTTPS to a public address only in production (checked when it is saved AND, on the
 * resolved IP, before every call), redirects are never followed, the answer body is never read back, and a webhook that keeps failing switches itself off.
 */
@Injectable()
export class PartnerWebhooksService {
  private readonly logger = new Logger(PartnerWebhooksService.name);

  constructor(private readonly database: DatabaseService, private readonly audit: AuditService) {}

  async list(userId: string) {
    const rows = await this.database.client.select().from(partnerWebhooks).where(eq(partnerWebhooks.userId, userId)).orderBy(partnerWebhooks.createdAt);
    return rows.map((w) => ({ id: w.id, url: w.url, events: cleanEvents(w.events), enabled: w.enabled, consecutiveFailures: w.consecutiveFailures, disabledReason: w.disabledReason, createdAt: w.createdAt.toISOString() }));
  }

  private async own(userId: string, id: string) {
    const [w] = await this.database.client.select().from(partnerWebhooks).where(and(eq(partnerWebhooks.id, id), eq(partnerWebhooks.userId, userId)));
    if (!w) throw new NotFoundException('Webhook introuvable.');
    return w;
  }

  async create(userId: string, actorEmail: string, input: { url: string; events: unknown }) {
    const [u] = await this.database.client.select({ ok: users.canCreateOrganizations }).from(users).where(eq(users.id, userId));
    if (!u?.ok) throw new BadRequestException('Les webhooks sont réservés aux comptes revendeur.');
    const check = checkWebhookUrl(input.url, allowInsecure());
    if (!check.ok) throw new BadRequestException(check.reason);
    const events = cleanEvents(input.events);
    if (events.length === 0) throw new BadRequestException('Choisissez au moins un événement.');
    const [{ n }] = await this.database.client.select({ n: sql<number>`count(*)::int` }).from(partnerWebhooks).where(eq(partnerWebhooks.userId, userId));
    if (Number(n) >= MAX_WEBHOOKS_PER_ACCOUNT) throw new ConflictException(`Au plus ${MAX_WEBHOOKS_PER_ACCOUNT} webhooks.`);
    const secret = newSecret(randomBytes(24));
    const [row] = await this.database.client.insert(partnerWebhooks).values({ userId, url: check.url.toString(), secretEncrypted: encryptSecret(secret, 'webhook'), events }).returning();
    await this.audit.record({ organizationId: null, actorEmail, action: 'PARTNER_WEBHOOK_CREATED', resourceType: 'partner_webhook', resourceId: row.id, metadata: { host: check.url.host, events } });
    return { id: row.id, url: row.url, events, enabled: true, secret };
  }

  async update(userId: string, actorEmail: string, id: string, input: { enabled?: boolean; events?: unknown }) {
    const w = await this.own(userId, id);
    const set: Partial<typeof partnerWebhooks.$inferInsert> = {};
    if (input.events !== undefined) { const events = cleanEvents(input.events); if (events.length === 0) throw new BadRequestException('Choisissez au moins un événement.'); set.events = events; }
    // Turning a switched-off webhook back on starts its count over.
    if (input.enabled !== undefined) { set.enabled = input.enabled; if (input.enabled) { set.consecutiveFailures = 0; set.disabledReason = null; } }
    if (Object.keys(set).length > 0) await this.database.client.update(partnerWebhooks).set(set).where(eq(partnerWebhooks.id, w.id));
    await this.audit.record({ organizationId: null, actorEmail, action: 'PARTNER_WEBHOOK_UPDATED', resourceType: 'partner_webhook', resourceId: id, metadata: { enabled: input.enabled, events: set.events } });
    return (await this.list(userId)).find((x) => x.id === id);
  }

  async remove(userId: string, actorEmail: string, id: string) {
    const w = await this.own(userId, id);
    await this.database.client.delete(partnerWebhooks).where(eq(partnerWebhooks.id, w.id));
    await this.audit.record({ organizationId: null, actorEmail, action: 'PARTNER_WEBHOOK_DELETED', resourceType: 'partner_webhook', resourceId: id, metadata: { host: new URL(w.url).host } });
    return { deleted: true };
  }

  async deliveries(userId: string, id: string) {
    await this.own(userId, id);
    const rows = await this.database.client.select().from(partnerWebhookDeliveries).where(eq(partnerWebhookDeliveries.webhookId, id)).orderBy(desc(partnerWebhookDeliveries.createdAt)).limit(30);
    return rows.map((d) => ({ id: d.id, event: d.event, status: d.status, attempts: d.attempts, responseStatus: d.responseStatus, lastError: d.lastError, createdAt: d.createdAt.toISOString(), deliveredAt: d.deliveredAt?.toISOString() ?? null, nextAttemptAt: d.status === 'PENDING' ? d.nextAttemptAt.toISOString() : null }));
  }

  /** A test event, sent now: what the receiver must answer 2xx to. */
  async ping(userId: string, id: string) {
    const w = await this.own(userId, id);
    const deliveryId = await this.enqueue(w.id, 'ping', { message: 'Test de webhook Humely.' });
    await this.attempt(deliveryId);
    return (await this.deliveries(userId, id)).find((d) => d.id === deliveryId);
  }

  /** Re-sends a delivery that failed for good (or is waiting), now. */
  async redeliver(userId: string, webhookId: string, deliveryId: string) {
    await this.own(userId, webhookId);
    const [d] = await this.database.client.update(partnerWebhookDeliveries).set({ status: 'PENDING', attempts: 0, nextAttemptAt: new Date(Date.now() + 5 * 60_000) }).where(and(eq(partnerWebhookDeliveries.id, deliveryId), eq(partnerWebhookDeliveries.webhookId, webhookId))).returning({ id: partnerWebhookDeliveries.id });
    if (!d) throw new NotFoundException('Envoi introuvable.');
    await this.attempt(d.id);
    return (await this.deliveries(userId, webhookId)).find((x) => x.id === deliveryId);
  }

  // ── Emitting ─────────────────────────────────────────────────────────────────────────────────────────────────────────────────

  private async enqueue(webhookId: string, event: WebhookEvent, data: Record<string, unknown>): Promise<string> {
    const id = randomUUID();
    await this.database.client.insert(partnerWebhookDeliveries).values({ id, webhookId, event, payload: buildEnvelope(id, event, data), nextAttemptAt: new Date(Date.now() + 5 * 60_000) });
    return id;
  }

  /** Tells every enabled webhook of the account that subscribed. Never throws into the action that caused it: a webhook problem is not the user's. */
  async emit(userId: string, event: WebhookEvent, data: Record<string, unknown>): Promise<void> {
    try {
      const hooks = await this.database.client.select().from(partnerWebhooks).where(and(eq(partnerWebhooks.userId, userId), eq(partnerWebhooks.enabled, true)));
      for (const w of hooks.filter((h) => cleanEvents(h.events).includes(event))) {
        const id = await this.enqueue(w.id, event, data);
        void this.attempt(id).catch((e: Error) => this.logger.warn(`webhook delivery ${id}: ${e.message}`));
      }
    } catch (error) {
      this.logger.warn(`webhook emit failed (${event}): ${(error as Error).message}`);
    }
  }

  // ── Delivering ───────────────────────────────────────────────────────────────────────────────────────────────────────────────

  /** Before the call, in production: the NAME must resolve only to public addresses (a public name pointing at 10.0.0.5 is refused). */
  private async assertPublicHost(url: URL): Promise<void> {
    if (allowInsecure()) return;
    const answers = await lookup(url.hostname, { all: true });
    if (answers.length === 0 || answers.some((a) => isPrivateAddress(a.address))) throw new Error('adresse non publique');
  }

  async attempt(deliveryId: string): Promise<void> {
    const [d] = await this.database.client.select().from(partnerWebhookDeliveries).where(eq(partnerWebhookDeliveries.id, deliveryId));
    if (!d || d.status === 'DELIVERED') return;
    const [w] = await this.database.client.select().from(partnerWebhooks).where(eq(partnerWebhooks.id, d.webhookId));
    if (!w || !w.enabled) { await this.database.client.update(partnerWebhookDeliveries).set({ status: 'FAILED', lastError: 'webhook désactivé' }).where(eq(partnerWebhookDeliveries.id, d.id)); return; }

    const body = JSON.stringify(d.payload);
    let responseStatus: number | null = null;
    let error: string | null = null;
    try {
      const url = new URL(w.url);
      const check = checkWebhookUrl(w.url, allowInsecure());
      if (!check.ok) throw new Error(check.reason);
      await this.assertPublicHost(url);
      const response = await fetch(url, {
        method: 'POST', redirect: 'manual', signal: AbortSignal.timeout(TIMEOUT_MS),
        headers: { 'Content-Type': 'application/json', 'User-Agent': 'Humely-Webhooks/1', 'X-Humely-Event': d.event, 'X-Humely-Delivery': d.id, 'X-Humely-Signature': signPayload(decryptSecret(w.secretEncrypted, 'webhook'), body) },
        body,
      });
      responseStatus = response.status;
      // The answer's body is never read: a receiver cannot make us hold or log what it sends back.
      void response.body?.cancel().catch(() => undefined);
      if (response.status < 200 || response.status >= 300) error = response.status >= 300 && response.status < 400 ? 'redirection non suivie' : `réponse ${response.status}`;
    } catch (cause) {
      error = (cause as Error).name === 'TimeoutError' ? 'délai dépassé' : ((cause as Error).message ?? 'erreur').slice(0, 120);
    }

    const attempts = d.attempts + 1;
    if (!error) {
      await this.database.client.update(partnerWebhookDeliveries).set({ status: 'DELIVERED', attempts, responseStatus, lastError: null, deliveredAt: new Date() }).where(eq(partnerWebhookDeliveries.id, d.id));
      await this.database.client.update(partnerWebhooks).set({ consecutiveFailures: 0 }).where(eq(partnerWebhooks.id, w.id));
      return;
    }
    const next = nextAttemptAt(attempts);
    await this.database.client.update(partnerWebhookDeliveries).set({ status: next ? 'PENDING' : 'FAILED', attempts, responseStatus, lastError: error, nextAttemptAt: next ?? d.nextAttemptAt }).where(eq(partnerWebhookDeliveries.id, d.id));
    const failures = w.consecutiveFailures + 1;
    await this.database.client.update(partnerWebhooks).set(failures >= DISABLE_AFTER_FAILURES ? { consecutiveFailures: failures, enabled: false, disabledReason: `Désactivé après ${failures} échecs d’affilée` } : { consecutiveFailures: failures }).where(eq(partnerWebhooks.id, w.id));
  }

  /** Every minute: the deliveries whose retry is due. */
  @Cron('* * * * *')
  async retryDue(): Promise<void> {
    if (!this.database.enabled) return;
    const due = await this.database.client.select({ id: partnerWebhookDeliveries.id }).from(partnerWebhookDeliveries).where(and(eq(partnerWebhookDeliveries.status, 'PENDING'), lte(partnerWebhookDeliveries.nextAttemptAt, new Date()))).limit(50);
    for (const { id } of due) await this.attempt(id).catch((e: Error) => this.logger.warn(`webhook retry ${id}: ${e.message}`));
  }
}
