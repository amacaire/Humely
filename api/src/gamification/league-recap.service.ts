import { BrandingService } from '../organizations/branding.service';
import { BadRequestException, GoneException, HttpStatus, Injectable, Logger } from '@nestjs/common';
import { and, eq, inArray, isNull, sql } from 'drizzle-orm';
import { AppException } from '../common/app-exception';
import { generateSecureToken, hashToken } from '../common/tokens';
import { DatabaseService } from '../db/database.service';
import { employees, leagueRecapEmails, organizations } from '../db/schema';
import { EmailService } from '../campaigns/email.service';
import { EmployeePortalService } from '../employees/employee-portal.service';
import { XP_LABELS, isSeasonClosed, parseSeasonKey, previousSeasonKey, recentSeasonKeys, seasonKeyOf, seasonLabel, shiftSeasonKey, type XpEventType } from './engine';
import { GamificationService } from './gamification.service';
import { LeagueSeasonService } from './league-season.service';
import { recapActions, renderLeagueRecapEmail, type LeagueRecapData } from './league-recap-email';
import { TeamChallengesService } from './team-challenges.service';

/** A recap link stays usable this long (open measure, "Mon espace" button, unsubscribe page). */
const LINK_TTL_DAYS = 180;
/** Closed seasons a recap can still be sent for. */
const SENDABLE_MONTHS = 3;
const NO_SMTP = 'Aucun serveur SMTP n’est configuré pour votre organisation. Renseignez-le dans Paramètres > SMTP avant d’envoyer le récapitulatif.';

export type RecapAudience = 'ACTIVE' | 'ALL';

const apiBase = () => (process.env.API_URL ?? 'http://localhost:3001').replace(/\/+$/, '');
const appBase = () => (process.env.APP_URL ?? 'http://localhost:3000').replace(/\/+$/, '');
export const recapLinks = (rawToken: string, trackOpens: boolean) => ({
  spaceUrl: `${apiBase()}/api/v1/public/league-recap/${rawToken}/go`,
  unsubscribeUrl: `${appBase()}/recap/${rawToken}`,
  pixelUrl: trackOpens ? `${apiBase()}/api/v1/public/league-recap/${rawToken}/open.gif` : null,
});

/**
 * The end-of-season recap of the Cyber League, sent MANUALLY by a manager for one closed month (the pilot: one send, then read the
 * figures). Idempotent per person and month (unique row), never to someone who unsubscribed, never to an inactive or erased person.
 * Opens are measured only if the sender chose it (an image in the e-mail, announced in it); clicks on "Voir mon espace" always.
 */
@Injectable()
export class LeagueRecapService {
  private readonly logger = new Logger(LeagueRecapService.name);
  private readonly running = new Set<string>();

  constructor(
    private readonly database: DatabaseService,
    private readonly gamification: GamificationService,
    private readonly seasons: LeagueSeasonService,
    private readonly teamChallenges: TeamChallengesService,
    private readonly email: EmailService,
    private readonly portal: EmployeePortalService,
    private readonly branding: BrandingService,
  ) {}

  private async closedKeys(organizationId: string, now = new Date()) {
    const tz = await this.gamification.timeZoneOf(organizationId);
    const last = previousSeasonKey(seasonKeyOf(now, tz));
    return recentSeasonKeys(last, SENDABLE_MONTHS).reverse();
  }

  private async orgName(organizationId: string) {
    const [org] = await this.database.client.select({ name: organizations.name }).from(organizations).where(eq(organizations.id, organizationId));
    return org?.name ?? '';
  }

  private async assertSendable(organizationId: string, key: string) {
    const settings = await this.gamification.settingsInForce(organizationId);
    if (!settings.enabled || !settings.xp) throw new BadRequestException('La Cyber League (points) n’est pas activée.');
    if (!(await this.closedKeys(organizationId)).includes(key)) throw new BadRequestException(`Le récapitulatif porte sur un mois terminé parmi les ${SENDABLE_MONTHS} derniers.`);
  }

  /** The data of one person's recap, from the season facts (shared by the send and the test). */
  private async dataFor(organizationId: string, key: string, facts: NonNullable<Awaited<ReturnType<LeagueSeasonService['recapFacts']>>>, person: { id: string; firstName: string }, links: ReturnType<typeof recapLinks>, orgName: string): Promise<LeagueRecapData> {
    const p = facts.person(person.id);
    const challenges = await this.teamChallenges.list(organizationId, { seasonKey: key, viewerId: person.id });
    return {
      orgName, firstName: person.firstName, seasonLabel: seasonLabel(key), nextSeasonLabel: seasonLabel(shiftSeasonKey(key, 1)),
      score: p.score, previousScore: p.previousScore, actions: recapActions(p.counted), rank: p.rank, onPodium: p.onPodium, title: p.title,
      collective: facts.collective ? { percent: facts.collective.percent, target: facts.collective.target, reached: facts.collective.reached } : null,
      teamChallenges: challenges.rows.filter((c) => c.status === 'REACHED' || c.status === 'MISSED').map((c) => ({ title: c.title, reached: c.status === 'REACHED' })),
      ...links,
    };
  }

  /** Who would receive it: active people who did not unsubscribe — those who scored this month (default), or everyone. */
  private async audienceOf(organizationId: string, facts: NonNullable<Awaited<ReturnType<LeagueSeasonService['recapFacts']>>>, audience: RecapAudience) {
    const people = await this.database.client
      .select({ id: employees.id, email: employees.email, firstName: employees.firstName })
      .from(employees)
      .where(and(eq(employees.organizationId, organizationId), isNull(employees.deletedAt), eq(employees.status, 'ACTIVE'), eq(employees.leagueRecapOptOut, false)));
    return audience === 'ALL' ? people : people.filter((p) => facts.person(p.id).score > 0);
  }

  /** The send screen: sendable months, how many would receive each, and the figures of what was already sent. */
  async overview(organizationId: string) {
    const keys = await this.closedKeys(organizationId);
    const rows = await this.database.client
      .select({
        seasonKey: leagueRecapEmails.seasonKey,
        total: sql<number>`count(*)::int`,
        sent: sql<number>`(count(*) filter (where ${leagueRecapEmails.status} = 'SENT'))::int`,
        failed: sql<number>`(count(*) filter (where ${leagueRecapEmails.status} = 'FAILED'))::int`,
        pending: sql<number>`(count(*) filter (where ${leagueRecapEmails.status} in ('QUEUED', 'SENDING')))::int`,
        tracked: sql<number>`(count(*) filter (where ${leagueRecapEmails.status} = 'SENT' and ${leagueRecapEmails.trackOpens}))::int`,
        opened: sql<number>`(count(*) filter (where ${leagueRecapEmails.status} = 'SENT' and ${leagueRecapEmails.trackOpens} and ${leagueRecapEmails.openedAt} is not null))::int`,
        clicked: sql<number>`(count(*) filter (where ${leagueRecapEmails.status} = 'SENT' and ${leagueRecapEmails.clickedAt} is not null))::int`,
        // Stored as UTC wall-clock: returned as an explicit UTC ISO string.
        firstSentAt: sql<string | null>`to_char(min(${leagueRecapEmails.sentAt}), 'YYYY-MM-DD"T"HH24:MI:SS"Z"')`,
      })
      .from(leagueRecapEmails)
      .where(eq(leagueRecapEmails.organizationId, organizationId))
      .groupBy(leagueRecapEmails.seasonKey);
    const [optOut] = await this.database.client.select({ n: sql<number>`count(*)::int` }).from(employees).where(and(eq(employees.organizationId, organizationId), isNull(employees.deletedAt), eq(employees.leagueRecapOptOut, true)));
    const sender = await this.email.senderFor(organizationId);
    const months = [];
    for (const key of keys) {
      const facts = await this.seasons.recapFacts(organizationId, key);
      const active = facts ? (await this.audienceOf(organizationId, facts, 'ACTIVE')).length : 0;
      const all = facts ? (await this.audienceOf(organizationId, facts, 'ALL')).length : 0;
      const stats = rows.find((r) => r.seasonKey === key) ?? null;
      months.push({ key, label: seasonLabel(key), audience: { ACTIVE: active, ALL: all }, stats });
    }
    return { months, unsubscribed: optOut?.n ?? 0, smtpConfigured: sender.mode !== 'none', senderEmail: sender.fromEmail };
  }

  /** What the e-mail looks like, on sample figures (a manager never previews a named colleague's figures). */
  async preview(organizationId: string, key: string) {
    if (!parseSeasonKey(key)) throw new BadRequestException('Mois invalide.');
    const sample: LeagueRecapData = {
      orgName: await this.orgName(organizationId), firstName: 'Camille', seasonLabel: seasonLabel(key), nextSeasonLabel: seasonLabel(shiftSeasonKey(key, 1)),
      score: 128, previousScore: 95, actions: [{ label: XP_LABELS.PHISHING_REPORTED, count: 2 }, { label: XP_LABELS.TRAINING_COMPLETED, count: 1 }, { label: XP_LABELS.SIMULATION_AVOIDED, count: 1 }],
      rank: null, onPodium: false, title: false, collective: { percent: 42, target: 50, reached: false }, teamChallenges: [],
      ...recapLinks('apercu', false),
    };
    return renderLeagueRecapEmail(sample);
  }

  /** A test to the signed-in user's own address: their own figures if they are also an employee, sample figures otherwise. */
  async sendTest(organizationId: string, key: string, user: { email: string }) {
    await this.assertSendable(organizationId, key);
    const sender = await this.email.senderFor(organizationId);
    if (sender.mode === 'none') throw new AppException('SMTP_NOT_CONFIGURED', NO_SMTP, HttpStatus.CONFLICT);
    const employeeId = await this.seasons.employeeIdByEmail(organizationId, user.email);
    const facts = (await this.seasons.recapFacts(organizationId, key))!;
    const links = recapLinks('test', false);
    const rendered = employeeId
      ? renderLeagueRecapEmail(await this.dataFor(organizationId, key, facts, { id: employeeId, firstName: (await this.firstName(employeeId)) ?? '' }, links, await this.orgName(organizationId)))
      : await this.preview(organizationId, key);
    const result = await this.email.sendTransactional({ organizationId, to: user.email, subject: `[Test] ${rendered.subject}`, html: rendered.html, text: rendered.text });
    return { delivered: result.delivered, to: user.email, sample: !employeeId };
  }

  private async firstName(employeeId: string) {
    const [row] = await this.database.client.select({ firstName: employees.firstName }).from(employees).where(eq(employees.id, employeeId));
    return row?.firstName ?? null;
  }

  /**
   * Sends the recap of a closed month. Rows are created first (one per person, the unique index makes a second click a no-op for
   * everyone already done), then e-mailed in the background; the screen reads the progress from the rows. A row left QUEUED or
   * FAILED by an earlier run is retried with a fresh link; a SENT one never again.
   */
  async send(organizationId: string, key: string, opts: { audience: RecapAudience; trackOpens: boolean; userId: string }) {
    await this.assertSendable(organizationId, key);
    const sender = await this.email.senderFor(organizationId);
    if (sender.mode === 'none') throw new AppException('SMTP_NOT_CONFIGURED', NO_SMTP, HttpStatus.CONFLICT);
    const lock = `${organizationId}:${key}`;
    if (this.running.has(lock)) throw new AppException('RECAP_IN_PROGRESS', 'Un envoi de ce récapitulatif est déjà en cours.', HttpStatus.CONFLICT);
    const facts = (await this.seasons.recapFacts(organizationId, key))!;
    const people = await this.audienceOf(organizationId, facts, opts.audience);
    const db = this.database.client;
    const existing = people.length
      ? await db.select({ employeeId: leagueRecapEmails.employeeId, status: leagueRecapEmails.status }).from(leagueRecapEmails).where(and(eq(leagueRecapEmails.organizationId, organizationId), eq(leagueRecapEmails.seasonKey, key), inArray(leagueRecapEmails.employeeId, people.map((p) => p.id))))
      : [];
    const done = new Set(existing.filter((e) => e.status === 'SENT' || e.status === 'SENDING').map((e) => e.employeeId));
    const todo: { person: (typeof people)[number]; token: string }[] = [];
    for (const person of people) {
      if (done.has(person.id)) continue;
      const token = generateSecureToken();
      const values = { organizationId, employeeId: person.id, seasonKey: key, tokenHash: hashToken(token), status: 'QUEUED', trackOpens: opts.trackOpens, createdBy: opts.userId };
      // Retry of a QUEUED/FAILED row: new link (the previous raw token is gone), same row. Never touches a SENT one.
      const [row] = await db
        .insert(leagueRecapEmails)
        .values(values)
        .onConflictDoUpdate({ target: [leagueRecapEmails.organizationId, leagueRecapEmails.employeeId, leagueRecapEmails.seasonKey], set: { tokenHash: values.tokenHash, status: 'QUEUED', trackOpens: opts.trackOpens, error: null }, setWhere: sql`${leagueRecapEmails.status} in ('QUEUED', 'FAILED')` })
        .returning({ id: leagueRecapEmails.id });
      if (row) todo.push({ person, token });
    }
    this.running.add(lock);
    void this.deliver(organizationId, key, facts, todo, opts.trackOpens).finally(() => this.running.delete(lock));
    return { queued: todo.length, alreadySent: done.size, audience: people.length };
  }

  private async deliver(organizationId: string, key: string, facts: NonNullable<Awaited<ReturnType<LeagueSeasonService['recapFacts']>>>, todo: { person: { id: string; email: string; firstName: string }; token: string }[], trackOpens: boolean) {
    const orgName = await this.orgName(organizationId);
    const logo = await this.branding.emailLogo(organizationId).catch(() => null);
    const db = this.database.client;
    for (const { person, token } of todo) {
      // Claim the row: two concurrent senders can never e-mail the same person twice.
      const [claimed] = await db.update(leagueRecapEmails).set({ status: 'SENDING' }).where(and(eq(leagueRecapEmails.tokenHash, hashToken(token)), eq(leagueRecapEmails.status, 'QUEUED'))).returning({ id: leagueRecapEmails.id });
      if (!claimed) continue;
      try {
        const rendered = renderLeagueRecapEmail({ ...(await this.dataFor(organizationId, key, facts, person, recapLinks(token, trackOpens), orgName)), logoCid: logo?.cid ?? null });
        const result = await this.email.sendTransactional({ organizationId, to: person.email, subject: rendered.subject, html: rendered.html, text: rendered.text, attachments: logo ? [logo.attachment] : undefined });
        if (!result.delivered) throw new Error('Aucun transport SMTP disponible');
        await db.update(leagueRecapEmails).set({ status: 'SENT', sentAt: new Date(), error: null }).where(eq(leagueRecapEmails.id, claimed.id));
      } catch (error) {
        this.logger.warn(`league recap not sent (org=${organizationId}, season=${key}): ${(error as Error).message}`);
        await db.update(leagueRecapEmails).set({ status: 'FAILED', error: (error as Error).message.slice(0, 300) }).where(eq(leagueRecapEmails.id, claimed.id));
      }
    }
  }

  // ---------------------------------------------------------------------------------------------
  // Public side (the links of the e-mail): the raw token is the only identifier
  // ---------------------------------------------------------------------------------------------

  private async resolve(rawToken: string) {
    const [row] = await this.database.client
      .select({ id: leagueRecapEmails.id, organizationId: leagueRecapEmails.organizationId, employeeId: leagueRecapEmails.employeeId, trackOpens: leagueRecapEmails.trackOpens, sentAt: leagueRecapEmails.sentAt, status: leagueRecapEmails.status, openedAt: leagueRecapEmails.openedAt, clickedAt: leagueRecapEmails.clickedAt, employee: employees, orgActive: organizations.isActive, orgName: organizations.name })
      .from(leagueRecapEmails)
      .innerJoin(employees, eq(employees.id, leagueRecapEmails.employeeId))
      .innerJoin(organizations, eq(organizations.id, leagueRecapEmails.organizationId))
      .where(eq(leagueRecapEmails.tokenHash, hashToken(rawToken)));
    const expired = row?.sentAt ? Date.now() - row.sentAt.getTime() > LINK_TTL_DAYS * 86_400_000 : false;
    if (!row || row.status !== 'SENT' || !row.orgActive || row.employee.deletedAt || row.employee.organizationId !== row.organizationId || expired) return null;
    return row;
  }

  /** The open-measure image: records the first open (only for an e-mail sent with the measure on). Never fails. */
  async markOpened(rawToken: string) {
    const row = await this.resolve(rawToken).catch(() => null);
    if (row && row.trackOpens && !row.openedAt) await this.database.client.update(leagueRecapEmails).set({ openedAt: new Date() }).where(and(eq(leagueRecapEmails.id, row.id), isNull(leagueRecapEmails.openedAt)));
  }

  /** "Voir mon espace" in the e-mail. Mail scanners follow links, so this GET changes nothing: it opens the page holding the real button. */
  go(rawToken: string): string {
    return `${appBase()}/recap/${encodeURIComponent(rawToken)}`;
  }

  /** The button on that page: the first press is the click that gets counted, and it opens the space with a short-lived link. */
  async openSpace(rawToken: string) {
    const row = await this.resolve(rawToken);
    if (!row || row.employee.status !== 'ACTIVE') throw new GoneException({ statusCode: 410, code: 'INVALID', message: 'Ce lien n’est plus valide.' });
    if (!row.clickedAt) await this.database.client.update(leagueRecapEmails).set({ clickedAt: new Date() }).where(and(eq(leagueRecapEmails.id, row.id), isNull(leagueRecapEmails.clickedAt)));
    return this.portal.linkFrom(row.organizationId, row.employeeId, 'RECAP');
  }

  async status(rawToken: string) {
    const row = await this.resolve(rawToken);
    if (!row) throw new GoneException({ statusCode: 410, code: 'INVALID', message: 'Ce lien n’est plus valide.' });
    return { orgName: row.orgName, firstName: row.employee.firstName, unsubscribed: row.employee.leagueRecapOptOut };
  }

  async setSubscribed(rawToken: string, subscribed: boolean) {
    const row = await this.resolve(rawToken);
    if (!row) throw new GoneException({ statusCode: 410, code: 'INVALID', message: 'Ce lien n’est plus valide.' });
    await this.database.client.update(employees).set({ leagueRecapOptOut: !subscribed }).where(and(eq(employees.id, row.employeeId), eq(employees.organizationId, row.organizationId)));
    return { unsubscribed: !subscribed };
  }

  /** Exported for tests of the month rule. */
  static isClosed = isSeasonClosed;
}
