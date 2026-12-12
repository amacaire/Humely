// Cover page of the simulation reports: a white page, the Humely logo, a violet kicker, a large bold title, the identification facts in a
// ruled two-by-two grid, a pill with what the report covers, a footer of its own — and, on the right, an abstract construction drawing
// (translucent violet planes, fine measure lines) that bleeds off the page. Everything is vector or the two brand PNGs (api/assets/brand),
// so it prints well in greyscale; the drawing carries no figure and no label (it must never read as data). The layout follows the content:
// a long title shrinks then wraps, long facts wrap, notices that must not be missed push the title block up. Nothing is positioned for one
// specific title.
import type { Canvas } from './canvas';
import { COLOR, PAGE, TYPE, brandAsset } from './theme';
import type { ReportModel } from './report-content';

type CoverOptions = { logo: Buffer | null; organizationName: string };

const LEFT = 42;
const RIGHT = PAGE.width - 42;
/** Text never runs under the drawing: titles, subtitle and notices stay inside this width. */
const TEXT_WIDTH = 404;
/** The double rule and the grid stop where the drawing's thick bar begins. */
const GRID_RIGHT = 474;
const DIVIDER_X = 256;
const COLUMN_2_X = 272;
const FOOTER_RULE_Y = 787;

/** The reference layout was drawn on a 896 × 1195 canvas: its coordinates are mapped onto the A4 page. */
const px = (x: number) => (x * PAGE.width) / 896;
const py = (y: number) => (y * PAGE.height) / 1195;

const GREY_BLUE = '#8c96b4';
const SLATE = '#5b6b80';
const HAIRLINE = '#d9d3ee';
const PILL = '#ece6f8';
const VIOLET_LINE = '#5b21b6';
const VIOLET_BAR = '#8b5cf6';

export function drawCover(c: Canvas, model: ReportModel, o: CoverOptions) {
  const doc = c.doc;
  c.addPage();
  drawArt(c);

  // --- logos: Humely (top left), the organisation's own after a fine divider ----------------------------------------------
  const wordmark = brandAsset('humely-logo-shield.png');
  const logoWidth = 150;
  const logoTop = 46;
  if (wordmark) {
    try { doc.image(wordmark, LEFT, logoTop, { width: logoWidth }); } catch { drawTextLogo(c, LEFT, logoTop + 20); }
  } else drawTextLogo(c, LEFT, logoTop + 20);
  if (o.logo) {
    const x = LEFT + logoWidth + 26;
    const logoHeight = wordmark ? logoWidth * (190 / 480) : 40;
    doc.save().moveTo(x - 13, logoTop + 6).lineTo(x - 13, logoTop + logoHeight - 4).lineWidth(0.7).strokeColor(HAIRLINE).stroke().restore();
    try { doc.image(o.logo, x, logoTop + 2, { fit: [120, logoHeight - 4] }); } catch { /* unreadable image: the organisation's name is in the facts */ }
  }

  // --- measures, before anything is placed -----------------------------------------------------------------------------------
  const kicker = bullets(model.eyebrow.toUpperCase());
  const subtitle = bullets(model.family === 'campaign' ? `Simulation de phishing · ${o.organizationName}` : o.organizationName);

  let titleSize = 44;
  let titleHeight = 0;
  for (let size = 44; size >= 26; size -= 2) {
    c.font('sansBold', size);
    titleSize = size;
    titleHeight = c.heightOf(model.title, { width: TEXT_WIDTH });
    if (titleHeight <= size * 1.3 * 3) break;
  }
  let subtitleSize = 18;
  c.font('sans', subtitleSize);
  let subtitleHeight = c.heightOf(subtitle, { width: TEXT_WIDTH, lineGap: 2 });
  if (subtitleHeight > subtitleSize * 1.35 * 2) {
    subtitleSize = 14.5;
    c.font('sans', subtitleSize);
    subtitleHeight = c.heightOf(subtitle, { width: TEXT_WIDTH, lineGap: 2 });
  }

  const facts = model.cover.facts.slice(0, 4);
  const columnWidth = [DIVIDER_X - LEFT - 14, GRID_RIGHT - COLUMN_2_X];
  const rowCount = Math.ceil(facts.length / 2);
  const LABEL_SIZE = 10.5;
  const VALUE_SIZE = 14;
  c.font('sans', VALUE_SIZE);
  const rowHeights = Array.from({ length: rowCount }, (_, r) => {
    const valueHeights = [0, 1].map((col) => (facts[r * 2 + col] ? c.heightOf(facts[r * 2 + col][1], { width: columnWidth[col], lineGap: 2 }) : 0));
    return LABEL_SIZE + 8 + Math.max(...valueHeights);
  });
  const ROW_GAP = 30;
  const gridHeight = rowHeights.reduce((a, b) => a + b, 0) + Math.max(0, rowCount - 1) * ROW_GAP;
  const summary = model.cover.summary ? bullets(model.cover.summary) : null;
  const PILL_HEIGHT = 22;
  const bottomHeight = 5 + 24 + gridHeight + (summary ? 18 + PILL_HEIGHT : 0);
  const ruleY = Math.min(py(808), FOOTER_RULE_Y - 20 - bottomHeight);

  // Notices (archived report, small group…) are never dropped for lack of room: the title block moves up instead, as far as the logo.
  c.font('sans', TYPE.small);
  const noticeBoxes = model.cover.notices.map((n) => ({ ...n, height: c.heightOf(n.text, { width: TEXT_WIDTH - 28, lineGap: 2.6 }) + 18 }));
  const blockHeight = (notices: number) => 13 + 14 + titleHeight + 10 + subtitleHeight + noticeBoxes.slice(0, notices).reduce((s, n) => s + n.height + 10, notices ? 16 : 0);
  let shown = noticeBoxes.length;
  while (shown > 0 && ruleY - 28 - blockHeight(shown) < 150) shown -= 1;
  const kickerY = Math.min(py(448), ruleY - 28 - blockHeight(shown));

  // --- kicker, title, subtitle -------------------------------------------------------------------------------------------------
  c.font('sansMedium', 11);
  c.textAt(kicker, LEFT, kickerY, { width: TEXT_WIDTH, characterSpacing: 0.5, oneLine: true, color: COLOR.brand });
  const titleY = kickerY + 13 + 14;
  c.font('sansBold', titleSize);
  c.textAt(model.title, LEFT, titleY, { width: TEXT_WIDTH, color: COLOR.navy });
  const subtitleY = titleY + titleHeight + 10;
  c.font('sans', subtitleSize);
  c.textAt(subtitle, LEFT, subtitleY, { width: TEXT_WIDTH, lineGap: 2, color: SLATE });

  let y = subtitleY + subtitleHeight + 16;
  for (const notice of noticeBoxes.slice(0, shown)) {
    const attention = notice.tone === 'attention';
    doc.save().rect(LEFT, y, TEXT_WIDTH, notice.height).fill(attention ? COLOR.attentionWash : '#f6f4fc').restore();
    doc.save().rect(LEFT, y, 2.5, notice.height).fill(attention ? COLOR.attentionRule : VIOLET_BAR).restore();
    c.font('sans', TYPE.small);
    c.textAt(notice.text, LEFT + 14, y + 9, { width: TEXT_WIDTH - 28, lineGap: 2.6, color: attention ? '#78350f' : COLOR.ink2 });
    y += notice.height + 10;
  }

  // --- double rule, identification grid ------------------------------------------------------------------------------------------
  doc.save().rect(LEFT, ruleY, GRID_RIGHT - LEFT, 2.6).fill(GREY_BLUE).restore();
  doc.save().rect(LEFT, ruleY + 2.9, GRID_RIGHT - LEFT, 1.7).fill(VIOLET_BAR).restore();
  const gridTop = ruleY + 5 + 24;
  let rowTop = gridTop;
  rowHeights.forEach((height, r) => {
    facts.slice(r * 2, r * 2 + 2).forEach(([label, value], col) => {
      const x = col === 0 ? LEFT : COLUMN_2_X;
      c.font('sans', LABEL_SIZE);
      c.textAt(label.toUpperCase(), x, rowTop, { lineBreak: false, color: SLATE });
      c.font('sans', VALUE_SIZE);
      c.textAt(value, x, rowTop + LABEL_SIZE + 8, { width: columnWidth[col], lineGap: 2, color: COLOR.navy });
    });
    if (r < rowCount - 1) doc.save().moveTo(LEFT, rowTop + height + ROW_GAP / 2).lineTo(GRID_RIGHT, rowTop + height + ROW_GAP / 2).lineWidth(0.8).strokeColor(HAIRLINE).stroke().restore();
    rowTop += height + ROW_GAP;
  });
  doc.save().moveTo(DIVIDER_X, gridTop - 6).lineTo(DIVIDER_X, gridTop + gridHeight + 4).lineWidth(0.8).strokeColor(HAIRLINE).stroke().restore();

  // --- what the report covers --------------------------------------------------------------------------------------------------------
  if (summary) {
    const pillTop = gridTop + gridHeight + 18;
    c.font('sans', 10.5);
    const pillWidth = c.widthOf(summary) + 28;
    doc.save().roundedRect(LEFT, pillTop, pillWidth, PILL_HEIGHT, PILL_HEIGHT / 2).fill(PILL).restore();
    c.textAt(summary, LEFT + 14, pillTop + 5.6, { lineBreak: false, color: COLOR.navy });
  }

  // --- footer -----------------------------------------------------------------------------------------------------------------------------
  c.rule(FOOTER_RULE_Y, GREY_BLUE, 0.8, LEFT, RIGHT);
  c.font('sans', 10);
  c.textAt('Confidentiel - usage interne', LEFT, FOOTER_RULE_Y + 10, { lineBreak: false, color: COLOR.navy });
  const signature = 'Rapport établi par Humely';
  c.textAt(signature, RIGHT - c.widthOf(signature), FOOTER_RULE_Y + 10, { lineBreak: false, color: COLOR.navy });
}

/** The model separates with a middle dot; the cover's own style uses bullets. */
const bullets = (text: string) => text.replace(/ · /g, ' • ');

function drawTextLogo(c: Canvas, x: number, y: number) {
  c.font('sansBold', 26);
  c.textAt('HUMELY', x, y, { characterSpacing: 0.6, lineBreak: false, color: COLOR.navy });
}

/**
 * An abstract construction drawing on the right edge: translucent violet planes, fine vertical and horizontal lines, one thick bar, a dashed
 * dimension line. Deterministic (two renders of one report are identical), purely decorative, and without any figure or label: it states nothing.
 */
function drawArt(c: Canvas) {
  const doc = c.doc;
  const polygon = (points: Array<[number, number]>, color: string, opacity: number) => {
    doc.save().fillOpacity(opacity).fillColor(color).moveTo(px(points[0][0]), py(points[0][1]));
    for (const [x, y] of points.slice(1)) doc.lineTo(px(x), py(y));
    doc.closePath().fill().restore();
  };
  const line = (x1: number, y1: number, x2: number, y2: number, o: { opacity?: number; width?: number; color?: string; dash?: [number, number] } = {}) => {
    doc.save().strokeOpacity(o.opacity ?? 0.7).strokeColor(o.color ?? VIOLET_LINE).lineWidth(o.width ?? 0.7);
    if (o.dash) doc.dash(o.dash[0], { space: o.dash[1] });
    doc.moveTo(px(x1), py(y1)).lineTo(px(x2), py(y2)).stroke().restore();
  };

  // Planes: top-right wedge, lower-right wedges, and the "window" with its two nested triangles.
  polygon([[745, 0], [896, 0], [896, 330]], '#ddd6fe', 0.6);
  polygon([[740, 690], [896, 545], [896, 1075], [740, 1075]], '#ddd6fe', 0.3);
  polygon([[740, 935], [896, 800], [896, 1075], [740, 1075]], '#c4b5fd', 0.22);
  polygon([[670, 220], [830, 220], [830, 372], [670, 372]], '#c4b5fd', 0.3);
  polygon([[670, 222], [812, 222], [752, 298]], '#a78bfa', 0.28);
  polygon([[752, 222], [812, 298], [752, 372]], '#a78bfa', 0.34);
  polygon([[830, 220], [896, 220], [896, 372], [830, 372]], '#ddd6fe', 0.5);

  // Thick bar, then the fine lines over the planes.
  doc.save().fillOpacity(0.85).fillColor(VIOLET_BAR).rect(px(826), py(222), px(836) - px(826), py(815) - py(222)).fill().restore();
  line(696, 0, 696, 455);
  line(740, 215, 740, 455);
  line(752, 222, 752, 1075, { width: 0.9 });
  line(808, 225, 808, 540, { opacity: 0.35 });
  line(824, 815, 824, 1075, { opacity: 0.5 });
  line(669, 62, 843, 62);
  line(669, 220, 896, 220);
  line(669, 372, 896, 372);
  line(713, 815, 896, 815, { opacity: 0.8 });

  // Dimension line (dashed, end caps) and the dashed cross, with no figure on them.
  line(669, 214, 669, 380, { opacity: 0.55, width: 0.6, dash: [2, 2.5] });
  line(660, 221, 678, 221, { opacity: 0.6, width: 0.6 });
  line(660, 373, 678, 373, { opacity: 0.6, width: 0.6 });
  line(698, 600, 896, 600, { opacity: 0.45, width: 0.6, dash: [3, 3] });
  line(740, 517, 740, 667, { opacity: 0.45, width: 0.6, dash: [3, 3] });
}
