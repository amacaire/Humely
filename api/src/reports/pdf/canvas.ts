// Layout primitives of the PDF reports over pdfkit: one cursor, explicit page breaks (a heading never ends a page alone, a
// table repeats its header, a chart stays with its caption), glyph-safe text, and the few vector charts the reports use.
import PDFDocument from 'pdfkit';
import { BOTTOM_LIMIT, COLOR, CONTENT_WIDTH, FALLBACK, fontDirectory, fontFiles, MARGIN, PAGE, SPACE, TYPE, type FontRole } from './theme';
import { int, NBSP } from './format';

type Doc = PDFKit.PDFDocument;
export type Align = 'left' | 'right' | 'center';
export type Column = { label: string; width: number; align?: Align; mono?: boolean };
export type Cell = string | { text: string; sub?: string; color?: string; bold?: boolean };
/** A heading as laid out: its real page (1-based, the number printed in the footer) feeds the table of contents. */
export type Heading = { level: 1 | 2; number?: string; title: string; page: number; dest: string };

/** WinAnsi characters above U+00FF that the built-in fonts can still draw (the fallback path). */
const WIN_ANSI_EXTRA = new Set('’‘“”–—…•€™ŒœŠšŸŽžƒ†‡‰‹›ˆ˜'.split(''));

export class Canvas {
  readonly doc: Doc;
  private readonly embedded: boolean;
  private role: FontRole = 'sans';
  private readonly chunks: Buffer[] = [];
  private readonly done: Promise<Buffer>;
  readonly headings: Heading[] = [];
  private outlineParent: PDFKit.PDFOutline | null = null;
  /** Nothing drawn yet on the current page (a level-1 heading then needs no page break of its own). */
  private fresh = false;

  constructor(info: { title: string; subject: string; generatedAt: Date }) {
    this.doc = new PDFDocument({
      size: 'A4',
      // The bottom margin given to pdfkit is smaller than the layout's: the footer is drawn below the content area, and pdfkit
      // silently starts a new page for any text placed past its own bottom margin.
      margins: { top: MARGIN.top, bottom: 24, left: MARGIN.left, right: MARGIN.right },
      bufferPages: true,
      autoFirstPage: false,
      lang: 'fr-FR',
      displayTitle: true,
      info: { Title: info.title, Subject: info.subject, Author: 'Humely', Creator: 'Humely', Producer: 'Humely', CreationDate: info.generatedAt, ModDate: info.generatedAt },
    });
    // Collected from the start: pdfkit may write objects (fonts, images) before the end.
    this.doc.on('data', (chunk: Buffer) => this.chunks.push(chunk));
    this.done = new Promise<Buffer>((resolve, reject) => {
      this.doc.on('end', () => resolve(Buffer.concat(this.chunks)));
      this.doc.on('error', reject);
    });
    const dir = fontDirectory();
    this.embedded = dir !== null;
    if (dir) for (const [role, file] of Object.entries(fontFiles(dir))) this.doc.registerFont(role, file);
  }

  get y() { return this.doc.y; }
  set y(value: number) { this.doc.y = value; }

  addPage() {
    this.doc.addPage({ size: 'A4', margins: { top: MARGIN.top, bottom: 24, left: MARGIN.left, right: MARGIN.right } });
    this.doc.y = MARGIN.top;
    this.fresh = true;
  }

  /** The current page's number, as the footer prints it. */
  pageNumber() {
    return this.doc.bufferedPageRange().count;
  }

  private mark(level: 1 | 2, title: string, number?: string) {
    const dest = `h${this.headings.length + 1}`;
    this.doc.addNamedDestination(dest, 'XYZ', null, PAGE.height - this.y + 12, null);
    this.headings.push({ level, number, title, page: this.pageNumber(), dest });
    // PDF bookmarks mirror the table of contents.
    if (level === 1) this.outlineParent = this.doc.outline.addItem(number ? `${number}  ${title}` : title);
    else (this.outlineParent ?? this.doc.outline).addItem(title);
  }

  /** Starts a new page unless `height` still fits above the footer. */
  ensure(height: number) {
    if (this.doc.y + height > BOTTOM_LIMIT) this.addPage();
  }

  font(role: FontRole, size: number) {
    this.role = role;
    this.doc.font(this.embedded ? role : FALLBACK[role]).fontSize(size);
    return this;
  }

  /** Characters the current font cannot draw become "?" instead of an empty box (names come from imports). */
  safe(text: string): string {
    const font = (this.doc as unknown as { _font?: { font?: { hasGlyphForCodePoint?: (cp: number) => boolean } } })._font?.font;
    let out = '';
    for (const ch of text) {
      const cp = ch.codePointAt(0)!;
      if (cp < 0x20 && ch !== '\n') continue;
      const ok = font?.hasGlyphForCodePoint ? font.hasGlyphForCodePoint(cp) || ch === '\n' : cp <= 0xff || WIN_ANSI_EXTRA.has(ch);
      out += ok ? ch : ch === '\u202f' ? NBSP : '?';
    }
    return out;
  }

  private opts(o: PDFKit.Mixins.TextOptions = {}): PDFKit.Mixins.TextOptions {
    // Tabular figures (aligned columns) with the embedded sans; the built-in fonts have no OpenType features.
    return this.embedded && this.role.startsWith('sans') ? { features: ['tnum'], ...o } : o;
  }

  /** `text` cut with an ellipsis so it fits `width` on one line in the current font (pdfkit's own ellipsis needs a height). */
  fit(text: string, width: number): string {
    const str = this.safe(text);
    if (this.doc.widthOfString(str, this.opts()) <= width) return str;
    let low = 0;
    let high = str.length;
    while (low < high) {
      const mid = Math.ceil((low + high) / 2);
      if (this.doc.widthOfString(`${str.slice(0, mid).trimEnd()}…`, this.opts()) <= width) low = mid;
      else high = mid - 1;
    }
    return `${str.slice(0, low).trimEnd()}…`;
  }

  /** Draws text at (x, y) and returns its height; the cursor is left untouched. `oneLine`: cut to `width` with an ellipsis. */
  textAt(text: string, x: number, y: number, o: PDFKit.Mixins.TextOptions & { color?: string; oneLine?: boolean } = {}) {
    const { color, oneLine, ...rest } = o;
    if (oneLine && rest.width) { rest.lineBreak = false; text = this.fit(text, rest.width); }
    const str = this.safe(text);
    const options = this.opts(rest);
    const h = this.doc.heightOfString(str, options);
    const cursor = this.doc.y;
    this.doc.fillColor(color ?? COLOR.ink).text(str, x, y, options);
    this.doc.y = cursor;
    this.fresh = false;
    return h;
  }

  heightOf(text: string, o: PDFKit.Mixins.TextOptions = {}) {
    return this.doc.heightOfString(this.safe(text), this.opts(o));
  }

  widthOf(text: string) {
    return this.doc.widthOfString(this.safe(text), this.opts());
  }

  /** A paragraph in the content column, flowing to a new page if needed. */
  paragraph(text: string, o: { role?: FontRole; size?: number; color?: string; gap?: number; lineGap?: number; x?: number; width?: number } = {}) {
    const x = o.x ?? MARGIN.left;
    const width = o.width ?? CONTENT_WIDTH;
    this.font(o.role ?? 'sans', o.size ?? TYPE.body);
    const h = this.heightOf(text, { width, lineGap: o.lineGap ?? SPACE.lineGap });
    this.ensure(h);
    const y = this.y;
    this.textAt(text, x, y, { width, lineGap: o.lineGap ?? SPACE.lineGap, color: o.color ?? COLOR.ink2 });
    this.y = y + h + (o.gap ?? SPACE.paragraph);
    this.fresh = false;
  }

  rule(y = this.y, color: string = COLOR.rule, width = 0.6, x1 = MARGIN.left, x2 = MARGIN.left + CONTENT_WIDTH) {
    this.doc.save().moveTo(x1, y).lineTo(x2, y).lineWidth(width).strokeColor(color).stroke().restore();
  }

  /** Small capitals label ("ÉLÉMENTS DE PREUVE"). */
  label(text: string, x: number, y: number, o: { color?: string; width?: number; size?: number; align?: Align } = {}) {
    this.font('sansSemi', o.size ?? TYPE.label);
    return this.textAt(text.toUpperCase(), x, y, { width: o.width, characterSpacing: 0.9, color: o.color ?? COLOR.faint, lineBreak: o.width !== undefined, align: o.align });
  }

  /**
   * Level-1 heading: every major section opens a new page (no rule between sections — the page break is the separator).
   * Number in the brand colour, serif title, a short intro, then a small brand accent.
   */
  h1(number: string, title: string, intro?: string) {
    if (!this.fresh) this.addPage();
    this.mark(1, title, number);
    const top = this.y;
    this.font('serif', 12);
    this.textAt(number, MARGIN.left, top, { lineBreak: false, color: COLOR.brandMid });
    this.font('serifBold', TYPE.h1);
    const th = this.textAt(title, MARGIN.left, top + 17, { width: CONTENT_WIDTH, lineGap: 1, color: COLOR.ink });
    let y = top + 17 + th + 4;
    if (intro) {
      this.font('sans', TYPE.body);
      y += this.textAt(intro, MARGIN.left, y, { width: CONTENT_WIDTH * 0.82, lineGap: SPACE.lineGap, color: COLOR.muted }) + 2;
    }
    this.doc.save().rect(MARGIN.left, y + 6, 28, 2.5).fill(COLOR.brand).restore();
    this.y = y + 28;
    this.fresh = false;
  }

  /** Level-2 heading, never left alone at the bottom of a page: `keep` points of what follows stay with it. */
  h2(text: string, keep = 70) {
    this.font('serif', TYPE.h2);
    const h = this.heightOf(text, { width: CONTENT_WIDTH });
    let before = this.y > MARGIN.top + 40 ? SPACE.beforeH2 : 0;
    // Tight fit: dropping the space above the heading is better than opening an almost empty page.
    if (this.y + before + h + SPACE.afterH2 + keep > BOTTOM_LIMIT && this.y + h + SPACE.afterH2 + keep <= BOTTOM_LIMIT) before = 6;
    if (this.y + before + h + SPACE.afterH2 + keep > BOTTOM_LIMIT) this.addPage();
    else this.y += before;
    this.mark(2, text);
    this.textAt(text, MARGIN.left, this.y, { width: CONTENT_WIDTH, color: COLOR.ink });
    this.y += h + SPACE.afterH2;
    this.fresh = false;
  }

  /** Height `facts` will take — so a section can keep a short list on the same page as its title. */
  factsHeight(rows: Array<[string, string]>, o: { labelWidth?: number; monoLabels?: string[] } = {}) {
    const lw = o.labelWidth ?? 132;
    const vw = CONTENT_WIDTH - lw - 12;
    return rows.reduce((sum, [label, value]) => {
      const mono = o.monoLabels?.includes(label);
      this.font(mono ? 'mono' : 'sans', mono ? 8 : TYPE.body);
      const vh = this.heightOf(value, { width: vw, lineGap: 3 });
      this.font('sansMedium', TYPE.small);
      return sum + Math.max(vh, this.heightOf(label, { width: lw })) + 16;
    }, 6);
  }

  /** Two-column label / value list (scope, evidence). A list shorter than a third of a page is never split. */
  facts(rows: Array<[string, string]>, o: { labelWidth?: number; monoLabels?: string[] } = {}) {
    const lw = o.labelWidth ?? 132;
    const vw = CONTENT_WIDTH - lw - 12;
    const total = this.factsHeight(rows, o);
    if (total < 260) this.ensure(total);
    for (const [label, value] of rows) {
      const mono = o.monoLabels?.includes(label);
      this.font(mono ? 'mono' : 'sans', mono ? 8 : TYPE.body);
      const vh = this.heightOf(value, { width: vw, lineGap: 3 });
      this.font('sansMedium', TYPE.small);
      const lh = this.heightOf(label, { width: lw });
      const h = Math.max(vh, lh) + 16;
      this.ensure(h);
      const y = this.y;
      this.textAt(label, MARGIN.left, y + 8, { width: lw, color: COLOR.muted });
      this.font(mono ? 'mono' : 'sans', mono ? 8 : TYPE.body);
      this.textAt(value, MARGIN.left + lw + 12, y + (mono ? 8.6 : 7.4), { width: vw, lineGap: 3, color: COLOR.ink });
      this.y = y + h;
      this.rule(this.y, COLOR.rule, 0.5);
    }
    this.y += 6;
    this.fresh = false;
  }

  /** Numbered statements with their nature written out ("OBSERVÉ", "INTERPRÉTATION"…) and an optional basis line. */
  statements(items: Array<{ text: string; tag: string; tone: 'neutral' | 'attention' | 'positive'; basis?: string }>, o: { numbered?: boolean; compact?: boolean } = {}) {
    const tagW = 86;
    const size = o.compact ? TYPE.body - 0.4 : TYPE.body;
    const lineGap = o.compact ? 2.8 : 3.2;
    const gap = o.compact ? 11 : 16;
    const x = MARGIN.left + (o.numbered ? 18 : 0);
    const w = CONTENT_WIDTH - (o.numbered ? 18 : 0) - tagW - 10;
    items.forEach((item, index) => {
      this.font('sans', size);
      const th = this.heightOf(item.text, { width: w, lineGap });
      this.font('sans', TYPE.caption);
      const bh = item.basis ? this.heightOf(item.basis, { width: w }) + 3 : 0;
      const h = th + bh + gap;
      this.ensure(h);
      const y = this.y;
      const mark = item.tone === 'attention' ? COLOR.attentionRule : item.tone === 'positive' ? COLOR.positive : COLOR.ruleStrong;
      this.doc.save().rect(MARGIN.left - 8, y + 4, 2, th - 2).fill(mark).restore();
      if (o.numbered) {
        this.font('serif', 10);
        this.textAt(String(index + 1), MARGIN.left, y + 2.5, { lineBreak: false, color: COLOR.brand });
      }
      this.font('sans', size);
      this.textAt(item.text, x, y + 2, { width: w, lineGap, color: COLOR.ink });
      if (item.basis) {
        this.font('sans', TYPE.caption);
        this.textAt(item.basis, x, y + 2 + th + 3, { width: w, color: COLOR.muted });
      }
      this.label(item.tag, x + w + 10, y + 4, { width: tagW, align: 'right', color: item.tone === 'attention' ? COLOR.attention : item.tone === 'positive' ? COLOR.positive : COLOR.faint });
      this.y = y + h;
    });
    this.fresh = false;
  }

  /** A note with a coloured rule on its left (caveats, empty states). */
  note(text: string, tone: 'attention' | 'neutral' = 'neutral', o: { slim?: boolean } = {}) {
    this.font('sans', TYPE.small);
    const pad = o.slim ? 7 : 10;
    const h = this.heightOf(text, { width: CONTENT_WIDTH - 28, lineGap: o.slim ? 2.4 : 3 }) + pad * 2;
    this.ensure(h);
    const y = this.y;
    this.doc.save().rect(MARGIN.left, y, CONTENT_WIDTH, h).fill(tone === 'attention' ? COLOR.attentionWash : COLOR.wash).restore();
    this.doc.save().rect(MARGIN.left, y, 2.5, h).fill(tone === 'attention' ? COLOR.attentionRule : COLOR.ruleStrong).restore();
    this.font('sans', TYPE.small);
    this.textAt(text, MARGIN.left + 16, y + pad, { width: CONTENT_WIDTH - 28, lineGap: o.slim ? 2.4 : 3, color: tone === 'attention' ? '#78350f' : COLOR.ink2 });
    this.y = y + h + (o.slim ? 10 : 12);
    this.fresh = false;
  }

  /** Bulleted list in the content column. */
  bullets(items: string[], o: { size?: number; color?: string } = {}) {
    for (const item of items) {
      this.font('sans', o.size ?? TYPE.small);
      const h = this.heightOf(item, { width: CONTENT_WIDTH - 14, lineGap: 3.2 }) + 8;
      this.ensure(h);
      const y = this.y;
      this.doc.save().circle(MARGIN.left + 2.5, y + 5, 1.4).fill(COLOR.brandPale).restore();
      this.textAt(item, MARGIN.left + 12, y, { width: CONTENT_WIDTH - 14, lineGap: 3.2, color: o.color ?? COLOR.ink2 });
      this.y = y + h;
    }
  }

  /**
   * Table: header repeated on every page it spans, rows wrapped (never truncated — a campaign name is evidence) and never
   * split across pages, figures right-aligned in tabular digits. Column widths are fractions of the content width.
   */
  /** Height `table` will take on one page (header, rows, caption) — so a heading can keep a short table with it. */
  tableHeight(columns: Column[], rows: Cell[][], o: { size?: number; caption?: string } = {}) {
    const size = o.size ?? 8.2;
    const widths = columns.map((c) => c.width * CONTENT_WIDTH);
    this.font('sansSemi', TYPE.label);
    let total = Math.max(...columns.map((c, i) => this.heightOf(c.label.toUpperCase(), { width: widths[i] - 10, characterSpacing: 0.6 }))) + 10;
    for (const row of rows) {
      total += Math.max(...row.map((cell, i) => {
        const text = typeof cell === 'string' ? cell : cell.text;
        this.font(columns[i].mono ? 'mono' : typeof cell !== 'string' && cell.bold ? 'sansSemi' : 'sans', columns[i].mono ? size - 0.8 : size);
        let h = this.heightOf(text, { width: widths[i] - 10, lineGap: 1.8 });
        if (typeof cell !== 'string' && cell.sub) { this.font('mono', 5.8); h += this.heightOf(cell.sub, { width: widths[i] - 10 }) + 1.5; }
        return h;
      })) + 9;
    }
    if (o.caption) { this.font('sans', TYPE.caption); total += this.heightOf(o.caption, { width: CONTENT_WIDTH, lineGap: 2 }) + 4; }
    return total + 8;
  }

  table(columns: Column[], rows: Cell[][], o: { size?: number; caption?: string } = {}) {
    const size = o.size ?? 8.2;
    // A short table is never split: it moves whole to the next page (its heading asked to keep it — see h2's `keep`).
    const whole = this.tableHeight(columns, rows, o);
    if (whole <= 300) this.ensure(whole);
    const widths = columns.map((c) => c.width * CONTENT_WIDTH);
    const pad = 5;
    const header = () => {
      this.font('sansSemi', TYPE.label);
      const hh = Math.max(...columns.map((c, i) => this.heightOf(c.label.toUpperCase(), { width: widths[i] - pad * 2, characterSpacing: 0.6 }))) + 10;
      const y = this.y;
      let x = MARGIN.left;
      columns.forEach((c, i) => {
        this.font('sansSemi', TYPE.label);
        this.textAt(c.label.toUpperCase(), x + pad, y + 4, { width: widths[i] - pad * 2, align: c.align ?? 'left', characterSpacing: 0.6, color: COLOR.muted });
        x += widths[i];
      });
      this.y = y + hh;
      this.rule(this.y, COLOR.ruleStrong, 0.9);
      return hh;
    };
    const cellHeight = (cell: Cell, i: number) => {
      const text = typeof cell === 'string' ? cell : cell.text;
      this.font(columns[i].mono ? 'mono' : typeof cell !== 'string' && cell.bold ? 'sansSemi' : 'sans', columns[i].mono ? size - 0.8 : size);
      let h = this.heightOf(text, { width: widths[i] - pad * 2, lineGap: 1.8 });
      if (typeof cell !== 'string' && cell.sub) {
        this.font('mono', 5.8);
        h += this.heightOf(cell.sub, { width: widths[i] - pad * 2 }) + 1.5;
      }
      return h;
    };
    // A table needs its header and first row on the same page.
    const firstH = rows[0] ? Math.max(...rows[0].map((c, i) => cellHeight(c, i))) + 9 : 0;
    this.ensure(28 + firstH);
    header();
    for (const row of rows) {
      const h = Math.max(...row.map((c, i) => cellHeight(c, i))) + 9;
      if (this.y + h > BOTTOM_LIMIT) {
        this.addPage();
        header();
      }
      const y = this.y;
      let x = MARGIN.left;
      row.forEach((cell, i) => {
        const c = columns[i];
        const text = typeof cell === 'string' ? cell : cell.text;
        this.font(c.mono ? 'mono' : typeof cell !== 'string' && cell.bold ? 'sansSemi' : 'sans', c.mono ? size - 0.8 : size);
        const th = this.textAt(text, x + pad, y + 4.5, { width: widths[i] - pad * 2, align: c.align ?? 'left', lineGap: 1.8, color: typeof cell !== 'string' && cell.color ? cell.color : COLOR.ink });
        if (typeof cell !== 'string' && cell.sub) {
          this.font('mono', 5.8);
          this.textAt(cell.sub, x + pad, y + 4.5 + th + 1.5, { width: widths[i] - pad * 2, color: COLOR.faint });
        }
        x += widths[i];
      });
      this.y = y + h;
      this.rule(this.y, COLOR.rule, 0.5);
    }
    if (o.caption) {
      this.y += 4;
      this.font('sans', TYPE.caption);
      const h = this.heightOf(o.caption, { width: CONTENT_WIDTH, lineGap: 2 });
      this.ensure(h);
      this.textAt(o.caption, MARGIN.left, this.y, { width: CONTENT_WIDTH, lineGap: 2, color: COLOR.muted });
      this.y += h;
    }
    this.y += 8;
  }

  // --- charts ---------------------------------------------------------------------------------------------------------

  /** One part-to-whole bar: segments in fixed order, 2 pt gaps, then a legend that carries every count and share. */
  outcomeBar(segments: Array<{ label: string; hint: string; count: number; color: string }>, total: number) {
    const barH = 13;
    const legendCols = 3;
    const colW = CONTENT_WIDTH / legendCols;
    const legendRows = Math.ceil(segments.length / legendCols);
    const rowH = 24;
    this.ensure(barH + 14 + legendRows * rowH);
    const y = this.y;
    const visible = segments.filter((s) => s.count > 0);
    const gap = 2;
    const available = CONTENT_WIDTH - gap * Math.max(0, visible.length - 1);
    let x = MARGIN.left;
    visible.forEach((s, i) => {
      const w = Math.max(2.5, (s.count / total) * available);
      const width = i === visible.length - 1 ? MARGIN.left + CONTENT_WIDTH - x : w;
      this.doc.save().roundedRect(x, y, Math.max(1, width), barH, 1.5).fill(s.color).restore();
      x += width + gap;
    });
    let ly = y + barH + 10;
    segments.forEach((s, i) => {
      const col = i % legendCols;
      if (col === 0 && i > 0) ly += rowH;
      const lx = MARGIN.left + col * colW;
      this.doc.save().roundedRect(lx, ly + 2, 7, 7, 1).fill(s.color).restore();
      this.font('sansMedium', 8.2);
      this.textAt(s.label, lx + 12, ly, { width: colW - 72, oneLine: true, color: COLOR.ink });
      this.font('sansSemi', 8.2);
      const share = total > 0 ? Math.round((s.count / total) * 100) : 0;
      this.textAt(int(s.count), lx + colW - 66, ly, { width: 34, align: 'right', lineBreak: false, color: COLOR.ink });
      this.font('sans', 7.6);
      this.textAt(`${share}${NBSP}%`, lx + colW - 30, ly + 0.5, { width: 26, align: 'right', lineBreak: false, color: COLOR.muted });
      this.font('sans', 6.4);
      this.textAt(s.hint, lx + 12, ly + 10.5, { width: colW - 20, oneLine: true, color: COLOR.faint });
    });
    this.y = ly + rowH;
  }

  /** Thin columns on an honest 0–100 axis, one per campaign in completion order, with the period's average as a reference. */
  scoreColumns(series: Array<{ name: string; score: number }>, o: { height?: number } = {}) {
    const h = o.height ?? 120;
    const axisW = 24;
    this.ensure(h + 40);
    const top = this.y + 6;
    const left = MARGIN.left + axisW;
    const width = CONTENT_WIDTH - axisW - 34;
    const yOf = (v: number) => top + h - (v / 100) * h;
    this.font('sans', 6.8);
    for (const tick of [0, 50, 100]) {
      this.rule(yOf(tick), tick === 0 ? COLOR.ruleStrong : COLOR.rule, tick === 0 ? 0.8 : 0.5, left, left + width);
      this.textAt(String(tick), MARGIN.left, yOf(tick) - 3.6, { width: axisW - 6, align: 'right', lineBreak: false, color: COLOR.faint });
    }
    const band = width / series.length;
    const colW = Math.max(2, Math.min(14, band * 0.62));
    series.forEach((s, i) => {
      const cx = left + band * i + band / 2;
      const last = i === series.length - 1;
      const y = yOf(s.score);
      if (s.score > 0) this.doc.save().roundedRect(cx - colW / 2, y, colW, top + h - y, Math.min(2, colW / 2)).fill(last ? COLOR.brand : COLOR.brandPale).restore();
      else this.rule(top + h - 0.5, COLOR.brand, 1.2, cx - colW / 2, cx + colW / 2);
      if (last) {
        this.font('sansSemi', 7.6);
        this.textAt(String(s.score), cx - 20, y - 11, { width: 40, align: 'center', lineBreak: false, color: COLOR.ink });
      }
    });
    const avg = Math.round(series.reduce((sum, s) => sum + s.score, 0) / series.length);
    this.doc.save().moveTo(left, yOf(avg)).lineTo(left + width, yOf(avg)).lineWidth(0.8).dash(3, { space: 2 }).strokeColor(COLOR.ink2).stroke().undash().restore();
    this.font('sansMedium', 6.8);
    this.textAt(`moy. ${avg}`, left + width + 4, yOf(avg) - 3.6, { width: 34, lineBreak: false, color: COLOR.ink2 });
    this.font('sans', 6.6);
    this.textAt('Plus ancienne', left, top + h + 5, { lineBreak: false, color: COLOR.faint });
    this.textAt('Plus récente', left, top + h + 5, { width, align: 'right', lineBreak: false, color: COLOR.faint });
    this.y = top + h + 20;
    return avg;
  }

  /** Up to three rates per send day, direct-labelled at their last point; y axis from 0 to a rounded maximum. */
  lines(points: Array<{ date: string; values: number[] }>, series: Array<{ label: string; color: string }>, o: { height?: number } = {}) {
    const h = o.height ?? 110;
    const axisW = 30;
    const labelW = 74;
    this.ensure(h + 46);
    const top = this.y + 6;
    const left = MARGIN.left + axisW;
    const width = CONTENT_WIDTH - axisW - labelW;
    const rawMax = Math.max(0.05, ...points.flatMap((p) => p.values));
    const max = Math.min(1, Math.ceil(rawMax * 10) / 10);
    const yOf = (v: number) => top + h - (v / max) * h;
    const xOf = (i: number) => left + (points.length === 1 ? width / 2 : (i / (points.length - 1)) * width);
    this.font('sans', 6.8);
    for (const tick of [0, max / 2, max]) {
      this.rule(yOf(tick), tick === 0 ? COLOR.ruleStrong : COLOR.rule, tick === 0 ? 0.8 : 0.5, left, left + width);
      this.textAt(`${Math.round(tick * 100)}${NBSP}%`, MARGIN.left, yOf(tick) - 3.6, { width: axisW - 6, align: 'right', lineBreak: false, color: COLOR.faint });
    }
    const ends: Array<{ y: number; text: string; color: string }> = [];
    series.forEach((s, si) => {
      this.doc.save().lineWidth(1.6).strokeColor(s.color);
      points.forEach((p, i) => { if (i === 0) this.doc.moveTo(xOf(i), yOf(p.values[si])); else this.doc.lineTo(xOf(i), yOf(p.values[si])); });
      this.doc.stroke().restore();
      if (points.length <= 20) points.forEach((p, i) => this.doc.save().circle(xOf(i), yOf(p.values[si]), 2.1).lineWidth(1).fillAndStroke(s.color, COLOR.white).restore());
      const lastV = points[points.length - 1].values[si];
      ends.push({ y: yOf(lastV), text: `${s.label} ${Math.round(lastV * 100)}${NBSP}%`, color: s.color });
    });
    // End labels pushed apart so they never overlap.
    ends.sort((a, b) => a.y - b.y);
    for (let i = 1; i < ends.length; i += 1) if (ends[i].y - ends[i - 1].y < 9) ends[i].y = ends[i - 1].y + 9;
    for (const e of ends) {
      this.doc.save().roundedRect(left + width + 6, e.y - 2.5, 5, 5, 1).fill(e.color).restore();
      this.font('sansMedium', 6.8);
      this.textAt(e.text, left + width + 14, e.y - 3.8, { width: labelW - 16, lineBreak: false, color: COLOR.ink2 });
    }
    this.font('sans', 6.6);
    this.textAt(points[0].date, left, top + h + 5, { lineBreak: false, color: COLOR.faint });
    if (points.length > 1) this.textAt(points[points.length - 1].date, left, top + h + 5, { width, align: 'right', lineBreak: false, color: COLOR.faint });
    this.y = top + h + 20;
  }

  /** One rate per labelled row on a 0–100 % scale, with a reference line (the report's average). */
  hbars(rows: Array<{ label: string; value: number; caption: string }>, o: { reference?: { value: number; label: string }; color?: string } = {}) {
    const labelW = 150;
    const capW = 80;
    const barW = CONTENT_WIDTH - labelW - capW;
    const rowH = 17;
    this.ensure(rows.length * rowH + 22);
    const top = this.y;
    rows.forEach((r, i) => {
      const y = top + i * rowH;
      this.font('sans', 8);
      this.textAt(r.label, MARGIN.left, y + 3, { width: labelW - 10, oneLine: true, color: COLOR.ink });
      this.doc.save().rect(MARGIN.left + labelW, y + 4, barW, 8).fill(COLOR.wash).restore();
      if (r.value > 0) this.doc.save().rect(MARGIN.left + labelW, y + 4, Math.max(1.5, r.value * barW), 8).fill(o.color ?? COLOR.brandMid).restore();
      this.font('sansSemi', 8);
      this.textAt(r.caption, MARGIN.left + labelW + barW + 6, y + 3, { width: capW - 6, lineBreak: false, color: COLOR.ink });
    });
    const bottom = top + rows.length * rowH;
    if (o.reference) {
      const rx = MARGIN.left + labelW + o.reference.value * barW;
      this.doc.save().moveTo(rx, top).lineTo(rx, bottom + 2).lineWidth(0.9).strokeColor(COLOR.ink).stroke().restore();
      this.font('sansMedium', 6.6);
      this.textAt(o.reference.label, rx - 60, bottom + 4, { width: 120, align: 'center', lineBreak: false, color: COLOR.ink2 });
    }
    this.y = bottom + (o.reference ? 16 : 6);
  }

  end(): Promise<Buffer> {
    this.doc.end();
    return this.done;
  }

  static readonly page = PAGE;
}
