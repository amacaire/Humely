import { BadRequestException, ConflictException, ForbiddenException, Injectable, NotFoundException } from '@nestjs/common';
import { and, desc, eq, inArray } from 'drizzle-orm';
import { DatabaseService } from '../db/database.service';
import { organizationMembers, partnerOffers, users } from '../db/schema';
import { AuditService } from '../audit/audit.service';
import type { PlanId } from '../billing/pricing';
import { PortfolioService } from './portfolio.service';
import { buildStatement, cleanTiers, partnerView, type Statement, type Tier } from './portfolio-pricing';

type OfferRow = typeof partnerOffers.$inferSelect;
const publicOffer = (o: OfferRow) => ({ id: o.id, name: o.name, currency: o.currency, tiers: (o.tiers as Tier[]) ?? [], terms: o.terms, termsVersion: o.termsVersion, selfServiceEnabled: o.selfServiceEnabled, tierBasis: o.tierBasis as 'CLIENTS' | 'COLLABORATORS', wholesaleEnabled: o.wholesaleEnabled, publishedAt: o.publishedAt?.toISOString() ?? null });

/**
 * The partner offer: set by the platform (admin console), used by two things — the consolidated STATEMENT of a cabinet and the self-service activation of
 * the reseller status. Nothing is decided here: with no published offer there is no grid, no discount and no self-service (it answers "not defined yet").
 */
@Injectable()
export class PartnerOfferService {
  constructor(private readonly database: DatabaseService, private readonly audit: AuditService, private readonly portfolio: PortfolioService) {}

  async published(): Promise<OfferRow | null> {
    const [o] = await this.database.client.select().from(partnerOffers).where(eq(partnerOffers.status, 'PUBLISHED'));
    return o ?? null;
  }

  // ── Platform admin ───────────────────────────────────────────────────────────────────────────────────────────────────────────

  async adminGet() {
    const rows = await this.database.client.select().from(partnerOffers).where(inArray(partnerOffers.status, ['DRAFT', 'PUBLISHED'])).orderBy(desc(partnerOffers.createdAt));
    const published = rows.find((r) => r.status === 'PUBLISHED');
    const draft = rows.find((r) => r.status === 'DRAFT');
    return { published: published ? publicOffer(published) : null, draft: draft ? publicOffer(draft) : null };
  }

  async adminSaveDraft(actorEmail: string, input: { name: string; currency?: string; tiers: unknown; terms: string; selfServiceEnabled: boolean; tierBasis?: string; wholesaleEnabled?: boolean }) {
    const tiers = cleanTiers(input.tiers);
    if (!tiers.ok) throw new BadRequestException(tiers.error);
    const currency = /^[A-Z]{3}$/.test(input.currency ?? 'EUR') ? (input.currency ?? 'EUR') : 'EUR';
    const tierBasis = input.tierBasis === 'COLLABORATORS' ? 'COLLABORATORS' : 'CLIENTS';
    const values = { name: input.name.trim().slice(0, 120), currency, tiers: tiers.tiers, terms: input.terms.slice(0, 20_000), selfServiceEnabled: input.selfServiceEnabled, tierBasis, wholesaleEnabled: input.wholesaleEnabled === true };
    if (!values.name) throw new BadRequestException('Donnez un nom à l’offre.');
    const [draft] = await this.database.client.select().from(partnerOffers).where(eq(partnerOffers.status, 'DRAFT'));
    const [saved] = draft
      ? await this.database.client.update(partnerOffers).set(values).where(eq(partnerOffers.id, draft.id)).returning()
      : await this.database.client.insert(partnerOffers).values({ ...values, status: 'DRAFT', createdBy: actorEmail }).returning();
    await this.audit.record({ organizationId: null, actorEmail, action: 'PARTNER_OFFER_DRAFT_SAVED', resourceType: 'partner_offer', resourceId: saved.id, metadata: { tiers: tiers.tiers.length, selfServiceEnabled: input.selfServiceEnabled } });
    return publicOffer(saved);
  }

  /** The draft becomes THE offer. The terms version goes up only when the terms text changed: accounts that accepted version N are never asked again for nothing. */
  async adminPublish(actorEmail: string) {
    const [draft] = await this.database.client.select().from(partnerOffers).where(eq(partnerOffers.status, 'DRAFT'));
    if (!draft) throw new NotFoundException('Aucun brouillon à publier.');
    const current = await this.published();
    const termsVersion = current ? (current.terms.trim() === draft.terms.trim() ? current.termsVersion : current.termsVersion + 1) : 1;
    if (draft.selfServiceEnabled && !draft.terms.trim()) throw new BadRequestException('Les conditions sont obligatoires pour ouvrir l’activation en libre-service.');
    await this.database.client.transaction(async (tx) => {
      if (current) await tx.update(partnerOffers).set({ status: 'ARCHIVED' }).where(eq(partnerOffers.id, current.id));
      await tx.update(partnerOffers).set({ status: 'PUBLISHED', termsVersion, publishedAt: new Date() }).where(eq(partnerOffers.id, draft.id));
    });
    await this.audit.record({ organizationId: null, actorEmail, action: 'PARTNER_OFFER_PUBLISHED', resourceType: 'partner_offer', resourceId: draft.id, metadata: { termsVersion, selfServiceEnabled: draft.selfServiceEnabled } });
    return this.adminGet();
  }

  async adminUnpublish(actorEmail: string) {
    const current = await this.published();
    if (!current) throw new NotFoundException('Aucune offre publiée.');
    await this.database.client.update(partnerOffers).set({ status: 'ARCHIVED' }).where(eq(partnerOffers.id, current.id));
    await this.audit.record({ organizationId: null, actorEmail, action: 'PARTNER_OFFER_UNPUBLISHED', resourceType: 'partner_offer', resourceId: current.id });
    return this.adminGet();
  }

  // ── What an account sees, and does ───────────────────────────────────────────────────────────────────────────────────────────

  /** What the person is told: the offer (when published), whether they can activate by themselves, whether they already are a reseller. */
  async forAccount(userId: string) {
    const [u] = await this.database.client.select({ reseller: users.canCreateOrganizations, version: users.resellerTermsVersion, at: users.resellerActivatedAt }).from(users).where(eq(users.id, userId));
    const offer = await this.published();
    return {
      isReseller: Boolean(u?.reseller),
      acceptedTermsVersion: u?.version ?? null,
      activatedAt: u?.at?.toISOString() ?? null,
      offer: offer ? { name: offer.name, currency: offer.currency, tiers: partnerView((offer.tiers as Tier[]) ?? []), terms: offer.terms, termsVersion: offer.termsVersion } : null,
      selfServiceAvailable: Boolean(offer?.selfServiceEnabled),
    };
  }

  /** Becoming a reseller by oneself: only once the platform published an offer AND opened self-service, by accepting THAT version of the terms, from an account that owns an organisation. */
  async activate(userId: string, email: string, acceptedTermsVersion: number) {
    const offer = await this.published();
    if (!offer) throw new ConflictException({ code: 'OFFER_NOT_DEFINED', message: 'L’offre partenaire n’est pas encore définie : l’activation en libre-service n’est pas ouverte.' });
    if (!offer.selfServiceEnabled) throw new ForbiddenException({ code: 'SELF_SERVICE_CLOSED', message: 'L’activation en libre-service n’est pas ouverte : contactez l’équipe Humely.' });
    if (acceptedTermsVersion !== offer.termsVersion) throw new ConflictException({ code: 'TERMS_VERSION', message: 'Les conditions ont changé : relisez-les avant d’accepter.' });
    const [u] = await this.database.client.select({ active: users.isActive, reseller: users.canCreateOrganizations }).from(users).where(eq(users.id, userId));
    if (!u?.active) throw new ForbiddenException('Compte désactivé.');
    if (u.reseller) return this.forAccount(userId);
    const [owned] = await this.database.client.select({ id: organizationMembers.id }).from(organizationMembers).where(and(eq(organizationMembers.userId, userId), eq(organizationMembers.status, 'ACTIVE'), eq(organizationMembers.role, 'OWNER'))).limit(1);
    if (!owned) throw new ForbiddenException({ code: 'NOT_AN_OWNER', message: 'Il faut être propriétaire d’une organisation pour devenir revendeur.' });
    await this.database.client.update(users).set({ canCreateOrganizations: true, resellerTermsVersion: offer.termsVersion, resellerActivatedAt: new Date() }).where(eq(users.id, userId));
    // The same history line the platform's own grant writes: the console's "history" says it was by the person, and under which terms.
    await this.audit.record({ organizationId: null, actorEmail: email, action: 'MULTI_TENANT_ACCESS_GRANTED', resourceType: 'user', resourceId: userId, metadata: { selfService: true, termsVersion: offer.termsVersion, offer: offer.name } });
    return this.forAccount(userId);
  }

  async deactivate(userId: string, email: string) {
    const [u] = await this.database.client.update(users).set({ canCreateOrganizations: false }).where(and(eq(users.id, userId), eq(users.canCreateOrganizations, true))).returning({ id: users.id });
    if (u) await this.audit.record({ organizationId: null, actorEmail: email, action: 'MULTI_TENANT_ACCESS_REVOKED', resourceType: 'user', resourceId: userId, metadata: { selfService: true } });
    return this.forAccount(userId);
  }

  // ── The consolidated statement ───────────────────────────────────────────────────────────────────────────────────────────────

  /** What the cabinet would owe under the published offer, an ESTIMATE from the clients it manages. No offer → no grid: the list prices only, and the answer says so. */
  async statement(userId: string): Promise<{ offer: ReturnType<typeof publicOffer> | null; statement: Statement; estimate: true }> {
    const offer = await this.published();
    const items = (await this.portfolio.items(userId)).filter((i) => i.subscription && i.status !== 'ARCHIVED');
    const clients = items.map((i) => ({
      id: i.id, name: i.name, plan: (i.subscription!.plan as PlanId | null) ?? null, employees: i.employeeCount ?? 0,
      billable: i.subscription!.state === 'SUBSCRIBED' && i.status === 'ACTIVE',
    }));
    // The reseller sees thresholds and discounts, never Humely's margin guard.
    return { offer: offer ? { ...publicOffer(offer), tiers: partnerView((offer.tiers as Tier[]) ?? []) } : null, statement: buildStatement(clients, (offer?.tiers as Tier[]) ?? [], offer?.currency ?? 'EUR'), estimate: true };
  }
}
