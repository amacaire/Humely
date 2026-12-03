import { Injectable } from '@nestjs/common';
import { PortfolioReportService } from './portfolio-report.service';
import { positions, BAND_LABEL, type Band } from './portfolio-benchmark';

/**
 * Where a client stands against the OTHERS of the portfolio, for the headline band of its read-only shared report. Reads the same per-client figures as the
 * report (so only clients whose risk the person may read, `risk.view` there) and runs on the server's own data. No client is ever shown another client's figure.
 */
@Injectable()
export class PortfolioInsightsService {
  constructor(private readonly reports: PortfolioReportService) {}

  /** One client's headline band for its read-only space (the risk score metric only), or null when there is no crowd to compare with. */
  async scoreBand(userId: string, organizationId: string): Promise<{ band: Band; label: string } | null> {
    const { rows } = await this.reports.scope(userId, undefined, 'view');
    const active = rows.filter((r) => r.status === 'ACTIVE');
    const band = positions(active).find((p) => p.organizationId === organizationId)?.bands.score ?? null;
    return band ? { band, label: BAND_LABEL[band] } : null;
  }
}
