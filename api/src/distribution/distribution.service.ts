import { BadRequestException, ConflictException, ForbiddenException, Injectable, NotFoundException } from '@nestjs/common';
import { and, desc, eq, inArray, or, sql } from 'drizzle-orm';
import { DatabaseService } from '../db/database.service';
import { distributionLinks, users } from '../db/schema';
import { AuditService } from '../audit/audit.service';
import { portfolioCounters } from '../portfolio/portfolio-rules';
import { PortfolioService } from '../portfolio/portfolio.service';

export const MAX_LINKS_PER_DISTRIBUTOR = 50;
const norm = (e: string) => e.trim().toLowerCase();

/**
 * Distributor → reseller → client. A distributor (a platform-granted account, like a reseller) can ask a reseller to be linked; ONLY once the reseller
 * accepts does the distributor see anything, and what it sees is the AGGREGATE counters of that reseller's portfolio (how many clients, how many active,
 * late payments, trials, attention) — never a client's name, a person or a figure of a client. Either side can end the link at any time and the view ends with it.
 * The distributor does not enter, administer or read any client: the link adds no right over an organisation.
 */
@Injectable()
export class DistributionService {
  constructor(private readonly database: DatabaseService, private readonly audit: AuditService, private readonly portfolio: PortfolioService) {}

  private async assertDistributor(userId: string) {
    const [u] = await this.database.client.select({ ok: users.canDistribute }).from(users).where(eq(users.id, userId));
    if (!u?.ok) throw new ForbiddenException('Ce compte n’est pas distributeur.');
  }

  /** The distributor's side: the links it created, with the aggregate counters of the accepted ones. */
  async asDistributor(userId: string) {
    await this.assertDistributor(userId);
    const links = await this.database.client.select().from(distributionLinks).where(and(eq(distributionLinks.distributorUserId, userId), inArray(distributionLinks.status, ['PENDING', 'ACTIVE']))).orderBy(desc(distributionLinks.createdAt));
    const out = [];
    for (const l of links) {
      let counters: ReturnType<typeof portfolioCounters> | null = null;
      let name: string | null = null;
      if (l.status === 'ACTIVE' && l.resellerUserId) {
        counters = portfolioCounters(await this.portfolio.items(l.resellerUserId));
        const [r] = await this.database.client.select({ name: users.name }).from(users).where(eq(users.id, l.resellerUserId));
        name = r?.name ?? null;
      }
      out.push({ id: l.id, email: l.resellerEmail, name, status: l.status, createdAt: l.createdAt.toISOString(), respondedAt: l.respondedAt?.toISOString() ?? null, counters });
    }
    const total = out.reduce((t, l) => t + (l.counters?.total ?? 0), 0);
    return { links: out, totals: { resellers: out.filter((l) => l.status === 'ACTIVE').length, clients: total } };
  }

  async invite(userId: string, actorEmail: string, rawEmail: string) {
    await this.assertDistributor(userId);
    const email = norm(rawEmail);
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email) || email.length > 255) throw new BadRequestException('Adresse e-mail invalide.');
    if (email === norm(actorEmail)) throw new BadRequestException('Vous ne pouvez pas vous lier à vous-même.');
    const [{ n }] = await this.database.client.select({ n: sql<number>`count(*)::int` }).from(distributionLinks).where(and(eq(distributionLinks.distributorUserId, userId), inArray(distributionLinks.status, ['PENDING', 'ACTIVE'])));
    if (Number(n) >= MAX_LINKS_PER_DISTRIBUTOR) throw new ConflictException(`Au plus ${MAX_LINKS_PER_DISTRIBUTOR} revendeurs liés.`);
    const [live] = await this.database.client.select({ id: distributionLinks.id }).from(distributionLinks).where(and(eq(distributionLinks.distributorUserId, userId), eq(distributionLinks.resellerEmail, email), inArray(distributionLinks.status, ['PENDING', 'ACTIVE'])));
    // The same answer whether the address belongs to an account or not, and whether a link already exists: asking says nothing about who is on Humely.
    if (!live) {
      const [account] = await this.database.client.select({ id: users.id }).from(users).where(eq(users.email, email));
      const [row] = await this.database.client.insert(distributionLinks).values({ distributorUserId: userId, resellerUserId: account?.id ?? null, resellerEmail: email }).returning({ id: distributionLinks.id });
      await this.audit.record({ organizationId: null, actorEmail, action: 'DISTRIBUTION_LINK_REQUESTED', resourceType: 'distribution_link', resourceId: row.id, metadata: {} });
    }
    return { requested: true };
  }

  /** The reseller's side: who asked to see their aggregates, and who currently does. */
  async asReseller(userId: string, email: string) {
    const links = await this.database.client.select({ id: distributionLinks.id, status: distributionLinks.status, createdAt: distributionLinks.createdAt, distributorName: users.name, distributorEmail: users.email })
      .from(distributionLinks).innerJoin(users, eq(users.id, distributionLinks.distributorUserId))
      .where(and(or(eq(distributionLinks.resellerUserId, userId), eq(distributionLinks.resellerEmail, norm(email))), inArray(distributionLinks.status, ['PENDING', 'ACTIVE']))).orderBy(desc(distributionLinks.createdAt));
    return { links: links.map((l) => ({ id: l.id, status: l.status, distributorName: l.distributorName, distributorEmail: l.distributorEmail, createdAt: l.createdAt.toISOString() })), shared: ['le nombre de vos clients (actifs, suspendus)', 'le nombre de paiements en retard et d’essais', 'le nombre de clients à traiter'], neverShared: ['le nom d’un client', 'une personne ou un chiffre propre à un client', 'un accès à un client'] };
  }

  private async linkOf(userId: string, email: string, id: string) {
    const [l] = await this.database.client.select().from(distributionLinks).where(eq(distributionLinks.id, id));
    if (!l) throw new NotFoundException('Lien introuvable.');
    const isDistributor = l.distributorUserId === userId;
    const isReseller = l.resellerUserId === userId || l.resellerEmail === norm(email);
    if (!isDistributor && !isReseller) throw new NotFoundException('Lien introuvable.');
    return { link: l, isDistributor, isReseller };
  }

  async accept(userId: string, email: string, id: string) {
    const { link, isReseller } = await this.linkOf(userId, email, id);
    if (!isReseller) throw new ForbiddenException('Seul le revendeur invité peut accepter.');
    if (link.status !== 'PENDING') throw new ConflictException('Cette demande n’est plus en attente.');
    const [u] = await this.database.client.select({ ok: users.canCreateOrganizations }).from(users).where(eq(users.id, userId));
    if (!u?.ok) throw new ForbiddenException('Seul un compte revendeur peut être lié à un distributeur.');
    await this.database.client.update(distributionLinks).set({ status: 'ACTIVE', resellerUserId: userId, respondedAt: new Date() }).where(eq(distributionLinks.id, id));
    await this.audit.record({ organizationId: null, actorEmail: email, action: 'DISTRIBUTION_LINK_ACCEPTED', resourceType: 'distribution_link', resourceId: id, metadata: {} });
    return { accepted: true };
  }

  /** Declines a request, or ends a link: either side, at any time. The distributor's view of this reseller ends at once. */
  async end(userId: string, email: string, id: string) {
    const { link, isDistributor } = await this.linkOf(userId, email, id);
    if (link.status !== 'PENDING' && link.status !== 'ACTIVE') throw new ConflictException('Ce lien est déjà terminé.');
    const declined = link.status === 'PENDING' && !isDistributor;
    await this.database.client.update(distributionLinks).set({ status: declined ? 'DECLINED' : 'REVOKED', endedAt: new Date(), endedBy: isDistributor ? 'DISTRIBUTOR' : 'RESELLER', respondedAt: link.respondedAt ?? new Date() }).where(eq(distributionLinks.id, id));
    await this.audit.record({ organizationId: null, actorEmail: email, action: declined ? 'DISTRIBUTION_LINK_DECLINED' : 'DISTRIBUTION_LINK_ENDED', resourceType: 'distribution_link', resourceId: id, metadata: { by: isDistributor ? 'DISTRIBUTOR' : 'RESELLER' } });
    return { ended: true };
  }
}
