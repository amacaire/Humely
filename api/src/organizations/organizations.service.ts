import { BadRequestException, ConflictException, ForbiddenException, Injectable, NotFoundException } from '@nestjs/common';
import { and, eq, inArray, isNotNull, sql } from 'drizzle-orm';
import { DatabaseService } from '../db/database.service';
import { customRoles, organizationMembers, organizations, users } from '../db/schema';
import type { Role } from '../auth/permissions';
import { generateUniqueSlug } from './slug';
import { parseSmallImageDataUrl } from '../common/small-image';
import { UpdateOrganizationDto } from './dto';
import { sanitizeContacts } from './contacts';
import { decodeLogo, logoPathFromVersion, publicLogoPath } from './branding';
import { sanitizeSendingHours } from '../common/sending-window';
import { sanitizeAiAssistantSettings } from '../ai/ai-assistant-settings';
import { computeTrialEndsAt, hasProductAccess } from '../modules/subscription-access';
import { computeScheduledDeletionAt } from './deletion-schedule';
import { buildTemplatePatch, type TemplatePatch } from './organization-template';
import { activeFlagFor, isStatusChange, type OrganizationStatus } from './organization-status';

/** How many organisations one account may belong to: a brake on a script (or a mistake) creating them without end — a real consultancy can manage hundreds of clients, so it is only a brake on a runaway script. */
export const MAX_ORGANIZATIONS_PER_ACCOUNT = 500;

@Injectable()
export class OrganizationsService {
  constructor(private readonly database: DatabaseService) {}

  /**
   * What any member of the organisation reads (GET /organizations/me): identity, location, contacts, the MFA policy and the AI
   * widget switches — never the billing identifiers, the other modules' settings or the raw logo (served by URL, cacheable).
   * The full row (getCurrent) stays internal to the services.
   */
  toProfile(organization: typeof organizations.$inferSelect) {
    const logo = decodeLogo(organization.logoDataUrl);
    const ai = sanitizeAiAssistantSettings(organization.aiAssistantSettings).settings;
    return {
      id: organization.id,
      name: organization.name,
      slug: organization.slug,
      logoUrl: logo ? publicLogoPath(organization.id, logo) : null,
      country: organization.country,
      timezone: organization.timezone,
      sendingHours: sanitizeSendingHours(organization.sendingHours),
      contacts: sanitizeContacts(organization.contacts),
      requireMfa: organization.requireMfa,
      // ACTIVE / SUSPENDED / ARCHIVED (organization-status.ts): every member is told when the organisation is switched off.
      status: organization.status,
      // When the erasure the owner asked for will be carried out — told to every manager, in the app, until it is cancelled (null: none pending).
      deletionScheduledAt: organization.deletionRequestedAt ? computeScheduledDeletionAt(organization.deletionRequestedAt).toISOString() : null,
      aiAssistant: { enabled: ai.enabled, showWidget: ai.showWidget },
    };
  }

  /** The profile photos of this organisation's active members, by account id — what every member sees next to a colleague's
   * name. Only members of THIS organisation (a photo is shown to the organisations its owner belongs to, nobody else), only
   * those who set one. Kept apart from the member lists so their payloads stay light; the page caches this map. */
  async memberAvatars(organizationId: string): Promise<Record<string, string>> {
    const rows = await this.database.client
      .select({ id: users.id, avatar: users.avatarDataUrl })
      .from(organizationMembers)
      .innerJoin(users, eq(users.id, organizationMembers.userId))
      .where(and(eq(organizationMembers.organizationId, organizationId), eq(organizationMembers.status, 'ACTIVE'), eq(users.isActive, true), isNotNull(users.avatarDataUrl)));
    return Object.fromEntries(rows.map((r) => [r.id, r.avatar as string]));
  }

  async getProfile(organizationId: string) {
    return this.toProfile(await this.getCurrent(organizationId));
  }

  async getCurrent(organizationId: string) {
    const [organization] = await this.database.client
      .select()
      .from(organizations)
      .where(eq(organizations.id, organizationId));

    if (!organization) {
      throw new NotFoundException('Organisation introuvable.');
    }
    return organization;
  }

  /** Sets the organisation logo. Throws 400 with a readable reason when the image is not an acceptable PNG / JPEG / WebP. */
  async setLogo(organizationId: string, dataUrl: unknown) {
    const parsed = parseSmallImageDataUrl(dataUrl);
    if (!parsed.ok) throw new BadRequestException(parsed.error);
    const decoded = decodeLogo(parsed.dataUrl);
    await this.database.client.update(organizations).set({ logoDataUrl: parsed.dataUrl, logoVersion: decoded?.version ?? null }).where(eq(organizations.id, organizationId));
    return { logoUrl: decoded ? publicLogoPath(organizationId, decoded) : null, bytes: parsed.bytes };
  }

  /** Back to the initials avatar. */
  async clearLogo(organizationId: string) {
    await this.database.client.update(organizations).set({ logoDataUrl: null, logoVersion: null }).where(eq(organizations.id, organizationId));
    return { logoUrl: null };
  }

  /**
   * Applies only what actually changes and says what did (for the audit log): `{ field: { from, to } }`. Fields absent from
   * the input are left as they are — a form sending one field can never overwrite another administrator's change to another.
   */
  async update(organizationId: string, input: UpdateOrganizationDto) {
    const before = await this.getCurrent(organizationId);
    const patch: Partial<Pick<typeof organizations.$inferInsert, 'name' | 'country' | 'timezone' | 'contacts' | 'sendingHours'>> = {};
    const changes: Record<string, { from: string | boolean; to: string | boolean }> = {};
    for (const key of ['name', 'country', 'timezone'] as const) {
      const value = input[key];
      if (value === undefined || value === before[key]) continue;
      (patch as Record<string, string | boolean>)[key] = value;
      changes[key] = { from: before[key], to: value };
    }
    // Contacts live together in one JSON column; each one is compared and audited on its own.
    const contactsBefore = sanitizeContacts(before.contacts);
    const contactsAfter = { ...contactsBefore };
    for (const key of ['securityContact', 'dpoContact'] as const) {
      if (input[key] === undefined) continue;
      const value = input[key] ? String(input[key]) : undefined;
      if ((contactsBefore[key] ?? '') === (value ?? '')) continue;
      if (value) contactsAfter[key] = value;
      else delete contactsAfter[key];
      changes[key] = { from: contactsBefore[key] ?? '', to: value ?? '' };
    }
    if (changes.securityContact || changes.dpoContact) (patch as Record<string, unknown>).contacts = sanitizeContacts(contactsAfter);
    if (input.sendingHours !== undefined) {
      const from = sanitizeSendingHours(before.sendingHours);
      const to = sanitizeSendingHours(input.sendingHours);
      if (JSON.stringify(from) !== JSON.stringify(to)) {
        (patch as Record<string, unknown>).sendingHours = to;
        changes.sendingHours = { from: describeHours(from), to: describeHours(to) };
      }
    }
    if (Object.keys(patch).length === 0) return { organization: before, changes };
    const [updated] = await this.database.client.update(organizations).set(patch).where(eq(organizations.id, organizationId)).returning();
    return { organization: updated, changes };
  }

  /** Suspends, archives or reactivates an organisation (its OWNER's decision — the caller has already checked the role). `is_active` follows. */
  async setStatus(organizationId: string, status: OrganizationStatus) {
    const before = await this.getCurrent(organizationId);
    if (!isStatusChange(before.status, status)) return { organization: before, changed: false, from: before.status as OrganizationStatus };
    const [updated] = await this.database.client
      .update(organizations)
      .set({ status, isActive: activeFlagFor(status), statusChangedAt: new Date() })
      .where(eq(organizations.id, organizationId))
      .returning();
    return { organization: updated, changed: true, from: before.status as OrganizationStatus };
  }

  /** The organisation-wide MFA policy (Paramètres → Sécurité): its own method, audited on its own. */
  async setSecurityPolicy(organizationId: string, requireMfa: boolean) {
    const before = await this.getCurrent(organizationId);
    if (before.requireMfa === requireMfa) return { organization: before, changed: false, from: before.requireMfa };
    const [updated] = await this.database.client.update(organizations).set({ requireMfa }).where(eq(organizations.id, organizationId)).returning();
    return { organization: updated, changed: true, from: before.requireMfa };
  }

  /**
   * Every organization the caller has an ACTIVE membership in, with their role there — feeds the organization switcher and the
   * /organizations page (the portfolio of a consultant or reseller). A single-org account gets exactly one row here. For the
   * organisations where the caller is OWNER or ADMIN the row also says where it stands commercially (trial / subscription) and
   * whether an erasure is pending: the things a person managing several clients needs at a glance. Others get none of it.
   */
  async listMine(userId: string) {
    const rows = await this.database.client
      .select({
        id: organizations.id, name: organizations.name, logoVersion: organizations.logoVersion, role: organizationMembers.role, createdAt: organizations.createdAt,
        customRoleName: customRoles.name,
        trialEndsAt: organizations.trialEndsAt, subscriptionStatus: organizations.subscriptionStatus, subscriptionPlan: organizations.subscriptionPlan,
        subscriptionCurrentPeriodEnd: organizations.subscriptionCurrentPeriodEnd, deletionRequestedAt: organizations.deletionRequestedAt,
      })
      .from(organizationMembers)
      .innerJoin(organizations, eq(organizations.id, organizationMembers.organizationId))
      .leftJoin(customRoles, eq(customRoles.id, organizationMembers.customRoleId))
      .where(and(eq(organizationMembers.userId, userId), eq(organizationMembers.status, 'ACTIVE')))
      .orderBy(organizations.createdAt);

    if (rows.length === 0) return [];

    // Separate aggregate query rather than folding into the join above — the join is already pre-filtered to the caller's own memberships,
    // so counting members there would only ever count "0 or 1" per org instead of the organization's real membership size. Only people
    // who can actually sign in count (an active membership of an active account).
    const counts = await this.database.client
      .select({ organizationId: organizationMembers.organizationId, count: sql<number>`count(*)` })
      .from(organizationMembers)
      .innerJoin(users, eq(users.id, organizationMembers.userId))
      .where(and(inArray(organizationMembers.organizationId, rows.map((r) => r.id)), eq(organizationMembers.status, 'ACTIVE'), eq(users.isActive, true)))
      .groupBy(organizationMembers.organizationId);
    const countByOrg = new Map(counts.map((c) => [c.organizationId, Number(c.count)]));

    // The logo as a cacheable URL (never the image itself in a list fetched on every page).
    const now = new Date();
    return rows.map(({ logoVersion, trialEndsAt, subscriptionStatus, subscriptionPlan, subscriptionCurrentPeriodEnd, deletionRequestedAt, createdAt, ...row }) => {
      const manages = row.role === 'OWNER' || row.role === 'ADMIN';
      return {
        ...row,
        // From the stored version: the list never loads the images (a portfolio of hundreds of clients with logos used to send them all, every time).
        logoUrl: logoPathFromVersion(row.id, logoVersion),
        memberCount: countByOrg.get(row.id) ?? 0,
        createdAt: createdAt.toISOString(),
        // Whether the product's modules are open to this organisation right now (subscription / trial). The only commercial fact every MEMBER gets,
        // because it explains why pages are closed to them; the plan, the dates and the amounts stay with the people who manage the organisation.
        productAccess: hasProductAccess({ trialEndsAt, subscriptionStatus }, now),
        subscription: manages ? {
          status: subscriptionStatus,
          plan: subscriptionPlan,
          trialEndsAt: trialEndsAt ? trialEndsAt.toISOString() : null,
          currentPeriodEnd: subscriptionCurrentPeriodEnd ? subscriptionCurrentPeriodEnd.toISOString() : null,
          hasProductAccess: hasProductAccess({ trialEndsAt, subscriptionStatus }, now),
        } : null,
        deletionScheduledAt: manages && deletionRequestedAt ? computeScheduledDeletionAt(deletionRequestedAt).toISOString() : null,
      };
    });
  }

  /** The working preferences of an organisation the caller OWNS or ADMINISTERS, to copy onto a new client — a 404 for any other (a model is read like a membership, never by id alone). */
  async loadTemplate(userId: string, templateOrganizationId: string) {
    const [row] = await this.database.client
      .select({
        name: organizations.name, sendingHours: organizations.sendingHours, trainingSettings: organizations.trainingSettings, privacySettings: organizations.privacySettings,
        gamificationSettings: organizations.gamificationSettings, requireMfa: organizations.requireMfa, aiAssistantSettings: organizations.aiAssistantSettings,
        accountHasMfa: users.mfaEnabled,
      })
      .from(organizationMembers)
      .innerJoin(organizations, eq(organizations.id, organizationMembers.organizationId))
      .innerJoin(users, eq(users.id, organizationMembers.userId))
      .where(and(eq(organizationMembers.userId, userId), eq(organizationMembers.organizationId, templateOrganizationId), eq(organizationMembers.status, 'ACTIVE'), inArray(organizationMembers.role, ['OWNER', 'ADMIN'])));
    if (!row) throw new NotFoundException('Organisation modèle introuvable.');
    // Reading a model is acting in it: an organisation that requires MFA lends its settings to no account without it (audit 2026-12-11).
    if (row.requireMfa && !row.accountHasMfa) throw new ForbiddenException({ code: 'MFA_SETUP_REQUIRED', message: 'Cette organisation modèle exige la double authentification : activez-la sur votre compte pour reprendre ses réglages.' });
    return { ...buildTemplatePatch(row), sourceName: row.name };
  }

  /** Creates an additional organization for an existing account — the multi-org/reseller path,
   * distinct from AuthService.signup() (brand new account + first organization). Gated on
   * users.canCreateOrganizations, re-read fresh from the database rather than trusted from the
   * JWT — same freshness philosophy as every permission check in this product: an entitlement
   * revoked by a platform admin must stop working on the caller's very next request. */
  async create(userId: string, input: { name: string; country?: string; timezone?: string; template?: TemplatePatch; brandOrganizationId?: string | null }) {
    const [caller] = await this.database.client.select({ canCreateOrganizations: users.canCreateOrganizations }).from(users).where(eq(users.id, userId));
    if (!caller?.canCreateOrganizations) {
      throw new ForbiddenException("Votre compte n'est pas habilité à créer plusieurs organisations.");
    }

    const [owned] = await this.database.client
      .select({ count: sql<number>`count(*)` })
      .from(organizationMembers)
      .where(and(eq(organizationMembers.userId, userId), eq(organizationMembers.status, 'ACTIVE')));
    if (Number(owned?.count ?? 0) >= MAX_ORGANIZATIONS_PER_ACCOUNT) {
      throw new ConflictException(`Un compte ne peut pas appartenir à plus de ${MAX_ORGANIZATIONS_PER_ACCOUNT} organisations.`);
    }

    const { name } = input;
    const slug = await generateUniqueSlug(this.database, name);

    return this.database.client.transaction(async (tx) => {
      const [organization] = await tx.insert(organizations).values({ name, slug, trialEndsAt: computeTrialEndsAt(), ...(input.country ? { country: input.country } : {}), ...(input.timezone ? { timezone: input.timezone } : {}), ...(input.template ?? {}), ...(input.brandOrganizationId ? { brandOrganizationId: input.brandOrganizationId } : {}) }).returning();
      await tx.insert(organizationMembers).values({ organizationId: organization.id, userId, role: 'OWNER' as Role });
      return organization;
    });
  }
}

const DAY_NAMES = ['', 'lun', 'mar', 'mer', 'jeu', 'ven', 'sam', 'dim'];
/** "lun–ven 9 h–18 h" for the audit log. */
function describeHours(h: { days: number[]; start: number; end: number }): string {
  return `${h.days.map((d) => DAY_NAMES[d]).join(', ')} ${h.start} h–${h.end} h`;
}
