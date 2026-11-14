// Composition of the report PDFs from the editorial model (report-content.ts). Framework-free: the Nest service only fetches the
// logo and calls renderReport, so fixtures can be rendered and inspected without the application.
//
// The model says WHAT; this file says WHERE. Sections flow one after the other on the page — a short section never opens a page of
// its own, a page is never opened for a heading alone, and a section the data does not support does not exist (it is not in the
// model). Only the synthesis opens on a fresh page. The table of contents is drawn only when the document is long enough to need
// one (from TOC_FROM_PAGES pages), which takes a second pass: the first pass tells how many pages the content needs.
import { Canvas } from './canvas';
import { COLOR, CONTENT_WIDTH, MARGIN, PAGE, REACTION_COLOR, SERIES_COLOR, TYPE } from './theme';
import type { Block, ReportModel } from './report-content';
import { drawChrome } from './chrome';
import { drawCover, drawCoverFooter } from './cover';
import { DONUT_HEIGHT, FIGURES_HEIGHT, campaignCards, donut, keyFigureColumns, groupedColumns, highlights, shareBars } from './charts';
import { int } from './format';

export const TOC_FROM_PAGES = 12;

type RenderOptions = { logo: Buffer | null; generatedAt: Date; timeZone?: string; organizationName: string; snapshotName?: string | null };

export async function renderReport(model: ReportModel, o: RenderOptions): Promise<Buffer> {
  const first = await renderOnce(model, o, false);
  if (first.pages < TOC_FROM_PAGES) return first.buffer;
  return (await renderOnce(model, o, true)).buffer;
}

async function renderOnce(model: ReportModel, o: RenderOptions, withToc: boolean): Promise<{ buffer: Buffer; pages: number }> {
  const c = new Canvas({ title: `${model.title} · ${o.organizationName}`, subject: model.eyebrow, generatedAt: o.generatedAt, keywords: model.keywords });
  drawCover(c, model, o);
  let tocPage = 0;
  if (withToc) { c.addPage(); tocPage = c.pageNumber(); }

  let n = 0;
  for (const section of model.sections) {
    const number = section.id === 'annexe' ? 'A' : String(++n).padStart(2, '0');
    // Every major title opens a page of its own (a section that does not exist is not in the model, so no page is ever opened for nothing).
    c.addPage();
    // A heading, its introduction and the first substantial block stay together.
    c.h1(number, section.title, section.intro, { flow: false, minSpace: 0 });
    section.blocks.forEach((block, index) => draw(c, block, block.kind === 'heading' ? leadHeight(c, section.blocks, index + 1) : 0));
  }

  const pages = c.pageNumber();
  if (withToc) contents(c, tocPage);
  drawChrome(c, { runningTitle: model.runningTitle, organizationName: o.organizationName, generatedAt: o.generatedAt, timeZone: o.timeZone, skipFirst: true });
  drawCoverFooter(c, { runningTitle: model.runningTitle, pageCount: c.doc.bufferedPageRange().count });
  return { buffer: await c.end(), pages };
}

const heights = new WeakMap<Block, number>();

/** Rough height a block will take on the page (enough to decide what must stay together, not to lay it out). Measured once per block. */
function heightOfBlock(c: Canvas, b: Block): number {
  const known = heights.get(b);
  if (known !== undefined) return known;
  const h = measure(c, b);
  heights.set(b, h);
  return h;
}

function measure(c: Canvas, b: Block): number {
  switch (b.kind) {
    case 'verdict': return 70;
    case 'note': return 54;
    case 'reactionBar': return DONUT_HEIGHT;
    case 'keyFigures': return FIGURES_HEIGHT;
    case 'pageBreak': return 0;
    case 'heading': return 34;
    case 'statements': { const h = c.statementsHeight(b.items, { numbered: b.numbered, compact: b.compact }); return h <= 300 ? h : 50; }
    case 'paragraph': { c.font('sans', b.small ? 8.4 : TYPE.body); return c.heightOf(b.text, { width: CONTENT_WIDTH, lineGap: 3.6 }) + 10; }
    case 'table': { const h = c.tableHeight(b.columns, b.rows, { size: b.size, caption: b.caption }); return h <= 300 ? h : 110; }
    case 'groupedColumns': return 170;
    case 'highlights': return 100;
    case 'campaignCards': return 150;
    case 'shareBars': return b.rows.length * 19 + 8;
    case 'facts': return Math.min(c.factsHeight(b.rows, { labelWidth: b.labelWidth, monoLabels: b.mono, compact: b.compact }), 190);
    case 'bullets': return 44;
    case 'actionPlan': return 210;
  }
}

/** The blocks that must travel together: from `from` up to and including the first substantial block (a chart, a table, a list). */
function leadHeight(c: Canvas, blocks: Block[], from: number): number {
  let total = 0;
  for (let i = from; i < blocks.length; i += 1) {
    const b = blocks[i];
    total += heightOfBlock(c, b);
    if (b.kind !== 'heading' && b.kind !== 'paragraph') break;
  }
  return total;
}

function draw(c: Canvas, block: Block, keepNext = 0) {
  switch (block.kind) {
    case 'verdict': c.verdict(block.text, block.tone); break;
    case 'note': c.note(block.text, block.tone, { slim: block.slim }); break;
    case 'reactionBar':
      c.y += 6;
      donut(c, { title: block.title, total: block.total, centre: { value: int(block.total), label: block.total > 1 ? 'envois' : 'envoi' }, segments: block.segments.map((s) => ({ label: s.label, hint: s.hint, count: s.count, color: REACTION_COLOR[s.key], hatched: s.hatched })) });
      break;
    case 'keyFigures':
      c.y += 26;
      keyFigureColumns(c, block.figures.map((f) => ({ label: f.label, value: f.value, detail: f.detail, note: f.note, ratio: f.ratio ?? null, color: f.accent === 'score' || !f.accent ? '#6d28d9' : { click: '#e4572e', submission: '#cf2e2e', report: '#0b9d2c' }[f.accent] })));
      break;
    case 'pageBreak': c.addPage(); break;
    case 'heading': c.h2(block.text, Math.max(block.keep, Math.min(keepNext, 260))); break;
    case 'statements': c.statements(block.items, { numbered: block.numbered, compact: block.compact }); break;
    case 'paragraph': c.paragraph(block.text, block.small ? { size: 8.4, color: COLOR.muted, gap: 8 } : { color: COLOR.ink2 }); break;
    case 'table': c.table(block.columns, block.rows, { caption: block.caption, size: block.size }); break;
    case 'groupedColumns': groupedColumns(c, block.groups, block.series.map((s) => ({ label: s.label, color: SERIES_COLOR[s.key] })), { reference: block.reference ? { value: block.reference.value, label: block.reference.label, color: SERIES_COLOR[block.reference.key] } : undefined }); break;
    case 'highlights': highlights(c, block.items); break;
    case 'campaignCards': campaignCards(c, block.cards, { max: block.max, legend: block.legend }); break;
    case 'shareBars': shareBars(c, block.rows.map((row) => ({ ...row, color: SERIES_COLOR[row.key] }))); break;
    case 'facts': c.facts(block.rows, { labelWidth: block.labelWidth, monoLabels: block.mono, compact: block.compact }); break;
    case 'bullets': c.bullets(block.items, { size: TYPE.body - 0.6 }); break;
    case 'actionPlan': c.actionPlan(block.items); break;
  }
}

// --- table of contents (long documents only) --------------------------------------------------------------------------

function contents(c: Canvas, page: number) {
  const doc = c.doc;
  const range = doc.bufferedPageRange();
  doc.switchToPage(range.start + page - 1);
  const right = MARGIN.left + CONTENT_WIDTH;
  c.font('serifBold', TYPE.h1);
  c.textAt('Sommaire', MARGIN.left, MARGIN.top + 18, { lineBreak: false, color: COLOR.ink });
  doc.save().rect(MARGIN.left, MARGIN.top + 60, 28, 2.5).fill(COLOR.brand).restore();

  const leader = (x1: number, x2: number, y: number, color: string) => {
    for (let x = x1; x < x2; x += 4) doc.save().circle(x, y, 0.55).fill(color).restore();
  };
  let y = MARGIN.top + 96;
  c.headings.forEach((h, i) => {
    if (h.level === 1) {
      if (i > 0) y += 14;
      c.font('serif', 12);
      c.textAt(h.number ?? '', MARGIN.left, y + 1, { lineBreak: false, color: COLOR.brandMid });
      c.font('serifBold', 13.5);
      const title = c.fit(h.title, CONTENT_WIDTH - 110);
      c.textAt(title, MARGIN.left + 38, y, { lineBreak: false, color: COLOR.ink });
      const end = MARGIN.left + 38 + c.widthOf(title) + 8;
      c.font('sansSemi', 10.5);
      const pageText = String(h.page);
      const pw = c.widthOf(pageText);
      leader(end, right - pw - 8, y + 11, COLOR.ruleStrong);
      c.textAt(pageText, right - 40, y + 1.5, { width: 40, align: 'right', lineBreak: false, color: COLOR.brand });
      doc.goTo(MARGIN.left, y - 2, CONTENT_WIDTH, 20, h.dest);
      y += 24;
    } else if (y < PAGE.height - 110) {
      c.font('sans', 9.2);
      const title = c.fit(h.title, CONTENT_WIDTH - 120);
      c.textAt(title, MARGIN.left + 38, y, { lineBreak: false, color: COLOR.ink2 });
      const end = MARGIN.left + 38 + c.widthOf(title) + 8;
      const pageText = String(h.page);
      const pw = c.widthOf(pageText);
      leader(end, right - pw - 8, y + 8.5, COLOR.rule);
      c.textAt(pageText, right - 40, y + 0.5, { width: 40, align: 'right', lineBreak: false, color: COLOR.muted });
      doc.goTo(MARGIN.left + 38, y - 2, CONTENT_WIDTH - 38, 16, h.dest);
      y += 17;
    }
  });
}
