import { Injectable } from '@nestjs/common';
import { PortfolioReportService } from './portfolio-report.service';
import { PortfolioService } from './portfolio.service';
import { MIN_PEERS, aggregates, positions, BAND_LABEL, type Band } from './portfolio-benchmark';
import { SUGGESTIONS, answer, understand, type AssistantClient } from './portfolio-assistant';

/**
 * Comparison between clients and the analysis assistant. Both read the same per-client figures as the report (so only clients whose risk the person may
 * read, `risk.view` there) and run entirely on the server's own data: no client figure leaves for a third-party service.
 */
@Injectable()
export class PortfolioInsightsService {
  constructor(private readonly reports: PortfolioReportService, private readonly portfolio: PortfolioService) {}

  /**
   * The aggregate of the portfolio (quartiles of each metric, suppressed below the minimum crowd) and, for each client, where it stands against the OTHERS
   * (a quartile band, in words). No client is ever shown another client's figure: only the aggregate of the rest.
   */
  async benchmark(userId: string) {
    const { rows } = await this.reports.scope(userId, undefined, 'view');
    const active = rows.filter((r) => r.status === 'ACTIVE');
    const pos = new Map(positions(active).map((p) => [p.organizationId, p.bands]));
    return {
      minPeers: MIN_PEERS,
      clients: active.length,
      aggregates: aggregates(active),
      positions: active.map((r) => ({ id: r.organizationId, name: r.name, score: r.score, bands: Object.fromEntries(Object.entries(pos.get(r.organizationId) ?? {}).map(([k, b]) => [k, b ? { band: b, label: BAND_LABEL[b] } : null])) })).sort((a, b) => a.name.localeCompare(b.name, 'fr', { sensitivity: 'base' })),
    };
  }

  /** One client's headline band for its read-only space (the risk score metric only), or null when there is no crowd to compare with. */
  async scoreBand(userId: string, organizationId: string): Promise<{ band: Band; label: string } | null> {
    const { rows } = await this.reports.scope(userId, undefined, 'view');
    const active = rows.filter((r) => r.status === 'ACTIVE');
    const band = positions(active).find((p) => p.organizationId === organizationId)?.bands.score ?? null;
    return band ? { band, label: BAND_LABEL[band] } : null;
  }

  /** A question about the portfolio, answered from the figures (assistant/closed list of intents: see portfolio-assistant.ts). */
  async ask(userId: string, question: string) {
    const [{ rows }, items] = await Promise.all([this.reports.scope(userId, undefined, 'view'), this.portfolio.items(userId)]);
    const rowOf = new Map(rows.map((r) => [r.organizationId, r]));
    const clients: AssistantClient[] = items.filter((i) => i.status !== 'ARCHIVED').map((i) => ({ id: i.id, name: i.name, status: i.status, row: rowOf.get(i.id) ?? null, signalCodes: i.attention.map((a) => a.code), signalLabels: i.attention.map((a) => a.label) }));
    const intent = understand(question.slice(0, 300));
    return { question: question.slice(0, 300), ...answer(intent, clients), note: 'Réponse calculée sur vos chiffres, sans envoyer de donnée à un service externe.', suggestionsList: SUGGESTIONS };
  }
}
