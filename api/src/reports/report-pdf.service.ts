import { Injectable } from '@nestjs/common';
import { BrandingService } from '../organizations/branding.service';
import { buildReportModel, reportFileName, type RenderContext } from './pdf/report-content';
import { renderReport } from './pdf/render';
import type { ReportOverview } from './reports.service';

/**
 * The PDF of a report — campaign or organisation — rendered from the very ReportOverview the Reports page shows, so the
 * document can never state other figures than the page. Editorial content: pdf/report-content.ts (pure, tested);
 * composition: pdf/render.ts; visual system: pdf/theme.ts and pdf/canvas.ts. Read-only: generating a PDF writes nothing.
 */
@Injectable()
export class ReportPdfService {
  constructor(private readonly branding: BrandingService) {}

  /** `organizationId`: the opening page then shows the organisation's logo (PNG/JPEG — Paramètres → Général).
   * `options.snapshot`: the archived report being rendered, named in the evidence section (its figures are frozen). */
  async generate(overview: ReportOverview, organizationId?: string, options: { snapshot?: RenderContext['snapshot'] } = {}): Promise<Buffer> {
    const logo = organizationId ? await this.branding.pdfLogo(organizationId).catch(() => null) : null;
    const generatedAt = new Date();
    const model = buildReportModel(overview, { generatedAt, snapshot: options.snapshot ?? null });
    return renderReport(model, { logo, generatedAt, timeZone: overview.timeZone, organizationName: overview.organization.name, snapshotName: options.snapshot?.name ?? null });
  }

  /** The download's name: the organisation and period, the group, the campaign and day, or the archive's own name — ASCII, no identifier, no personal data. */
  fileName(overview: ReportOverview, options: { snapshot?: RenderContext['snapshot'] } = {}): string {
    return reportFileName(overview, { generatedAt: new Date(), snapshot: options.snapshot ?? null });
  }
}
