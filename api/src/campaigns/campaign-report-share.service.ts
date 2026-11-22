import { GoneException, Injectable, NotFoundException } from '@nestjs/common';
import { and, eq } from 'drizzle-orm';
import { DatabaseService } from '../db/database.service';
import { campaigns, organizations } from '../db/schema';
import { generateSecureToken, hashToken } from '../common/tokens';
import { CampaignAnalyticsService } from './campaign-analytics.service';
import { toPublicReport } from './public-report';
import { ReportsService } from '../reports/reports.service';
import { PrivacySettingsService } from '../privacy/privacy-settings.service';
import { THRESHOLDS } from '../reports/thresholds';
import { SAMPLE_POLICY } from '../reports/reliability';
import { DEFAULT_SHARE_DURATION_DAYS, isShareActive, shareExpiresAt, type ShareDurationDays } from './report-share-expiry';

/**
 * Public, no-login sharing of one campaign's aggregate report — the "send a sales/demo link to a
 * stakeholder with no Humely account" feature. Same security posture as every other public token
 * in this codebase (employee_portal_links.tokenHash, training_assignments.accessTokenHash): only a
 * hash is ever stored, the raw token is shown exactly once (right after creating or rotating it)
 * and can never be recovered afterwards, and issuing a new one always invalidates the old —
 * there is deliberately no way to have two valid links to the same campaign at once. Every link also expires (7, 30 or 90
 * days, report-share-expiry.ts): an expired link answers exactly like a revoked one.
 *
 * What a holder of the link can see is assembled by ALLOW-LIST in public-report.ts — never the raw report. It holds
 * the campaign's aggregate figures, the analysis the rules engine draws from them, and the organisation's own name/logo (a
 * report shown to an outside stakeholder should say whose results they are). It holds no name, no e-mail, no id, nothing about
 * another campaign or group — and, because a figure on a handful of people is almost an individual result, no figure at all
 * under the organisation's confidentiality threshold.
 */
@Injectable()
export class CampaignReportShareService {
  constructor(
    private readonly database: DatabaseService,
    private readonly analytics: CampaignAnalyticsService,
    private readonly reports: ReportsService,
    private readonly privacy: PrivacySettingsService,
  ) {}

  private get db() {
    return this.database.client;
  }

  async getStatus(organizationId: string, campaignId: string) {
    const [row] = await this.db
      .select({ hash: campaigns.reportShareTokenHash, createdAt: campaigns.reportShareCreatedAt, expiresAt: campaigns.reportShareExpiresAt })
      .from(campaigns)
      .where(and(eq(campaigns.id, campaignId), eq(campaigns.organizationId, organizationId)));
    if (!row) throw new NotFoundException('Campagne introuvable.');
    const active = Boolean(row.hash) && isShareActive(row.expiresAt);
    return { enabled: active, expired: Boolean(row.hash) && !active, createdAt: row.hash ? row.createdAt : null, expiresAt: row.hash ? row.expiresAt : null };
  }

  /** Always issues a fresh token — see the class comment for why rotating (rather than failing if
   * one already exists) is the right default: it is also the only way to see a working link again
   * once the page that first showed it is closed. */
  async createOrRotate(organizationId: string, campaignId: string, days: ShareDurationDays = DEFAULT_SHARE_DURATION_DAYS) {
    const token = generateSecureToken();
    const createdAt = new Date();
    const expiresAt = shareExpiresAt(createdAt, days);
    const [updated] = await this.db
      .update(campaigns)
      .set({ reportShareTokenHash: hashToken(token), reportShareCreatedAt: createdAt, reportShareExpiresAt: expiresAt })
      .where(and(eq(campaigns.id, campaignId), eq(campaigns.organizationId, organizationId)))
      .returning({ id: campaigns.id });
    if (!updated) throw new NotFoundException('Campagne introuvable.');
    return { token, createdAt, expiresAt };
  }

  async revoke(organizationId: string, campaignId: string) {
    const [updated] = await this.db
      .update(campaigns)
      .set({ reportShareTokenHash: null, reportShareCreatedAt: null, reportShareExpiresAt: null })
      .where(and(eq(campaigns.id, campaignId), eq(campaigns.organizationId, organizationId)))
      .returning({ id: campaigns.id });
    if (!updated) throw new NotFoundException('Campagne introuvable.');
    return { enabled: false as const };
  }

  /** Token → the public report. Teaches nothing on failure beyond "this link isn't valid any
   * more" — never distinguishes "never existed", "revoked", "expired" and "organization deactivated" to the
   * caller, the same discipline every other public resolver in this codebase already follows. */
  async resolveAndBuildReport(rawToken: string) {
    const [row] = await this.db
      .select({
        campaignId: campaigns.id,
        organizationId: campaigns.organizationId,
        orgName: organizations.name,
        orgLogo: organizations.logoDataUrl,
        orgActive: organizations.isActive,
        expiresAt: campaigns.reportShareExpiresAt,
      })
      .from(campaigns)
      .innerJoin(organizations, eq(organizations.id, campaigns.organizationId))
      .where(eq(campaigns.reportShareTokenHash, hashToken(rawToken)));

    if (!row || !row.orgActive || !isShareActive(row.expiresAt)) {
      throw new GoneException({ statusCode: 410, code: 'INVALID', message: 'Ce lien n’est plus valide.' });
    }

    // The reader of a public link may not see individuals: the organisation's threshold applies, exactly as for a reader limited to some groups.
    const minGroupSize = await this.privacy.minGroupSize(row.organizationId);
    const report = await this.analytics.getReport(row.organizationId, row.campaignId, { hideBelow: minGroupSize });
    const analysis = !report.privacy.suppressed && report.kpis.sent > 0 ? await this.reports.getPublicCampaignAnalysis(row.organizationId, row.campaignId) : null;
    return toPublicReport({
      now: new Date(),
      organization: { name: row.orgName, logoDataUrl: row.orgLogo },
      minGroupSize,
      report,
      analysis,
      constants: { thresholds: THRESHOLDS, samplePolicy: SAMPLE_POLICY },
    });
  }
}
