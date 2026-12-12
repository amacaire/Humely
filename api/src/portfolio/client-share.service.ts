import { ConflictException, ForbiddenException, Injectable, NotFoundException } from '@nestjs/common';
import { and, desc, eq, isNull, sql } from 'drizzle-orm';
import { DatabaseService } from '../db/database.service';
import { hiddenBy, minGroupSizes } from './risk-privacy-floor';
import { campaigns, clientShares, organizations, riskAggregateSnapshots } from '../db/schema';
import { AuditService } from '../audit/audit.service';
import { generateSecureToken, hashToken } from '../common/tokens';
import { BrandingService } from '../organizations/branding.service';
import { CURRENT_MODEL } from '../risk/engine/config';
import { RISK_LEVEL_LABELS } from '../risk/engine/explain';
import { appBaseUrl } from '../training/course-invite.service';
import { MFA_REQUIRED_MESSAGE, loadAccess } from './portfolio-access';
import { MAX_SHARES_PER_CLIENT, SHARE_UNAVAILABLE, cleanShareLabel, clampShareDays, shareExpiry, shareState } from './client-share';
import { PortfolioInsightsService } from './portfolio-insights.service';

const MODEL = CURRENT_MODEL.version;

/**
 * The read-only space of a client, for its executive: a PUBLIC link with no account. What it shows is aggregates only — the risk level and its trend, the three
 * rates, the evolution, the names and dates of recent campaigns — never a person, an address or an individual figure, and nothing when the risk model itself
 * masks the figures (too few people). The link is secret (its hash is stored), expires (30 days by default, 180 at most) and can be withdrawn at any time; every
 * creation and withdrawal is written in the CLIENT's own history, so the client always knows who looks at it, and how many times.
 */
@Injectable()
export class ClientShareService {
  constructor(
    private readonly database: DatabaseService,
    private readonly audit: AuditService,
    private readonly branding: BrandingService,
    private readonly insights: PortfolioInsightsService,
  ) {}

  /** The caller must manage the client (OWNER, ADMIN) and be able to read its risk and reports there. A stranger's id is a 404, a missing right a 403. */
  private async authority(userId: string, organizationId: string) {
    const { byId } = await loadAccess(this.database, userId, [organizationId]);
    const access = byId.get(organizationId);
    if (!access) throw new NotFoundException('Organisation introuvable.');
    if (access.mfaBlocked) throw new ForbiddenException({ code: 'MFA_SETUP_REQUIRED', message: MFA_REQUIRED_MESSAGE });
    if (access.role !== 'OWNER' && access.role !== 'ADMIN') throw new ForbiddenException('Réservé aux propriétaires et administrateurs du client.');
    if (!access.permissions.has('risk.view') || !access.permissions.has('reports.view')) throw new ForbiddenException('Il faut pouvoir voir le risque humain et les rapports de ce client.');
    return access;
  }

  async list(userId: string, organizationId: string) {
    await this.authority(userId, organizationId);
    const rows = await this.database.client.select().from(clientShares).where(eq(clientShares.organizationId, organizationId)).orderBy(desc(clientShares.createdAt)).limit(50);
    return rows.map((s) => ({ id: s.id, label: s.label, state: shareState(s), createdAt: s.createdAt.toISOString(), expiresAt: s.expiresAt.toISOString(), lastViewedAt: s.lastViewedAt?.toISOString() ?? null, viewCount: s.viewCount, includeBenchmark: s.includeBenchmark }));
  }

  /** The link is in THIS answer and nowhere else. */
  async create(userId: string, actorEmail: string, organizationId: string, input: { label?: unknown; days?: unknown; includeBenchmark?: unknown }) {
    const access = await this.authority(userId, organizationId);
    if (access.status === 'ARCHIVED') throw new ConflictException('Ce client est archivé.');
    const [{ n }] = await this.database.client.select({ n: sql<number>`count(*)::int` }).from(clientShares).where(and(eq(clientShares.organizationId, organizationId), isNull(clientShares.revokedAt), sql`${clientShares.expiresAt} > now()`));
    if (Number(n) >= MAX_SHARES_PER_CLIENT) throw new ConflictException(`Au plus ${MAX_SHARES_PER_CLIENT} liens actifs par client : retirez-en un.`);
    const token = generateSecureToken();
    const days = clampShareDays(input.days);
    const [row] = await this.database.client.insert(clientShares).values({ organizationId, createdBy: userId, tokenHash: hashToken(token), label: cleanShareLabel(input.label), expiresAt: shareExpiry(days), includeBenchmark: input.includeBenchmark === true }).returning();
    await this.audit.record({ organizationId, actorEmail, action: 'CLIENT_SHARE_CREATED', resourceType: 'client_share', resourceId: row.id, metadata: { label: row.label, days, includeBenchmark: row.includeBenchmark } });
    return { id: row.id, expiresAt: row.expiresAt.toISOString(), url: `${appBaseUrl()}/partage/${token}` };
  }

  async revoke(userId: string, actorEmail: string, organizationId: string, shareId: string) {
    await this.authority(userId, organizationId);
    const [row] = await this.database.client.update(clientShares).set({ revokedAt: new Date() }).where(and(eq(clientShares.id, shareId), eq(clientShares.organizationId, organizationId), isNull(clientShares.revokedAt))).returning({ id: clientShares.id, label: clientShares.label });
    if (!row) throw new NotFoundException('Lien introuvable.');
    await this.audit.record({ organizationId, actorEmail, action: 'CLIENT_SHARE_REVOKED', resourceType: 'client_share', resourceId: shareId, metadata: { label: row.label } });
    return { revoked: true };
  }

  // ── The public view ──────────────────────────────────────────────────────────────────────────────────────────────────────────

  async view(rawToken: string) {
    const [share] = await this.database.client.select().from(clientShares).where(eq(clientShares.tokenHash, hashToken(rawToken)));
    if (!share || shareState(share) !== 'ACTIVE') throw new NotFoundException({ code: 'SHARE_UNAVAILABLE', message: SHARE_UNAVAILABLE });
    await this.database.client.update(clientShares).set({ lastViewedAt: new Date(), viewCount: sql`${clientShares.viewCount} + 1` }).where(eq(clientShares.id, share.id));
    const organizationId = share.organizationId;
    // The client's own name always; the identity (logo, and the cabinet's name) is whatever the client wears.
    const [own] = await this.database.client.select({ name: organizations.name, brandOrganizationId: organizations.brandOrganizationId }).from(organizations).where(eq(organizations.id, organizationId));
    const identity = await this.branding.publicBranding(organizationId);

    const snapshots = await this.database.client.select({ score: riskAggregateSnapshots.score, level: riskAggregateSnapshots.riskLevel, trend: riskAggregateSnapshots.trend, change30d: riskAggregateSnapshots.change30d, change90d: riskAggregateSnapshots.change90d, coverage: riskAggregateSnapshots.coveragePercent, suppressed: riskAggregateSnapshots.suppressed, measuredCount: riskAggregateSnapshots.measuredCount, rates: riskAggregateSnapshots.rates, calculatedOn: riskAggregateSnapshots.calculatedOn, dataState: riskAggregateSnapshots.dataState })
      .from(riskAggregateSnapshots).where(and(eq(riskAggregateSnapshots.organizationId, organizationId), eq(riskAggregateSnapshots.calculationVersion, MODEL), isNull(riskAggregateSnapshots.groupId))).orderBy(desc(riskAggregateSnapshots.calculatedOn)).limit(90);
    const latest = snapshots[0] ?? null;
    const floor = (await minGroupSizes(this.database, [organizationId])).get(organizationId);
    // Hidden by the client's own threshold, today's — not only the one in force when the figure was calculated.
    const masked = latest ? hiddenBy(latest, floor) : false;
    const rates = (latest?.rates ?? {}) as Record<string, number | null | undefined>;
    const pct = (v: number | null | undefined) => (masked || typeof v !== 'number' ? null : Math.round(v * 100));
    // At most 12 points, one per week at the most: a trend, not a log.
    const series: Array<{ date: string; score: number }> = [];
    for (const s of snapshots) { if (hiddenBy(s, floor) || s.score === null) continue; const last = series[series.length - 1]; if (!last || (new Date(last.date).getTime() - new Date(s.calculatedOn).getTime()) / 86_400_000 >= 7) series.push({ date: s.calculatedOn, score: s.score }); if (series.length === 12) break; }

    const recent = await this.database.client.select({ name: campaigns.name, status: campaigns.status, completedAt: campaigns.completedAt }).from(campaigns).where(and(eq(campaigns.organizationId, organizationId), eq(campaigns.status, 'COMPLETED'))).orderBy(desc(campaigns.completedAt)).limit(5);

    let benchmark: { label: string } | null = null;
    if (share.includeBenchmark && share.createdBy) benchmark = await this.insights.scoreBand(share.createdBy, organizationId).catch(() => null);

    return {
      organization: { name: own?.name ?? identity.name, logoUrl: identity.logoUrl },
      cabinet: own?.brandOrganizationId ? { name: identity.name } : null,
      expiresAt: share.expiresAt.toISOString(),
      label: share.label,
      generatedAt: new Date().toISOString(),
      risk: !latest ? null : masked ? { masked: true } : {
        masked: false, score: latest.score, level: latest.level, levelLabel: latest.level ? RISK_LEVEL_LABELS[latest.level as keyof typeof RISK_LEVEL_LABELS] : null, trend: latest.trend, change30d: latest.change30d, change90d: latest.change90d, coverage: latest.coverage, calculatedOn: latest.calculatedOn, dataState: latest.dataState,
      },
      rates: { click: pct(rates.clickRate90), report: pct(rates.reportRate90), training: pct(rates.trainingCompletionRate) },
      series,
      campaigns: recent.map((c) => ({ name: c.name, completedAt: c.completedAt?.toISOString() ?? null })),
      benchmark,
    };
  }
}
