// Running header and footer shared by every Humely PDF report, so no document looks like a different product.
import type { Canvas } from './canvas';
import { COLOR, CONTENT_WIDTH, MARGIN, PAGE } from './theme';
import { shortDate } from './format';

/** `skipFirst`: the cover carries neither (documents with a cover); a document that opens with its own masthead passes false. */
export function drawChrome(c: Canvas, o: { runningTitle: string; organizationName: string; generatedAt: Date; timeZone?: string; skipFirst: boolean }) {
  const doc = c.doc;
  const range = doc.bufferedPageRange();
  const right = MARGIN.left + CONTENT_WIDTH;
  for (let i = o.skipFirst ? 1 : 0; i < range.count; i += 1) {
    doc.switchToPage(range.start + i);
    c.font('sansBold', 6.6);
    c.textAt('HUMELY', MARGIN.left, 40, { characterSpacing: 1.8, lineBreak: false, color: COLOR.brand });
    c.font('sans', 7);
    c.textAt(o.runningTitle, MARGIN.left + 46, 40, { width: CONTENT_WIDTH * 0.6 - 46, oneLine: true, color: COLOR.muted });
    c.textAt(o.organizationName, MARGIN.left + CONTENT_WIDTH * 0.6 + 12, 40, { width: CONTENT_WIDTH * 0.4 - 12, align: 'right', oneLine: true, color: COLOR.muted });
    c.rule(54, COLOR.rule, 0.5);
    const fy = PAGE.height - 46;
    c.rule(fy - 9, COLOR.rule, 0.5);
    c.font('sans', 6.8);
    c.textAt(`Confidentiel · usage interne · Généré le ${shortDate(o.generatedAt, o.timeZone)}`, MARGIN.left, fy, { width: CONTENT_WIDTH * 0.7, lineBreak: false, color: COLOR.faint });
    c.font('sansMedium', 6.8);
    c.textAt(`Page ${i + 1} / ${range.count}`, right - 80, fy, { width: 80, align: 'right', lineBreak: false, color: COLOR.muted });
  }
}
