import { Injectable } from '@nestjs/common';
import { renderRiskReport, riskReportFileName } from './risk-export-render';
import type { RiskExportOverview } from './risk-export';

/** « Rapport direction » (aggregate only, never a person). The drawing lives in risk-export-render.ts, free of Nest so Jest can render it. */
@Injectable()
export class RiskExportPdfService {
  generate(overview: RiskExportOverview, organizationName: string): Promise<Buffer> {
    return renderRiskReport(overview, organizationName);
  }

  fileName(overview: RiskExportOverview, organizationName: string): string {
    return riskReportFileName(overview, organizationName);
  }
}
