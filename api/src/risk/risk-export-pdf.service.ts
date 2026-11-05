import { Injectable } from '@nestjs/common';
import PDFDocument from 'pdfkit';
import type { RiskExportOverview } from './risk-export';
import { RISK_LEVEL_LABELS } from './engine';
import type { RiskLevel } from './engine';

// Same brand palette as ReportPdfService (api/src/reports/report-pdf.service.ts) so an export never
// looks like a different product from the one it came out of. A smaller, dedicated set of drawing
// helpers rather than reusing that class's (private, campaign-report-shaped) ones — this report is one
// page of a dashboard snapshot, not a multi-section audit document.
const COLOR = {
  ink: '#0f172a',
  subtle: '#64748b',
  muted: '#94a3b8',
  hairline: '#e2e8f0',
  surface: '#f8fafc',
  violet: '#7c3aed',
  emerald: '#059669',
  amber: '#f59e0b',
  white: '#ffffff',
};
const LEVEL_COLOR: Record<RiskLevel, string> = { VERY_LOW: '#059669', LOW: '#65a30d', MODERATE: '#f59e0b', HIGH: '#ea580c', VERY_HIGH: '#e11d48' };
const RISK_LEVELS: RiskLevel[] = ['VERY_LOW', 'LOW', 'MODERATE', 'HIGH', 'VERY_HIGH'];
const PERIOD_LABELS: Record<string, string> = { '30d': '30 jours', '90d': '90 jours', '180d': '180 jours', '1y': '1 an' };

const PAGE = { width: 595.28, height: 841.89 };
const MARGIN = { top: 56, bottom: 48, left: 56, right: 56 };
const CONTENT_WIDTH = PAGE.width - MARGIN.left - MARGIN.right;

function formatDate(value: string | Date | null): string {
  if (!value) return 'N/A';
  const date = typeof value === 'string' ? new Date(value) : value;
  return Number.isNaN(date.getTime()) ? 'N/A' : date.toLocaleDateString('fr-FR', { day: '2-digit', month: 'long', year: 'numeric' });
}

@Injectable()
export class RiskExportPdfService {
  async generate(overview: RiskExportOverview, organizationName: string): Promise<Buffer> {
    const doc = new PDFDocument({ size: 'A4', margins: MARGIN, bufferPages: true });
    const chunks: Buffer[] = [];
    doc.on('data', (chunk) => chunks.push(chunk));
    const done = new Promise<Buffer>((resolve) => doc.on('end', () => resolve(Buffer.concat(chunks))));

    this.drawHeader(doc, overview, organizationName);

    if (overview.suppressed) {
      this.paragraph(doc, 'Groupe trop petit pour afficher un score.', { bold: true });
      this.paragraph(doc, `Pour protéger les personnes, aucun détail n’est affiché pour un groupe de moins de ${overview.minGroupSize ?? 5} employés mesurés.`, { color: COLOR.muted });
    } else if (!overview.hero || overview.hero.score === null || !overview.kpis) {
      this.paragraph(doc, 'Pas assez de données pour le moment.', { bold: true });
      this.paragraph(doc, 'Aucun score n’est affiché tant qu’aucune simulation n’a encore été mesurée sur cette période.', { color: COLOR.muted });
    } else {
      this.drawHero(doc, overview);
      this.paragraph(doc, overview.executiveSummary, { color: COLOR.subtle, size: 9.5 });
      doc.moveDown(0.4);

      this.sectionLabel(doc, 'Dimensions du risque');
      this.horizontalBars(doc, (overview.dimensions ?? []).map((d) => ({ label: d.label, value: d.value ?? 0, caption: d.value !== null ? `${d.value}/100` : d.configDependent ? 'Non mesurée (config.)' : 'Non mesurée', color: COLOR.violet })), { max: 100 });

      this.sectionLabel(doc, 'Répartition par niveau');
      const counts = overview.distribution?.counts ?? {};
      this.horizontalBars(
        doc,
        RISK_LEVELS.map((level) => ({ label: RISK_LEVEL_LABELS[level], value: counts[level] ?? 0, caption: String(counts[level] ?? 0), color: LEVEL_COLOR[level] })),
      );

      this.sectionLabel(doc, 'Évolution du risque humain');
      this.lineChart(doc, overview.series);

      const colTop = doc.y;
      const colWidth = (CONTENT_WIDTH - 20) / 2;
      this.sectionLabel(doc, 'Ce qui pèse sur le risque');
      this.bulletList(doc, overview.topRiskDrivers.map((d) => `${d.label} (+${Math.round(d.impact)} pts)`), { color: COLOR.amber, emptyLabel: 'Aucun facteur de risque marquant.', width: colWidth });
      const leftBottom = doc.y;

      doc.y = colTop;
      doc.x = MARGIN.left + colWidth + 20;
      this.sectionLabel(doc, 'Ce qui s’améliore', MARGIN.left + colWidth + 20);
      this.bulletList(doc, overview.positiveSignals.map((d) => `${d.label} (${Math.round(d.impact)} pts)`), { color: COLOR.emerald, emptyLabel: 'Pas encore de signal positif mesurable.', width: colWidth, x: MARGIN.left + colWidth + 20 });
      doc.x = MARGIN.left;
      doc.y = Math.max(leftBottom, doc.y);
    }

    this.drawFooter(doc);
    doc.end();
    return done;
  }

  private drawHeader(doc: PDFKit.PDFDocument, overview: RiskExportOverview, organizationName: string) {
    doc.fillColor(COLOR.violet).font('Helvetica-Bold').fontSize(11).text('HUMELY · RISQUE HUMAIN', MARGIN.left, MARGIN.top, { characterSpacing: 1 });
    doc.fillColor(COLOR.ink).font('Helvetica-Bold').fontSize(20).text(organizationName, MARGIN.left, doc.y + 4);
    const scopeLabel = overview.scope === 'GROUP' ? 'Vue par groupe' : 'Vue de l’organisation';
    doc.fillColor(COLOR.subtle).font('Helvetica').fontSize(10).text(`${scopeLabel} · Période analysée : ${PERIOD_LABELS[overview.period] ?? overview.period} · Calculé le ${formatDate(overview.calculatedAt)}`, MARGIN.left, doc.y + 2);
    doc.moveTo(MARGIN.left, doc.y + 12).lineTo(PAGE.width - MARGIN.right, doc.y + 12).lineWidth(1).strokeColor(COLOR.hairline).stroke();
    doc.y += 22;
  }

  private drawFooter(doc: PDFKit.PDFDocument) {
    const y = PAGE.height - MARGIN.bottom + 8;
    doc.fontSize(8).fillColor(COLOR.muted).font('Helvetica').text(
      `Généré le ${formatDate(new Date())} · Document confidentiel — usage interne. Le score estime un risque comportemental observé ; ce n’est pas un jugement sur une personne.`,
      MARGIN.left, y, { width: CONTENT_WIDTH },
    );
  }

  private drawHero(doc: PDFKit.PDFDocument, overview: RiskExportOverview) {
    const hero = overview.hero!;
    const kpis = overview.kpis!;
    this.kpiGrid(doc, [
      { label: 'Risque humain', value: `${hero.score}/100`, sub: hero.riskLevelLabel ?? undefined },
      { label: 'Confiance', value: `${hero.confidence}/100` },
      { label: 'Personnes mesurées', value: `${hero.measured}/${hero.users}` },
      { label: 'Taux de signalement (90j)', value: kpis.reportingRate.value !== null ? `${kpis.reportingRate.value}%` : '—' },
    ]);
    doc.moveDown(0.6);
  }

  private kpiGrid(doc: PDFKit.PDFDocument, cards: Array<{ label: string; value: string; sub?: string }>) {
    const gap = 10;
    const cardWidth = (CONTENT_WIDTH - gap * 3) / 4;
    const cardHeight = 58;
    const top = doc.y;
    cards.forEach((card, i) => {
      const x = MARGIN.left + i * (cardWidth + gap);
      doc.roundedRect(x, top, cardWidth, cardHeight, 6).fillColor(COLOR.surface).fill();
      doc.roundedRect(x, top, cardWidth, cardHeight, 6).lineWidth(0.75).strokeColor(COLOR.hairline).stroke();
      doc.font('Helvetica-Bold').fontSize(15).fillColor(COLOR.ink).text(card.value, x + 10, top + 10, { width: cardWidth - 20, lineBreak: false });
      doc.font('Helvetica').fontSize(8).fillColor(COLOR.subtle).text(card.label, x + 10, top + 30, { width: cardWidth - 20 });
      if (card.sub) doc.font('Helvetica-Bold').fontSize(8).fillColor(COLOR.violet).text(card.sub, x + 10, top + 44, { width: cardWidth - 20, lineBreak: false });
    });
    doc.y = top + cardHeight;
  }

  private sectionLabel(doc: PDFKit.PDFDocument, title: string, x = MARGIN.left) {
    doc.font('Helvetica-Bold').fontSize(10.5).fillColor(COLOR.ink).text(title, x, doc.y + 10, { width: CONTENT_WIDTH });
    doc.moveDown(0.3);
  }

  private paragraph(doc: PDFKit.PDFDocument, text: string, options: { color?: string; size?: number; bold?: boolean } = {}) {
    doc.font(options.bold ? 'Helvetica-Bold' : 'Helvetica').fontSize(options.size ?? 10.5).fillColor(options.color ?? COLOR.ink);
    doc.text(text, MARGIN.left, doc.y + 6, { width: CONTENT_WIDTH, lineGap: 3 });
  }

  private horizontalBars(doc: PDFKit.PDFDocument, rows: Array<{ label: string; value: number; caption: string; color: string }>, options: { max?: number } = {}) {
    const max = options.max ?? Math.max(0.0001, ...rows.map((r) => r.value));
    const labelWidth = 150;
    const captionWidth = 70;
    const barAreaWidth = CONTENT_WIDTH - labelWidth - captionWidth;
    const rowHeight = 18;
    for (const r of rows) {
      const y = doc.y;
      doc.font('Helvetica').fontSize(9).fillColor(COLOR.ink).text(r.label, MARGIN.left, y + 3, { width: labelWidth - 8, lineBreak: false });
      const barX = MARGIN.left + labelWidth;
      doc.roundedRect(barX, y + 3, barAreaWidth, 10, 2).fillColor(COLOR.hairline).fill();
      doc.roundedRect(barX, y + 3, Math.max(2, (r.value / max) * barAreaWidth), 10, 2).fillColor(r.color).fill();
      doc.font('Helvetica-Bold').fontSize(9).fillColor(COLOR.ink).text(r.caption, barX + barAreaWidth + 8, y + 3, { width: captionWidth - 8, align: 'right', lineBreak: false });
      doc.y = y + rowHeight;
    }
    doc.moveDown(0.2);
  }

  private lineChart(doc: PDFKit.PDFDocument, series: Array<{ date: string | Date; score: number | null; confidence: number }>) {
    const points = series.filter((p): p is { date: string | Date; score: number; confidence: number } => p.score !== null);
    const height = 90;
    if (points.length < 2) {
      this.paragraph(doc, points.length === 0 ? 'Pas encore de mesures sur cette période.' : 'Une seule mesure disponible.', { color: COLOR.muted, size: 9.5 });
      doc.moveDown(0.6);
      return;
    }
    const top = doc.y;
    for (let g = 0; g <= 4; g += 1) {
      const gy = top + height - (g / 4) * height;
      doc.moveTo(MARGIN.left, gy).lineTo(MARGIN.left + CONTENT_WIDTH, gy).lineWidth(0.5).strokeColor(COLOR.hairline).stroke();
      doc.fontSize(7).fillColor(COLOR.muted).text(String((g / 4) * 100), MARGIN.left - 2, gy - 7, { width: 24, lineBreak: false });
    }
    const n = points.length - 1;
    doc.lineWidth(2).strokeColor(COLOR.violet);
    points.forEach((p, i) => {
      const x = MARGIN.left + (n === 0 ? 0 : (i / n) * CONTENT_WIDTH);
      const y = top + height - (p.score / 100) * height;
      if (i === 0) doc.moveTo(x, y);
      else doc.lineTo(x, y);
    });
    doc.stroke();
    doc.y = top + height + 10;
    doc.fontSize(8).fillColor(COLOR.subtle).text(`${formatDate(points[0].date)} → ${formatDate(points[points.length - 1].date)}`, MARGIN.left, doc.y, { width: CONTENT_WIDTH });
    doc.moveDown(0.4);
  }

  private bulletList(doc: PDFKit.PDFDocument, items: string[], options: { color?: string; emptyLabel?: string; width: number; x?: number }) {
    const x = options.x ?? MARGIN.left;
    if (items.length === 0) {
      doc.font('Helvetica').fontSize(9).fillColor(COLOR.muted).text(options.emptyLabel ?? 'Aucun élément.', x, doc.y, { width: options.width });
      return;
    }
    for (const item of items.slice(0, 6)) {
      const y = doc.y;
      doc.circle(x + 3, y + 5, 2).fill(options.color ?? COLOR.violet);
      doc.font('Helvetica').fontSize(9).fillColor(COLOR.ink).text(item, x + 12, y, { width: options.width - 12, lineGap: 2 });
      doc.moveDown(0.25);
    }
  }
}
