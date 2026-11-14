// Cover page of the simulation reports: a light "paper" page, the Humely logo, a serif title carried by a violet bar, a faint
// bar-chart motif, the identification facts in two ruled columns, and a footer of its own. Everything is vector or the two brand
// PNGs (api/assets/brand); no coloured area, so it prints well in greyscale. Layout follows the content (a long title pushes the rest
// down), nothing is positioned for one specific title.
import type { Canvas } from './canvas';
import { COLOR, CONTENT_WIDTH, MARGIN, PAGE, TYPE, brandAsset } from './theme';
import type { ReportModel } from './report-content';

type CoverOptions = { logo: Buffer | null; organizationName: string };

const BAR_X = MARGIN.left - 14;
const ROW = 58;

export function drawCover(c: Canvas, model: ReportModel, o: CoverOptions) {
  const doc = c.doc;
  const W = PAGE.width;
  const right = MARGIN.left + CONTENT_WIDTH;
  c.addPage();
  doc.save().rect(0, 0, W, PAGE.height).fill(COLOR.paper).restore();

  // --- Humely logo (top left), the organisation's own logo (top right) --------------------------------------------------
  const wordmark = brandAsset('humely-logo-shield.png');
  if (wordmark) {
    try { doc.image(wordmark, MARGIN.left, 50, { width: 104 }); } catch { drawTextLogo(c, MARGIN.left, 56); }
  } else drawTextLogo(c, MARGIN.left, 56);
  if (o.logo) {
    try { doc.image(o.logo, right - 130, 52, { fit: [130, 38], align: 'right' }); } catch { /* unreadable image: the organisation's name is in the facts */ }
  }

  // --- kicker, title, subtitle ------------------------------------------------------------------------------------------
  const subtitle = model.family === 'campaign' ? `Simulation de phishing · ${o.organizationName}` : o.organizationName;
  c.font('serifBold', TYPE.cover);
  const titleH = c.heightOf(model.title, { width: CONTENT_WIDTH, lineGap: 2 });
  c.font('sans', 12.5);
  const subH = c.heightOf(subtitle, { width: CONTENT_WIDTH, lineGap: 2 });
  const kickerY = 196;
  const titleTop = kickerY + 26;
  c.font('sansMedium', 7.6);
  c.textAt(model.eyebrow.toUpperCase(), MARGIN.left, kickerY, { width: CONTENT_WIDTH, characterSpacing: 1.3, lineBreak: false, color: COLOR.navy });
  c.font('serifBold', TYPE.cover);
  c.textAt(model.title, MARGIN.left, titleTop, { width: CONTENT_WIDTH, lineGap: 2, color: COLOR.navy });
  const subTop = titleTop + titleH + 14;
  c.font('sans', 12.5);
  c.textAt(subtitle, MARGIN.left, subTop, { width: CONTENT_WIDTH, lineGap: 2, color: COLOR.navy });
  const blockEnd = subTop + subH;
  doc.save().rect(BAR_X, titleTop + 3, 2.2, blockEnd - titleTop - 1).fill(COLOR.brandMid).restore();

  // --- faint bar-chart motif ----------------------------------------------------------------------------------------------
  const baseline = blockEnd + 68;
  motif(c, baseline);

  // --- identification: four facts, two ruled columns --------------------------------------------------------------------
  const facts = model.cover.facts.slice(0, 4);
  const colW = CONTENT_WIDTH / 2;
  const gridTop = baseline + 36;
  const rows = Math.ceil(facts.length / 2);
  facts.forEach(([label, value], i) => {
    const x = MARGIN.left + (i % 2) * colW;
    const y = gridTop + Math.floor(i / 2) * ROW;
    c.font('sans', 6.8);
    c.textAt(label.toUpperCase(), x, y, { characterSpacing: 1, lineBreak: false, color: COLOR.ink2 });
    c.font('sansSemi', 10.2);
    c.textAt(value, x, y + 14, { width: colW - 16, lineGap: 2.5, color: COLOR.navy });
    // Accent dot at the end of the first label of each column's block (as on the reference design): purely decorative.
    if (i === 0 || i === 3) {
      c.font('sans', 6.8);
      doc.save().circle(x + c.widthOf(label.toUpperCase()) + label.length + 10, y - 2, 3.2).fill(COLOR.brandMid).restore();
    }
  });
  const colRows = [Math.ceil(facts.length / 2), Math.floor(facts.length / 2)];
  colRows.forEach((n, col) => {
    if (n === 0) return;
    doc.save().rect(MARGIN.left + col * colW - 14, gridTop - 3, 2.2, (n - 1) * ROW + 34).fill(COLOR.brandMid).restore();
  });

  // --- what the report covers, and the notices that must not be missed ------------------------------------------------
  let y = gridTop + rows * ROW + 14;
  if (model.cover.summary) {
    c.rule(y, COLOR.paperMotif, 0.8);
    c.font('sansSemi', 11);
    c.textAt(model.cover.summary, MARGIN.left, y + 12, { width: CONTENT_WIDTH, color: COLOR.brand });
    y += 40;
  }
  for (const notice of model.cover.notices) {
    c.font('sans', TYPE.small);
    const h = c.heightOf(notice.text, { width: CONTENT_WIDTH - 28, lineGap: 2.6 }) + 18;
    if (y + h > PAGE.height - 96) break;
    doc.save().rect(MARGIN.left, y, CONTENT_WIDTH, h).fill(notice.tone === 'attention' ? COLOR.attentionWash : COLOR.white).restore();
    doc.save().rect(MARGIN.left, y, 2.5, h).fill(notice.tone === 'attention' ? COLOR.attentionRule : COLOR.ruleStrong).restore();
    c.textAt(notice.text, MARGIN.left + 14, y + 9, { width: CONTENT_WIDTH - 28, lineGap: 2.6, color: notice.tone === 'attention' ? '#78350f' : COLOR.ink2 });
    y += h + 10;
  }
}

/** The cover has no running header; its footer says the same things (confidentiality, document, page) in the brand's own style. Drawn once the page count is known. */
export function drawCoverFooter(c: Canvas, o: { runningTitle: string; pageCount: number }) {
  const doc = c.doc;
  doc.switchToPage(doc.bufferedPageRange().start);
  const right = MARGIN.left + CONTENT_WIDTH;
  const ruleY = PAGE.height - 78;
  c.rule(ruleY, COLOR.navy, 1);
  const y = ruleY + 22;

  const star = brandAsset('humely-star-shield.png');
  if (star) { try { doc.image(star, MARGIN.left, y - 5, { width: 17 }); } catch { /* text only */ } }
  c.font('sansBold', 12);
  c.textAt('HUMELY', MARGIN.left + (star ? 23 : 0), y - 2, { characterSpacing: 0.3, lineBreak: false, color: COLOR.navy });

  c.font('sans', 7.4);
  c.textAt('Confidentiel · usage interne', MARGIN.left + 112, y, { lineBreak: false, color: COLOR.ink2 });

  const pageText = `Page 1 / ${o.pageCount}`;
  c.font('sansMedium', 7.4);
  const pw = c.widthOf(pageText);
  c.textAt(pageText, right - pw, y, { lineBreak: false, color: COLOR.navy });
  const sepX = right - pw - 9;
  doc.save().moveTo(sepX, y - 2).lineTo(sepX, y + 9).lineWidth(0.8).strokeColor(COLOR.navy).stroke().restore();
  doc.save().circle(sepX, y - 9, 3.2).fill(COLOR.brandMid).restore();
  c.font('sans', 7.4);
  c.textAt(o.runningTitle, sepX - 160 - 9, y, { width: 160, align: 'right', oneLine: true, color: COLOR.ink2 });
}

function drawTextLogo(c: Canvas, x: number, y: number) {
  c.font('sansBold', 16);
  c.textAt('HUMELY', x, y, { characterSpacing: 0.6, lineBreak: false, color: COLOR.navy });
}

/** A barely-there row of thin bars on a baseline: a nod to measurement, without making any claim about the data. */
function motif(c: Canvas, baseline: number) {
  const doc = c.doc;
  const count = 26;
  const x0 = 36;
  const step = (PAGE.width - 2 * x0) / (count - 1);
  doc.save();
  for (let i = 0; i < count; i += 1) {
    const t = i / (count - 1);
    // A soft hill, then an uneven shoulder: deterministic, so two renders of one report are identical.
    const h = 10 + 50 * Math.max(0, Math.sin(Math.PI * (0.1 + 0.8 * t))) * (0.62 + 0.38 * Math.abs(Math.sin(i * 1.7)));
    const fade = 0.25 + 0.75 * Math.sin(Math.PI * t);
    doc.moveTo(x0 + i * step, baseline).lineTo(x0 + i * step, baseline - h).lineWidth(0.9).strokeColor(COLOR.paperMotif).strokeOpacity(Math.min(1, fade)).stroke();
  }
  doc.restore();
  doc.save().moveTo(x0 - 6, baseline).lineTo(PAGE.width - x0 + 6, baseline).lineWidth(0.6).strokeColor(COLOR.paperMotif).stroke().restore();
}
