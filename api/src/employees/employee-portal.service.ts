import { BrandingService } from '../organizations/branding.service';
import { BEHAVIORS } from '../risk/engine/behaviors';
import { mkdir, writeFile } from 'fs/promises';
import { randomUUID } from 'crypto';
import { join } from 'path';
import { reencodeImage } from '../common/avatar-image';
import { UPLOADS_DIR } from '../common/storage-paths';
import { MAX_AVATAR_BYTES, validateAvatar } from './avatar';
import { removeStoredAvatar } from './avatar-storage';
import { BadRequestException, ConflictException, GoneException, Injectable, Logger, NotFoundException } from '@nestjs/common';
import { and, desc, eq, gte, isNotNull, isNull, lt, ne, or, sql } from 'drizzle-orm';
import { AuditService } from '../audit/audit.service';
import { generateSecureToken, hashToken } from '../common/tokens';
import { EmailService } from '../campaigns/email.service';
import { DatabaseService } from '../db/database.service';
import { employeePortalLinks, employees, organizations, trainingAssignments, trainingModules, trainingVersions } from '../db/schema';
import { effectiveSettings } from '../gamification/engine';
import { GamificationQueryService } from '../gamification/gamification-query.service';
import { GamificationService } from '../gamification/gamification.service';
import { LeaderboardService } from '../gamification/leaderboard.service';
import { LeagueSeasonService } from '../gamification/league-season.service';
import { sanitizeContacts } from '../organizations/contacts';
import { RiskHealthService } from '../risk/risk-health.service';
import { appBaseUrl } from '../training/course-invite.service';
import { renderPortalLinkEmail, renderPortalLinksEmail } from './portal-link-email';
import { MAX_LINK_REQUESTS_PER_HOUR, MAX_ORGANISATIONS_PER_REQUEST, distinctNames, linkExpiry, linkState, normalizeEmail, type PortalLinkSource } from './portal-link';

/**
 * "Mon espace" — the employee's aggregating home. It reads the same underlying data through the services that already own it
 * (gamification, risk, training) and links out to the existing token-based pages for anything that needs real interaction.
 *
 * No account, no password: possession of a raw link token (hashed at rest) is the credential, and it resolves directly to one
 * `employeeId` + `organizationId`, never accepted from the client. A person may hold several links: using one never cuts another,
 * each expires (portal-link.ts) and can be revoked.
 *
 * A simulation e-mail is meant to be forwarded to IT, so its token never opens this space: from there the link goes by e-mail to
 * the person's own address (`sendLinkTo`). Only a course or a recap can hand out a link directly, and a short-lived one.
 */
const PORTAL_ACTOR = 'Lien personnel « Mon espace »';

@Injectable()
export class EmployeePortalService {
  private readonly logger = new Logger(EmployeePortalService.name);

  constructor(
    private readonly database: DatabaseService,
    private readonly gamification: GamificationService,
    private readonly gamificationQuery: GamificationQueryService,
    private readonly riskHealth: RiskHealthService,
    private readonly leaderboard: LeaderboardService,
    private readonly seasons: LeagueSeasonService,
    private readonly branding: BrandingService,
    private readonly email: EmailService,
    private readonly audit: AuditService,
  ) {}

  private get db() {
    return this.database.client;
  }

  /** Token → (organisation, employee). Same shape and same "teach nothing" error as every other public resolver. */
  async resolveToken(rawToken: string) {
    const [row] = await this.db
      .select({ link: employeePortalLinks, employee: employees, organization: organizations })
      .from(employeePortalLinks)
      .innerJoin(employees, eq(employees.id, employeePortalLinks.employeeId))
      .innerJoin(organizations, eq(organizations.id, employees.organizationId))
      .where(eq(employeePortalLinks.tokenHash, hashToken(rawToken)));
    const invalid = !row || !row.organization.isActive || row.employee.deletedAt || row.employee.status !== 'ACTIVE' || row.link.organizationId !== row.organization.id;
    if (invalid || linkState(row.link, new Date()) === 'REVOKED') throw new GoneException({ statusCode: 410, code: 'INVALID', message: 'Ce lien n’est plus valide.' });
    if (linkState(row.link, new Date()) === 'EXPIRED') throw new GoneException({ statusCode: 410, code: 'EXPIRED', message: 'Ce lien a expiré.' });
    return { organizationId: row.organization.id, employeeId: row.employee.id, firstName: row.employee.firstName, lastName: row.employee.lastName, linkId: row.link.id, linkExpiresAt: row.link.expiresAt };
  }

  /** What happened on a person's space, for a later inquiry. Who acted is unknown by nature (whoever holds the link); never a token in here. */
  private trace(organizationId: string, employeeId: string, action: string, metadata?: Record<string, unknown>) {
    return this.audit.record({ organizationId, actorEmail: PORTAL_ACTOR, action, resourceType: 'employee', resourceId: employeeId, metadata });
  }

  private async issue(organizationId: string, employeeId: string, source: PortalLinkSource): Promise<string> {
    const token = generateSecureToken();
    const now = new Date();
    // Rows that can no longer open anything are only clutter (each person's request budget looks at the last hour only).
    await this.db.delete(employeePortalLinks).where(and(eq(employeePortalLinks.employeeId, employeeId), or(lt(employeePortalLinks.expiresAt, now), isNotNull(employeePortalLinks.revokedAt))));
    await this.db.insert(employeePortalLinks).values({ organizationId, employeeId, tokenHash: hashToken(token), source, expiresAt: linkExpiry(source, now) });
    return token;
  }

  /** A short-lived link, for a page the person is using right now: a course they just finished, or a recap e-mail (by POST only). */
  async linkFrom(organizationId: string, employeeId: string, source: 'COURSE' | 'RECAP') {
    const token = await this.issue(organizationId, employeeId, source);
    await this.trace(organizationId, employeeId, 'PORTAL_LINK_ISSUED', { source });
    return { path: `/mon-espace/${token}` };
  }

  /** Links already cut do not count: someone whose links were just revoked must be able to get a new one. */
  private async overBudget(employeeId: string): Promise<boolean> {
    const hourAgo = new Date(Date.now() - 3_600_000);
    const [{ recent }] = await this.db.select({ recent: sql<number>`count(*)::int` }).from(employeePortalLinks).where(and(eq(employeePortalLinks.employeeId, employeeId), eq(employeePortalLinks.source, 'EMAIL_REQUEST'), isNull(employeePortalLinks.revokedAt), gte(employeePortalLinks.createdAt, hourAgo)));
    return recent >= MAX_LINK_REQUESTS_PER_HOUR;
  }

  /**
   * Sends a fresh link to the person's OWN address. Whoever triggers this learns nothing and gains nothing: the link only reaches the
   * mailbox on file. Within the hourly budget, a repeat is silently absorbed. Returns whether a message is on its way.
   */
  async sendLinkTo(organizationId: string, employeeId: string): Promise<{ sent: boolean; devPath?: string }> {
    const [person] = await this.db
      .select({ email: employees.email, firstName: employees.firstName, orgName: organizations.name })
      .from(employees)
      .innerJoin(organizations, eq(organizations.id, employees.organizationId))
      .where(and(eq(employees.id, employeeId), eq(employees.organizationId, organizationId), eq(employees.status, 'ACTIVE'), isNull(employees.deletedAt), eq(organizations.isActive, true)));
    if (!person) return { sent: false };
    if (await this.overBudget(employeeId)) return { sent: true };

    const token = await this.issue(organizationId, employeeId, 'EMAIL_REQUEST');
    const devPath = process.env.NODE_ENV !== 'production' ? `/mon-espace/${token}` : undefined;
    try {
      const logo = await this.branding.emailLogo(organizationId).catch(() => null);
      const mail = renderPortalLinkEmail({ orgName: person.orgName, firstName: person.firstName, url: `${appBaseUrl()}/mon-espace/${token}`, logoCid: logo?.cid ?? null });
      const result = await this.email.sendTransactional({ organizationId, to: person.email, subject: mail.subject, html: mail.html, text: mail.text, attachments: logo ? [logo.attachment] : undefined });
      if (result.delivered) {
        await this.trace(organizationId, employeeId, 'PORTAL_LINK_SENT');
        return { sent: true, devPath };
      }
    } catch (cause) {
      this.logger.warn(`portal link e-mail failed (employee ${employeeId}): ${cause instanceof Error ? cause.message : 'unknown'}`);
    }
    // Nobody received this link: it must not stay alive.
    await this.db.delete(employeePortalLinks).where(eq(employeePortalLinks.tokenHash, hashToken(token)));
    return { sent: false };
  }

  /**
   * "Recevoir mon lien": the answer never depends on the address, and neither does its timing (the work happens after responding). `organizationSlug` is the hint carried by the
   * e-mail the person came from (`/mon-espace?o=`): with it, only THAT organisation's link is sent; without it, an address known to several organisations gets ONE e-mail
   * with a button for each (never several e-mails nobody can tell apart).
   */
  requestLinkByEmail(rawEmail: string, organizationSlug?: string | null) {
    void this.deliverRequestedLinks(normalizeEmail(rawEmail), organizationSlug ?? null).catch((cause) => this.logger.warn(`portal link request failed: ${cause instanceof Error ? cause.message : 'unknown'}`));
    return { requested: true };
  }

  private async deliverRequestedLinks(email: string, organizationSlug: string | null) {
    const people = await this.db
      .select({ id: employees.id, organizationId: employees.organizationId, address: employees.email, firstName: employees.firstName, orgName: organizations.name })
      .from(employees)
      .innerJoin(organizations, eq(organizations.id, employees.organizationId))
      .where(and(eq(sql`lower(${employees.email})`, email), eq(employees.status, 'ACTIVE'), isNull(employees.deletedAt), eq(organizations.isActive, true), organizationSlug ? eq(organizations.slug, organizationSlug) : undefined))
      .orderBy(organizations.name, organizations.createdAt)
      .limit(MAX_ORGANISATIONS_PER_REQUEST);
    if (people.length === 1) await this.sendLinkTo(people[0].organizationId, people[0].id);
    else if (people.length > 1) await this.sendLinksTogether(people);
  }

  /** One e-mail, one button per organisation. Each link is minted under the same hourly budget; if the mail does not leave, none of them stays alive. */
  private async sendLinksTogether(people: Array<{ id: string; organizationId: string; address: string; firstName: string; orgName: string }>) {
    const names = distinctNames(people.map((p) => p.orgName));
    const issued: Array<{ person: (typeof people)[number]; orgName: string; token: string }> = [];
    for (const [i, person] of people.entries()) {
      if (await this.overBudget(person.id)) continue;
      issued.push({ person, orgName: names[i], token: await this.issue(person.organizationId, person.id, 'EMAIL_REQUEST') });
    }
    if (issued.length === 0) return;
    try {
      const mail = renderPortalLinksEmail({ firstName: issued[0].person.firstName, spaces: issued.map((l) => ({ orgName: l.orgName, url: `${appBaseUrl()}/mon-espace/${l.token}` })) });
      const result = await this.email.sendTransactional({ organizationId: null, to: issued[0].person.address, subject: mail.subject, html: mail.html, text: mail.text });
      if (result.delivered) {
        for (const l of issued) await this.trace(l.person.organizationId, l.person.id, 'PORTAL_LINK_SENT', { together: issued.length });
        return;
      }
    } catch (cause) {
      this.logger.warn(`portal links e-mail failed: ${cause instanceof Error ? cause.message : 'unknown'}`);
    }
    for (const l of issued) await this.db.delete(employeePortalLinks).where(eq(employeePortalLinks.tokenHash, hashToken(l.token)));
  }

  /** "Couper mes autres liens": the page in use keeps working, so nobody locks themselves out. */
  async revokeOtherLinks(rawToken: string) {
    const { organizationId, employeeId, linkId } = await this.resolveToken(rawToken);
    const revoked = await this.db.update(employeePortalLinks).set({ revokedAt: new Date() }).where(and(eq(employeePortalLinks.employeeId, employeeId), ne(employeePortalLinks.id, linkId), isNull(employeePortalLinks.revokedAt))).returning({ id: employeePortalLinks.id });
    await this.trace(organizationId, employeeId, 'PORTAL_LINKS_REVOKED_BY_PERSON', { count: revoked.length });
    return { revoked: revoked.length };
  }

  /** The administrator's version, when a link has leaked or a person asks for it: every link stops at once. */
  async revokeAllLinks(organizationId: string, employeeId: string) {
    const revoked = await this.db.update(employeePortalLinks).set({ revokedAt: new Date() }).where(and(eq(employeePortalLinks.organizationId, organizationId), eq(employeePortalLinks.employeeId, employeeId), isNull(employeePortalLinks.revokedAt))).returning({ id: employeePortalLinks.id });
    return { revoked: revoked.length };
  }

  /** Mints a link into one specific training assignment of THIS employee (the `employeeId` filter is the IDOR guard, not just the
   * organisation). It goes to its own column: the link of the course e-mail keeps working. */
  private async mintLaunchLink(organizationId: string, employeeId: string, assignmentId: string): Promise<string> {
    const token = generateSecureToken();
    const [updated] = await this.db
      .update(trainingAssignments)
      .set({ launchTokenHash: hashToken(token) })
      .where(and(eq(trainingAssignments.id, assignmentId), eq(trainingAssignments.organizationId, organizationId), eq(trainingAssignments.employeeId, employeeId), isNotNull(trainingAssignments.versionId)))
      .returning({ id: trainingAssignments.id });
    if (!updated) throw new NotFoundException('Assignation introuvable.');
    return token;
  }

  async startAssignment(rawPortalToken: string, assignmentId: string) {
    const { organizationId, employeeId } = await this.resolveToken(rawPortalToken);
    const token = await this.mintLaunchLink(organizationId, employeeId, assignmentId);
    return { path: `/cours/${token}` };
  }

  /** What the certificate PDF needs for one of THIS employee's own completed trainings — same ownership guard as `mintLaunchLink`
   * (the `employeeId` filter, never `assignmentId` alone). 409 for a real assignment that just isn't finished yet. */
  async certificateData(rawPortalToken: string, assignmentId: string) {
    const { organizationId, employeeId } = await this.resolveToken(rawPortalToken);
    const [row] = await this.db
      .select({
        status: trainingAssignments.status,
        completedAt: trainingAssignments.completedAt,
        title: trainingModules.title,
        firstName: employees.firstName,
        lastName: employees.lastName,
        certificate: sql<boolean>`coalesce((${trainingVersions.content} -> 'settings' ->> 'certificate')::boolean, true)`,
      })
      .from(trainingAssignments)
      .innerJoin(trainingModules, eq(trainingModules.id, trainingAssignments.trainingId))
      .innerJoin(employees, eq(employees.id, trainingAssignments.employeeId))
      .innerJoin(trainingVersions, eq(trainingVersions.id, trainingAssignments.versionId))
      .where(and(eq(trainingAssignments.id, assignmentId), eq(trainingAssignments.organizationId, organizationId), eq(trainingAssignments.employeeId, employeeId)));
    if (!row) throw new NotFoundException('Assignation introuvable.');
    // The same rule as the course's own page (CourseLearningService.certificateData): a course whose author turned the certificate off has none to download.
    if (!row.certificate) throw new NotFoundException('Cette formation ne délivre pas de certificat.');
    if (row.status !== 'COMPLETED' || !row.completedAt) throw new ConflictException('Cette formation n’est pas encore terminée.');
    return { employeeName: `${row.firstName} ${row.lastName}`.trim(), trainingTitle: row.title, completedAt: row.completedAt, organizationId };
  }

  private async myTrainings(organizationId: string, employeeId: string) {
    const rows = await this.db
      .select({
        id: trainingAssignments.id,
        title: trainingModules.title,
        category: trainingModules.category,
        description: trainingModules.description,
        thumbnailUrl: trainingModules.thumbnailUrl,
        difficulty: trainingModules.difficulty,
        durationMinutes: trainingModules.durationMinutes,
        status: trainingAssignments.status,
        score: trainingAssignments.score,
        startedAt: trainingAssignments.startedAt,
        completedAt: trainingAssignments.completedAt,
        dueAt: trainingAssignments.dueAt,
        // Whether this course delivers a certificate — its author may turn it off (settings.certificate false); the default is yes. Read from
        // the version the person was assigned, without loading the content itself.
        certificate: sql<boolean>`coalesce((${trainingVersions.content} -> 'settings' ->> 'certificate')::boolean, true)`,
      })
      .from(trainingAssignments)
      .innerJoin(trainingModules, eq(trainingModules.id, trainingAssignments.trainingId))
      .innerJoin(trainingVersions, eq(trainingVersions.id, trainingAssignments.versionId))
      .where(and(eq(trainingAssignments.organizationId, organizationId), eq(trainingAssignments.employeeId, employeeId), isNotNull(trainingAssignments.versionId)))
      .orderBy(desc(trainingAssignments.createdAt));
    return rows;
  }

  /** Who the employee is on their own space, and the choices they can make there. */
  private async profileOf(employeeId: string, firstName: string, lastName: string, settings: ReturnType<typeof effectiveSettings>) {
    const [row] = await this.db.select({ avatarUrl: employees.avatarUrl, remindersEnabled: employees.remindersEnabled, recapOptOut: employees.leagueRecapOptOut }).from(employees).where(eq(employees.id, employeeId));
    return {
      firstName,
      // Written on certificates: shown beforehand so a mistake can be corrected first.
      fullName: `${firstName} ${lastName}`.trim(),
      avatarUrl: row?.avatarUrl ?? null,
      remindersEnabled: row?.remindersEnabled ?? true,
      recapSubscribed: !(row?.recapOptOut ?? false),
      // The League's monthly recap only exists when the League does.
      recapAvailable: settings.enabled,
      // A photo is only worth offering when names are shown somewhere; staff always see it in the people list.
      photoInRankings: settings.displayMode === 'NAMES',
      photoOffered: settings.displayMode === 'NAMES' || settings.managerNames,
    };
  }

  async setRemindersEnabled(rawToken: string, enabled: boolean) {
    const { organizationId, employeeId } = await this.resolveToken(rawToken);
    await this.db.update(employees).set({ remindersEnabled: enabled }).where(and(eq(employees.id, employeeId), eq(employees.organizationId, organizationId)));
    await this.trace(organizationId, employeeId, 'PORTAL_REMINDERS_CHANGED', { enabled });
    return { remindersEnabled: enabled };
  }

  async setRecapSubscribed(rawToken: string, subscribed: boolean) {
    const { organizationId, employeeId } = await this.resolveToken(rawToken);
    await this.db.update(employees).set({ leagueRecapOptOut: !subscribed }).where(and(eq(employees.id, employeeId), eq(employees.organizationId, organizationId)));
    await this.trace(organizationId, employeeId, 'PORTAL_RECAP_CHANGED', { subscribed });
    return { recapSubscribed: subscribed };
  }

  /** Stores a new profile photo. The file's own bytes decide whether it is an image (never SVG); it is then re-encoded, so no
   * metadata of the original (a phone photo's location, for one) is kept. The old one is removed. */
  async saveAvatar(rawToken: string, bytes: Buffer) {
    if (!bytes || bytes.length === 0) throw new BadRequestException('Aucun fichier reçu.');
    if (bytes.length > MAX_AVATAR_BYTES) throw new BadRequestException('Photo trop volumineuse (2 Mo maximum).');
    const checked = validateAvatar(bytes);
    if (!checked.ok) throw new BadRequestException(checked.error);
    const { organizationId, employeeId } = await this.resolveToken(rawToken);
    const clean = await reencodeImage(bytes).catch(() => { throw new BadRequestException('Cette image est illisible ou abîmée : choisissez-en une autre.'); });

    const dir = join(UPLOADS_DIR, 'avatars', organizationId);
    await mkdir(dir, { recursive: true });
    const filename = `${randomUUID()}.webp`;
    await writeFile(join(dir, filename), clean);
    const avatarUrl = `/uploads/avatars/${organizationId}/${filename}`;

    const [previous] = await this.db.select({ avatarUrl: employees.avatarUrl }).from(employees).where(eq(employees.id, employeeId));
    await this.db.update(employees).set({ avatarUrl }).where(and(eq(employees.id, employeeId), eq(employees.organizationId, organizationId)));
    await this.leaderboard.invalidate(organizationId);
    await removeStoredAvatar(previous?.avatarUrl ?? null);
    await this.trace(organizationId, employeeId, 'PORTAL_PHOTO_CHANGED');
    return { avatarUrl };
  }

  async removeAvatar(rawToken: string) {
    const { organizationId, employeeId } = await this.resolveToken(rawToken);
    const result = await this.clearAvatar(organizationId, employeeId);
    await this.trace(organizationId, employeeId, 'PORTAL_PHOTO_REMOVED');
    return result;
  }

  /** Same removal for the person and for an administrator (an unsuitable picture has to be removable without asking them). */
  async clearAvatar(organizationId: string, employeeId: string) {
    const [previous] = await this.db.select({ avatarUrl: employees.avatarUrl }).from(employees).where(and(eq(employees.id, employeeId), eq(employees.organizationId, organizationId)));
    if (!previous) throw new NotFoundException('Employé introuvable.');
    await this.db.update(employees).set({ avatarUrl: null }).where(and(eq(employees.id, employeeId), eq(employees.organizationId, organizationId)));
    await this.leaderboard.invalidate(organizationId);
    await removeStoredAvatar(previous.avatarUrl);
    return { avatarUrl: null };
  }

  /** Taking part is the employee's own choice, offered whenever the organisation shows a podium or a ranking. The board (only
   * when the individual ranking is open) lists people who take part, and the viewer's own row once they do. */
  private async leagueFor(organizationId: string, employeeId: string, settings: ReturnType<typeof effectiveSettings>) {
    if (!settings.enabled || !settings.xp || !settings.leaderboard || !(settings.recognition || settings.leaderboardIndividual)) return null;
    const [row] = await this.db.select({ optIn: employees.leagueOptIn }).from(employees).where(eq(employees.id, employeeId));
    const optedIn = row?.optIn === true;
    // The same season points, ranks and order as the Cyber League itself (one score, LeagueSeasonService.ranking).
    const board = optedIn && settings.leaderboardIndividual
      ? await this.seasons.ranking(organizationId, { viewerId: employeeId, limit: 10 })
      : null;
    return { optedIn, board, managerNames: settings.managerNames, minParticipants: board && 'belowThreshold' in board && board.belowThreshold ? await this.gamification.privacyThreshold(organizationId) : null };
  }

  /** The employee's own choice to appear on the participants-only board (or to leave it). */
  async setLeagueParticipation(rawToken: string, optIn: boolean) {
    const { organizationId, employeeId } = await this.resolveToken(rawToken);
    return this.gamification.setLeagueParticipation(organizationId, employeeId, optIn);
  }

  /** Who the person can turn to: only what the organisation filled in (Paramètres → Général), never an invented address. */
  private async contactsOf(organizationId: string) {
    const [org] = await this.db.select({ contacts: organizations.contacts }).from(organizations).where(eq(organizations.id, organizationId));
    const contacts = sanitizeContacts(org?.contacts);
    return { security: contacts.securityContact ?? null, dpo: contacts.dpoContact ?? null };
  }

  async getDashboard(rawToken: string) {
    const { organizationId, employeeId, firstName, lastName, linkExpiresAt } = await this.resolveToken(rawToken);

    const gamSettings = await this.gamification.settingsInForce(organizationId);
    const gam = gamSettings.enabled ? await this.gamificationQuery.personal(organizationId, employeeId, gamSettings) : null;
    const health = await this.riskHealth.viewFor(organizationId, employeeId);
    const trainings = await this.myTrainings(organizationId, employeeId);

    const now = new Date();
    const toDo = trainings.filter((t) => t.status !== 'COMPLETED');
    const done = trainings.filter((t) => t.status === 'COMPLETED').sort((a, b) => (b.completedAt?.getTime() ?? 0) - (a.completedAt?.getTime() ?? 0));
    const overdue = toDo
      .filter((t) => t.dueAt !== null && t.dueAt.getTime() < now.getTime())
      .map((t) => ({ ...t, daysOverdue: Math.max(1, Math.floor((now.getTime() - t.dueAt!.getTime()) / 86_400_000)) }));

    // What to say when there is no course to do. An assigned training already leads the page, so a pending-training step adds nothing.
    const riskStep = health.enabled ? health.health.nextSteps.find((s) => s.code !== 'KEEP_GOING' && s.code !== 'TRAINING') : undefined;
    const nextBestAction = riskStep
      ? { kind: 'RISK' as const, title: riskStep.text }
      : gam?.nextAction
        ? { kind: 'GAMIFICATION' as const, title: gam.nextAction.title, detail: gam.nextAction.detail }
        : { kind: 'NONE' as const, title: 'Revenez bientôt pour votre prochaine étape.' };

    const league = await this.leagueFor(organizationId, employeeId, gamSettings);
    const skills = await this.riskHealth.skillsFor(organizationId, employeeId);
    const focusSkill = skills.enabled ? skills.skills.find((s) => s.band === 'REINFORCE' || s.band === 'PRACTICE') ?? null : null;

    const profile = await this.profileOf(employeeId, firstName, lastName, gamSettings);

    return {
      firstName,
      branding: await this.branding.publicBranding(organizationId),
      profile,
      contacts: await this.contactsOf(organizationId),
      linkExpiresAt,
      nextBestAction,
      skills: skills.enabled ? skills.skills.map((s) => ({ key: s.key, label: BEHAVIORS[s.key].label, band: s.band })) : null,
      focusSkill: focusSkill ? { key: focusSkill.key, label: BEHAVIORS[focusSkill.key].label, band: focusSkill.band } : null,
      trainings: { toDo, done, overdue },
      progression: gam ? { totalXp: gam.totalXp, level: gam.level, nextLevel: gam.nextLevel, levelPercent: gam.levelPercent, streak: gam.streak } : null,
      // nextSteps isn't repeated since "Mes formations" and nextBestAction already cover it.
      health: health.enabled ? { updatedOn: health.updatedOn, stage: health.health.stage, label: health.health.label, text: health.health.text, step: health.health.step, trajectory: health.health.trajectory, strengths: health.health.strengths } : null,
      recentActivity: gam ? gam.recent.slice(0, 5) : [],
      league,
      leagueEnabled: gamSettings.enabled,
      cyberHealthEnabled: health.enabled,
    };
  }
}
