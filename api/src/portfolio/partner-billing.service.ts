import { BadRequestException, ConflictException, Injectable, NotFoundException } from '@nestjs/common';
import { Cron } from '@nestjs/schedule';
import { and, desc, eq, inArray, sql } from 'drizzle-orm';
import { AuditService } from '../audit/audit.service';
import { SELF_SERVE_PLAN_IDS, type SelfServePlanId } from '../commercial/catalog';
import { EntitlementsService } from '../commercial/entitlements.service';
import { DatabaseService } from '../db/database.service';
import { organizationMembers, organizations, partnerClientBilling, partnerOffers, partnerStatements, users } from '../db/schema';
import { loadAccess } from './portfolio-access';
import { partnerView, type Tier } from './portfolio-pricing';
import { buildWholesaleStatement, isPeriod, periodOf, previousPeriod, wholesaleEligibility, type TierBasis, type WholesaleClient, type WholesaleStatement } from './wholesale';

const LIVE = ['active', 'trialing', 'past_due', 'incomplete'];

/**
 * A reseller's wholesale billing: which of its clients it is billed for, the plan it assigned and the cap it set (organisations.billing_mode = 'PARTNER' +
 * partner_client_billing, which the CLIENT never reads), the statement of what Humely bills it, and the monthly closing that freezes that statement.
 *
 * What this does NOT do, deliberately: issue an invoice, compute VAT or collect money. A closed statement is the exact base an invoice is made from; the
 * invoicing entity, the VAT rules and the collection are accounting decisions this code does not take (ELEMENTS_A_VALIDER_PAR_LE_FONDATEUR.md).
 */
@Injectable()
export class PartnerBillingService {
  constructor(
    private readonly database: DatabaseService,
    private readonly entitlements: EntitlementsService,
    private readonly audit: AuditService,
  ) {}

  private async publishedOffer() {
    const [offer] = await this.database.client.select().from(partnerOffers).where(eq(partnerOffers.status, 'PUBLISHED'));
    return offer ?? null;
  }

  private offerView(offer: typeof partnerOffers.$inferSelect | null) {
    return offer
      ? { name: offer.name, currency: offer.currency, tiers: partnerView((offer.tiers as Tier[]) ?? []), tierBasis: offer.tierBasis as TierBasis, wholesaleEnabled: offer.wholesaleEnabled, termsVersion: offer.termsVersion }
      : null;
  }

  /** The reseller's partner-billed clients as statement inputs, with their real billable collaborators. */
  private async clientsOf(partnerUserId: string): Promise<WholesaleClient[]> {
    const rows = await this.database.client.execute(sql`
      select pcb.organization_id, o.name, o.status, pcb.plan, pcb.seat_cap, pcb.resale_monthly_cents,
             (select count(*) from employees e where e.organization_id = o.id and e.status = 'ACTIVE' and e.deleted_at is null and e.email not like '%@deleted.invalid')::int as billable
      from partner_client_billing pcb join organizations o on o.id = pcb.organization_id
      where pcb.partner_user_id = ${partnerUserId} and o.billing_mode = 'PARTNER'`);
    return (rows as unknown as Array<Record<string, unknown>>).map((r) => ({
      organizationId: r.organization_id as string, name: r.name as string, plan: r.plan as SelfServePlanId, billableSeats: Number(r.billable), seatCap: (r.seat_cap as number | null) ?? null,
      resaleMonthlyCents: (r.resale_monthly_cents as number | null) ?? null, operating: r.status === 'ACTIVE',
    }));
  }

  async currentStatement(partnerUserId: string): Promise<{ offer: ReturnType<PartnerBillingService['offerView']>; statement: WholesaleStatement }> {
    const offer = await this.publishedOffer();
    const clients = await this.clientsOf(partnerUserId);
    return { offer: this.offerView(offer), statement: buildWholesaleStatement(clients, (offer?.tiers as Tier[]) ?? [], (offer?.tierBasis as TierBasis) ?? 'CLIENTS', offer?.currency ?? 'EUR') };
  }

  /** What the reseller's billing screen needs: the offer, its standing, the statement, the closings and the clients it could still move to wholesale. */
  async overview(userId: string) {
    const [account] = await this.database.client.select({ reseller: users.canCreateOrganizations, termsVersion: users.resellerTermsVersion, home: users.organizationId }).from(users).where(eq(users.id, userId));
    const { offer, statement } = await this.currentStatement(userId);
    const closings = await this.database.client.select({ id: partnerStatements.id, period: partnerStatements.period, netCents: partnerStatements.netCents, createdAt: partnerStatements.createdAt }).from(partnerStatements).where(eq(partnerStatements.partnerUserId, userId)).orderBy(desc(partnerStatements.period)).limit(24);

    const memberships = await this.database.client
      .select({ id: organizations.id, name: organizations.name, status: organizations.status, billingMode: organizations.billingMode, subscriptionStatus: organizations.subscriptionStatus, role: organizationMembers.role })
      .from(organizationMembers).innerJoin(organizations, eq(organizations.id, organizationMembers.organizationId))
      .where(and(eq(organizationMembers.userId, userId), eq(organizationMembers.status, 'ACTIVE')));
    const candidates = memberships
      .filter((m) => m.id !== account?.home && m.billingMode === 'DIRECT' && !LIVE.includes(m.subscriptionStatus ?? '') && (m.role === 'OWNER' || m.role === 'ADMIN'))
      .map((m) => ({ id: m.id, name: m.name, status: m.status }));
    return {
      isReseller: Boolean(account?.reseller),
      offer,
      termsAccepted: Boolean(offer && account?.termsVersion === offer.termsVersion),
      wholesaleOpen: Boolean(offer?.wholesaleEnabled),
      statement, closings, candidates,
      limits: [
        'Humely vous facture le prix de gros ci-dessus. Votre propre prix à votre client reste le vôtre : Humely ne le facture pas et ne le voit pas.',
        'Le relevé compte les collaborateurs facturables au moment de la clôture mensuelle, pas un historique jour par jour.',
        'Une clôture fige le relevé ; la facture, la TVA et le règlement relèvent de votre contrat avec Humely.',
      ],
    };
  }

  /** Bills one client wholesale (or updates its plan, cap or resale price). Every precondition is re-read from the database; the client is never trusted to exist in the portfolio. */
  async assign(actor: { sub: string; email: string }, organizationId: string, input: { plan: string; seatCap?: number | null; resaleMonthlyCents?: number | null }) {
    if (!(SELF_SERVE_PLAN_IDS as readonly string[]).includes(input.plan)) throw new BadRequestException('Offre inconnue.');
    if (input.seatCap != null && (!Number.isInteger(input.seatCap) || input.seatCap < 1 || input.seatCap > 10_000)) throw new BadRequestException('Le plafond de collaborateurs doit être un entier de 1 à 10 000.');
    if (input.resaleMonthlyCents != null && (!Number.isInteger(input.resaleMonthlyCents) || input.resaleMonthlyCents < 0 || input.resaleMonthlyCents > 100_000_000)) throw new BadRequestException('Prix de revente invalide.');

    const [account] = await this.database.client.select({ reseller: users.canCreateOrganizations, termsVersion: users.resellerTermsVersion, home: users.organizationId }).from(users).where(eq(users.id, actor.sub));
    const offer = await this.publishedOffer();
    const { byId } = await loadAccess(this.database, actor.sub, [organizationId]);
    const access = byId.get(organizationId);
    const [org] = await this.database.client.select({ billingMode: organizations.billingMode, subscriptionStatus: organizations.subscriptionStatus, stripeSubscriptionId: organizations.stripeSubscriptionId }).from(organizations).where(eq(organizations.id, organizationId));
    const [existing] = await this.database.client.select({ partnerUserId: partnerClientBilling.partnerUserId }).from(partnerClientBilling).where(eq(partnerClientBilling.organizationId, organizationId));
    const manages = Boolean(access && (access.role === 'OWNER' || access.role === 'ADMIN') && access.permissions.has('organization.settings.manage'));
    const verdict = wholesaleEligibility({
      wholesaleEnabled: Boolean(offer?.wholesaleEnabled), termsAccepted: Boolean(offer && account?.termsVersion === offer.termsVersion), isReseller: Boolean(account?.reseller), manages,
      isHomeOrganization: account?.home === organizationId, hasLiveStripeSubscription: Boolean(org?.stripeSubscriptionId && LIVE.includes(org.subscriptionStatus ?? '')),
    });
    if (!verdict.ok) {
      if (verdict.code === 'NOT_FOUND') throw new NotFoundException(verdict.message);
      throw new ConflictException({ code: verdict.code, message: verdict.message });
    }
    if (org?.billingMode === 'CONTRACT') throw new ConflictException({ code: 'BILLED_BY_CONTRACT', message: 'Ce client est sous contrat Entreprise avec Humely.' });
    if (existing && existing.partnerUserId !== actor.sub) throw new ConflictException({ code: 'BILLED_BY_ANOTHER_PARTNER', message: 'Ce client est déjà facturé par un autre revendeur.' });

    await this.database.client.transaction(async (tx) => {
      await tx.insert(partnerClientBilling).values({ organizationId, partnerUserId: actor.sub, plan: input.plan, seatCap: input.seatCap ?? null, resaleMonthlyCents: input.resaleMonthlyCents ?? null, createdBy: actor.email })
        .onConflictDoUpdate({ target: partnerClientBilling.organizationId, set: { plan: input.plan, seatCap: input.seatCap ?? null, resaleMonthlyCents: input.resaleMonthlyCents ?? null, updatedAt: new Date() } });
      await tx.update(organizations).set({ billingMode: 'PARTNER' }).where(eq(organizations.id, organizationId));
    });
    await this.entitlements.sync(organizationId);
    // The client's own history says THAT it is billed by its reseller (transparency), never at what price; the platform log has the detail.
    await this.audit.record({ organizationId, actorEmail: actor.email, action: 'BILLING_MODE_CHANGED', resourceType: 'organization', resourceId: organizationId, metadata: { mode: 'PARTNER', plan: input.plan } });
    await this.audit.record({ organizationId: null, actorEmail: actor.email, action: 'PARTNER_BILLING_ASSIGNED', resourceType: 'organization', resourceId: organizationId, metadata: { partnerUserId: actor.sub, plan: input.plan, seatCap: input.seatCap ?? null, hasResalePrice: input.resaleMonthlyCents != null } });
    return this.overview(actor.sub);
  }

  /** Takes a client back out of wholesale billing. It then follows the ordinary rules (trial, own subscription): if its trial is over it loses access until it subscribes, so the caller must confirm. */
  async release(actor: { sub: string; email: string }, organizationId: string, confirm: boolean) {
    const [row] = await this.database.client.select({ partnerUserId: partnerClientBilling.partnerUserId }).from(partnerClientBilling).where(eq(partnerClientBilling.organizationId, organizationId));
    if (!row || row.partnerUserId !== actor.sub) throw new NotFoundException('Client introuvable dans votre facturation de gros.');
    if (!confirm) throw new ConflictException({ code: 'CONFIRMATION_REQUIRED', message: 'Sortir ce client de la facturation de gros peut lui couper l’accès s’il n’a ni essai en cours ni abonnement propre. Confirmez pour continuer.' });
    await this.database.client.transaction(async (tx) => {
      await tx.delete(partnerClientBilling).where(eq(partnerClientBilling.organizationId, organizationId));
      await tx.update(organizations).set({ billingMode: 'DIRECT' }).where(eq(organizations.id, organizationId));
    });
    await this.entitlements.sync(organizationId);
    await this.audit.record({ organizationId, actorEmail: actor.email, action: 'BILLING_MODE_CHANGED', resourceType: 'organization', resourceId: organizationId, metadata: { mode: 'DIRECT' } });
    await this.audit.record({ organizationId: null, actorEmail: actor.email, action: 'PARTNER_BILLING_RELEASED', resourceType: 'organization', resourceId: organizationId, metadata: { partnerUserId: actor.sub } });
    return this.overview(actor.sub);
  }

  // ── Monthly closing ───────────────────────────────────────────────────────────────────────────────────────────────────────────

  /** Freezes the statement for `period`. Idempotent in the right way: a month already closed is never recomputed or overwritten (409). */
  async close(partnerUserId: string, period: string, actorEmail: string) {
    if (!isPeriod(period)) throw new BadRequestException('Période invalide (AAAA-MM).');
    const { offer, statement } = await this.currentStatement(partnerUserId);
    if (statement.lines.length === 0) throw new ConflictException({ code: 'NOTHING_TO_CLOSE', message: 'Aucun client en facturation de gros : rien à clôturer.' });
    const inserted = await this.database.client.insert(partnerStatements)
      .values({ partnerUserId, period, offerSnapshot: offer ?? {}, statement, netCents: statement.netCents, createdBy: actorEmail })
      .onConflictDoNothing().returning({ id: partnerStatements.id });
    if (inserted.length === 0) throw new ConflictException({ code: 'ALREADY_CLOSED', message: `${period} est déjà clôturé : le relevé figé ne peut pas être recalculé.` });
    await this.audit.record({ organizationId: null, actorEmail, action: 'PARTNER_STATEMENT_CLOSED', resourceType: 'user', resourceId: partnerUserId, metadata: { period, netCents: statement.netCents, clients: statement.billedClients, collaborators: statement.billedCollaborators } });
    return { id: inserted[0].id, period, netCents: statement.netCents };
  }

  async closed(partnerUserId: string, period: string) {
    if (!isPeriod(period)) throw new BadRequestException('Période invalide (AAAA-MM).');
    const [row] = await this.database.client.select().from(partnerStatements).where(and(eq(partnerStatements.partnerUserId, partnerUserId), eq(partnerStatements.period, period)));
    if (!row) throw new NotFoundException('Aucune clôture pour cette période.');
    return { id: row.id, period: row.period, createdAt: row.createdAt, offer: row.offerSnapshot, statement: row.statement as WholesaleStatement };
  }

  /** CSV of a closed month (or of the current estimate when `period` is null): the base the reseller's invoice is made from. Semicolon, BOM, like the other exports. */
  csv(statement: WholesaleStatement, period: string | null): string {
    const euros = (cents: number | null) => (cents === null ? '' : (cents / 100).toFixed(2).replace('.', ','));
    const header = ['Client', 'Offre', 'Collaborateurs facturables', 'Prix public (€ HT / mois)', 'Remise (€)', 'Net à facturer par Humely (€ HT / mois)', 'Facturé ce mois'];
    const rows = statement.lines.map((l) => [l.name, l.plan, l.billableSeats, euros(l.listCents), euros(l.discountCents), euros(l.netCents), l.billed ? 'oui' : 'non (organisation suspendue ou archivée)']);
    const cell = (v: string | number) => `"${String(v).replace(/"/g, '""')}"`;
    const total = ['TOTAL', '', statement.billedCollaborators, euros(statement.listCents), euros(statement.discountCents), euros(statement.netCents), ''];
    return `﻿${[[`Relevé de facturation de gros${period ? ` ${period}` : ' (estimation)'}`], header, ...rows, total].map((r) => r.map(cell).join(';')).join('\r\n')}\r\n`;
  }

  /** On the 1st of each month, 02:00 UTC: close the month that just ended for every reseller that has wholesale clients. Idempotent. */
  @Cron('0 2 1 * *')
  async closePreviousMonthForAll(now: Date = new Date()) {
    if (!this.database.enabled) return 0;
    const period = previousPeriod(now);
    const partners = await this.database.client.selectDistinct({ id: partnerClientBilling.partnerUserId }).from(partnerClientBilling);
    let closed = 0;
    for (const p of partners) {
      try { await this.close(p.id, period, 'système'); closed += 1; } catch { /* already closed, or nothing to close */ }
    }
    return closed;
  }

  /** Staff view: the periods closed for a reseller. */
  async closingsOf(partnerUserIds: string[]) {
    if (partnerUserIds.length === 0) return [];
    return this.database.client.select({ partnerUserId: partnerStatements.partnerUserId, period: partnerStatements.period, netCents: partnerStatements.netCents }).from(partnerStatements).where(inArray(partnerStatements.partnerUserId, partnerUserIds)).orderBy(desc(partnerStatements.period));
  }
}

export { periodOf };
