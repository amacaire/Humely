import { BrandingService } from '../organizations/branding.service';
import { Injectable } from '@nestjs/common';
import PDFDocument from 'pdfkit';

/** Same brand palette as report-pdf.service.ts, plus a gold accent reserved for this one document —
 * a certificate is the one piece of Humely output a person keeps and shows someone else, so it earns
 * a touch the internal reports deliberately don't reach for. */
const COLOR = {
  ink: '#0f172a',
  subtle: '#64748b',
  muted: '#94a3b8',
  hairline: '#e2e8f0',
  violet: '#7c3aed',
  gold: '#b8860b',
  goldLight: '#e9c46a',
  white: '#ffffff',
};

const PAGE = { width: 841.89, height: 595.28 }; // A4 landscape, in points
const OUTER = 28; // outer ink frame, inset from the page edge
const INNER = 40; // inner gold rule, inset from the outer frame

/** `organizationId`: the certificate then carries the organisation's name and logo (Paramètres → Général). */
export type CertificateData = { employeeName: string; trainingTitle: string; completedAt: Date; organizationId?: string };

function formatDate(value: Date): string {
  return value.toLocaleDateString('fr-FR', { day: 'numeric', month: 'long', year: 'numeric' });
}

@Injectable()
export class CertificatePdfService {
  constructor(private readonly branding: BrandingService) {}

  /** One page, nothing to paginate or scroll — a certificate is read whole or not at all. */
  async generate(data: CertificateData): Promise<Buffer> {
    const org = data.organizationId ? await this.branding.pdfIdentity(data.organizationId).catch(() => null) : null;
    const doc = new PDFDocument({ size: [PAGE.width, PAGE.height], margins: { top: 0, bottom: 0, left: 0, right: 0 } });
    const chunks: Buffer[] = [];
    doc.on('data', (chunk) => chunks.push(chunk));
    const done = new Promise<Buffer>((resolve) => doc.on('end', () => resolve(Buffer.concat(chunks))));

    doc.rect(0, 0, PAGE.width, PAGE.height).fillColor(COLOR.white).fill();

    // Outer ink frame, inner gold rule — the one decorative flourish on an otherwise plain page.
    doc.lineWidth(3).strokeColor(COLOR.ink).rect(OUTER, OUTER, PAGE.width - OUTER * 2, PAGE.height - OUTER * 2).stroke();
    doc.lineWidth(1).strokeColor(COLOR.gold).rect(INNER, INNER, PAGE.width - INNER * 2, PAGE.height - INNER * 2).stroke();
    // The organisation's logo, top left inside the frame (PNG/JPEG; a WebP logo cannot be drawn by pdfkit and is left out).
    if (org?.logo) {
      try { doc.image(org.logo, INNER + 18, INNER + 14, { fit: [130, 40] }); } catch { /* unreadable image: the name below still says who issued it */ }
    }

    const centerX = PAGE.width / 2;
    let y = 96;

    this.centeredRule(doc, centerX, y, 46);
    y += 20;

    doc.font('Times-Bold').fontSize(34).fillColor(COLOR.ink).text('CERTIFICAT DE RÉUSSITE', 0, y, { width: PAGE.width, align: 'center', characterSpacing: 3 });
    y += 54;

    doc.font('Helvetica').fontSize(10).fillColor(COLOR.subtle).text('CE CERTIFICAT EST DÉCERNÉ À', 0, y, { width: PAGE.width, align: 'center', characterSpacing: 2 });
    y += 34;

    doc.font('Times-BoldItalic').fontSize(30).fillColor(COLOR.violet).text(data.employeeName, 0, y, { width: PAGE.width, align: 'center' });
    y += 44;
    this.centeredRule(doc, centerX, y, 220, COLOR.hairline);
    y += 30;

    doc.font('Helvetica').fontSize(12).fillColor(COLOR.ink).text('Pour avoir terminé avec succès la formation de sensibilisation :', 0, y, { width: PAGE.width, align: 'center' });
    y += 22;
    doc.font('Helvetica-Bold').fontSize(14).fillColor(COLOR.ink).text(data.trainingTitle, 72, y, { width: PAGE.width - 144, align: 'center' });

    // Seal and signature block, anchored to the bottom of the frame regardless of how many lines
    // the title above wrapped to.
    const baseY = PAGE.height - INNER - 120;
    this.seal(doc, centerX, baseY + 14, 32);

    doc.font('Helvetica').fontSize(8).fillColor(COLOR.muted).text('DATE D’OBTENTION', INNER + 24, baseY - 4, { width: 180, characterSpacing: 1 });
    doc.moveTo(INNER + 24, baseY + 22).lineTo(INNER + 190, baseY + 22).lineWidth(0.75).strokeColor(COLOR.hairline).stroke();
    doc.font('Helvetica').fontSize(11).fillColor(COLOR.ink).text(formatDate(data.completedAt), INNER + 24, baseY + 28, { width: 180 });

    const rightX = PAGE.width - INNER - 24 - 180;
    doc.font('Helvetica').fontSize(8).fillColor(COLOR.muted).text('DÉLIVRÉ PAR', rightX, baseY - 4, { width: 180, align: 'right', characterSpacing: 1 });
    doc.moveTo(rightX, baseY + 22).lineTo(rightX + 180, baseY + 22).lineWidth(0.75).strokeColor(COLOR.hairline).stroke();
    if (org?.name) {
      doc.font('Helvetica-Bold').fontSize(12).fillColor(COLOR.violet).text(org.name, rightX - 60, baseY + 27, { width: 240, align: 'right', lineBreak: false, ellipsis: true });
      doc.font('Helvetica').fontSize(8).fillColor(COLOR.muted).text('avec Humely · Sensibilisation à la cybersécurité', rightX - 60, baseY + 42, { width: 240, align: 'right' });
    } else {
      doc.font('Helvetica-Bold').fontSize(13).fillColor(COLOR.violet).text('HUMELY', rightX, baseY + 27, { width: 180, align: 'right', characterSpacing: 2 });
      doc.font('Helvetica').fontSize(8).fillColor(COLOR.muted).text('Sensibilisation à la cybersécurité', rightX, baseY + 42, { width: 180, align: 'right' });
    }

    doc.end();
    return done;
  }

  private centeredRule(doc: PDFKit.PDFDocument, centerX: number, y: number, width: number, color: string = COLOR.gold) {
    doc.moveTo(centerX - width / 2, y).lineTo(centerX + width / 2, y).lineWidth(1.5).strokeColor(color).stroke();
  }

  /** A simple medal: a scalloped gold disc (a ring of small circles around a core) with a five-point
   * ink star cut into its centre — vector shapes only, no embedded image, so it stays crisp at any
   * zoom or print resolution, consistent with every other chart drawn in this codebase. */
  private seal(doc: PDFKit.PDFDocument, cx: number, cy: number, radius: number) {
    const petals = 16;
    for (let i = 0; i < petals; i += 1) {
      const angle = (i / petals) * 2 * Math.PI;
      doc.circle(cx + radius * Math.cos(angle), cy + radius * Math.sin(angle), radius * 0.22).fillColor(COLOR.goldLight).fill();
    }
    doc.circle(cx, cy, radius * 0.86).fillColor(COLOR.gold).fill();
    doc.path(this.starPath(cx, cy, radius * 0.6, radius * 0.26, 5)).fillColor(COLOR.white).fill();
  }

  private starPath(cx: number, cy: number, outerR: number, innerR: number, points: number): string {
    const parts: string[] = [];
    for (let i = 0; i < points * 2; i += 1) {
      const r = i % 2 === 0 ? outerR : innerR;
      const angle = -Math.PI / 2 + (i * Math.PI) / points;
      const x = cx + r * Math.cos(angle);
      const y = cy + r * Math.sin(angle);
      parts.push(`${i === 0 ? 'M' : 'L'} ${x},${y}`);
    }
    parts.push('Z');
    return parts.join(' ');
  }
}
