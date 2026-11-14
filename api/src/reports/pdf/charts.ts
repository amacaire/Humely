// The report's headline graphics, drawn as vectors over the Canvas: the donut of the exclusive reaction partition, the four gauges of
// the key figures, grouped columns (one cluster per campaign or group) and share bars. They give the result at a glance; every mark is
// still NAMED and numbered next to it, and a figure that rests on few sends is drawn differently (pale, dashed), so a chart never
// looks more certain than its data and still reads in greyscale.
import type { Canvas } from './canvas';
import { COLOR, CONTENT_WIDTH, MARGIN } from './theme';
import { int, NBSP } from './format';

type Reliability = 'insufficient' | 'indicative' | 'reliable';

const TRACK = '#e6e9f1';
const f2 = (n: number) => n.toFixed(2);
const at = (cx: number, cy: number, r: number, a: number): [number, number] => [cx + r * Math.cos(a), cy + r * Math.sin(a)];

/** SVG path of a ring sector between two angles (radians, clockwise from the +x axis, y pointing down). */
function ringPath(cx: number, cy: number, outer: number, inner: number, a0: number, a1: number) {
  const [x0, y0] = at(cx, cy, outer, a0);
  const [x1, y1] = at(cx, cy, outer, a1);
  const [x2, y2] = at(cx, cy, inner, a1);
  const [x3, y3] = at(cx, cy, inner, a0);
  const large = a1 - a0 > Math.PI ? 1 : 0;
  return `M ${f2(x0)} ${f2(y0)} A ${outer} ${outer} 0 ${large} 1 ${f2(x1)} ${f2(y1)} L ${f2(x2)} ${f2(y2)} A ${inner} ${inner} 0 ${large} 0 ${f2(x3)} ${f2(y3)} Z`;
}

/** White diagonal hatching clipped to a path: the second channel (beside colour) of "…then reported". */
function hatchPath(c: Canvas, d: string, box: { x: number; y: number; w: number; h: number }) {
  const doc = c.doc;
  doc.save();
  doc.path(d).clip();
  doc.lineWidth(1.2).strokeColor('#ffffff').strokeOpacity(0.85);
  for (let i = -box.h; i < box.w + box.h; i += 3.4) doc.moveTo(box.x + i, box.y + box.h).lineTo(box.x + i + box.h, box.y).stroke();
  doc.restore();
}

export type DonutSegment = { label: string; hint?: string; count: number; color: string; hatched?: boolean };
export const DONUT_HEIGHT = 246;


/**
 * THE picture of the report: one large, fine ring for the exclusive partition of the sends (every send is in exactly one slice), the
 * total in the middle, and — beside it, never on the ring — a legend carrying every name, count and share.
 */
export function donut(c: Canvas, o: { title: string; segments: DonutSegment[]; total: number; centre: { value: string; label: string } }) {
  const doc = c.doc;
  const shown = o.segments.filter((s) => s.count > 0);
  c.ensure(DONUT_HEIGHT);
  const y0 = c.y;
  c.label(o.title, MARGIN.left, y0, { color: COLOR.ink2 });
  const R = 104;
  const r = 85;
  const cx = MARGIN.left + R + 2;
  const cy = y0 + 28 + R;

  if (shown.length === 1) {
    doc.save().circle(cx, cy, R).circle(cx, cy, r).fill(shown[0].color, 'even-odd').restore();
  } else {
    const gap = (1.6 * Math.PI) / 180;
    let start = -Math.PI / 2;
    for (const s of shown) {
      const sweep = (s.count / o.total) * Math.PI * 2;
      const a0 = start + gap / 2;
      const a1 = Math.max(a0 + (2 * Math.PI) / 180, start + sweep - gap / 2);
      const d = ringPath(cx, cy, R, r, a0, a1);
      doc.save().path(d).fill(s.color).restore();
      if (s.hatched) hatchPath(c, d, { x: cx - R, y: cy - R, w: 2 * R, h: 2 * R });
      start += sweep;
    }
  }
  c.font('serifBold', 50);
  c.textAt(o.centre.value, cx - r, cy - 38, { width: 2 * r, align: 'center', lineBreak: false, color: COLOR.navy });
  c.font('sansSemi', 8);
  c.textAt(o.centre.label.toUpperCase(), cx - r, cy + 24, { width: 2 * r, align: 'center', lineBreak: false, characterSpacing: 1.4, color: COLOR.ink2 });

  // Legend: swatch, name, count, share — generous spacing, one hairline between rows.
  const lx = MARGIN.left + 2 * R + 36;
  const lw = MARGIN.left + CONTENT_WIDTH - lx;
  const rowH = 29;
  const hints = shown.filter((s) => s.hint).length;
  let ly = y0 + 28 + Math.max(0, (2 * R - (shown.length * rowH + hints * 8)) / 2);
  for (const s of shown) {
    doc.save().roundedRect(lx, ly + 1, 11, 11, 3).fill(s.color).restore();
    if (s.hatched) hatchPath(c, `M ${lx} ${ly + 1} h 11 v 11 h -11 Z`, { x: lx, y: ly + 1, w: 11, h: 11 });
    c.font('sansSemi', 8.4);
    c.textAt(s.label, lx + 18, ly + 1, { width: lw - 80, oneLine: true, color: COLOR.ink });
    c.font('sansBold', 11);
    c.textAt(int(s.count), lx + lw - 58, ly, { width: 24, align: 'right', lineBreak: false, color: COLOR.ink });
    c.font('sansSemi', 9);
    c.textAt(`${Math.round((s.count / o.total) * 100)}${NBSP}%`, lx + lw - 28, ly + 1, { width: 28, align: 'right', lineBreak: false, color: COLOR.ink2 });
    if (s.hint) { c.font('sans', 6.8); c.textAt(s.hint, lx + 18, ly + 13, { width: lw - 24, oneLine: true, color: COLOR.muted }); ly += 8; }
    ly += rowH;
  }
  c.y = Math.max(y0 + 28 + 2 * R, ly) + 10;
}

export type KeyFigure = { label: string; value: string; detail: string; note?: { text: string; tone: 'neutral' | 'attention' | 'positive'; sample?: 'indicative' | 'insufficient' }; color: string; /** Share of the natural 0–1 scale, or null when not measured. */ ratio: number | null };
export const FIGURES_HEIGHT = 126;

/**
 * The four key figures as fine, airy columns: a short accent, the label, the figure large and light, a hairline showing its share of the
 * natural scale (pale if the sample is small, dashed if too small to conclude), what it rests on, and — only when true — a pill for the sample.
 */
export function keyFigureColumns(c: Canvas, items: KeyFigure[]) {
  const doc = c.doc;
  c.ensure(FIGURES_HEIGHT);
  const gap = 26;
  const w = (CONTENT_WIDTH - gap * (items.length - 1)) / items.length;
  const y = c.y + 2;
  const tone = (t: 'neutral' | 'attention' | 'positive') => (t === 'positive' ? COLOR.positive : t === 'attention' ? '#9a3412' : COLOR.ink2);
  items.forEach((g, i) => {
    const x = MARGIN.left + i * (w + gap);
    const text = g.color === '#e4572e' ? '#c2410c' : g.color;
    doc.save().roundedRect(x, y, 22, 3, 1.5).fill(g.color).restore();
    c.label(g.label, x, y + 13, { width: w, color: COLOR.ink2 });
    const outOf100 = /^(\d+)\/100$/.exec(g.value);
    const word = /[a-zà-ÿ]{4,}/i.test(g.value);
    c.font('sansMedium', word ? 16 : 31);
    const numberText = outOf100 ? outOf100[1] : g.value;
    c.textAt(numberText, x - 1, y + 27, { width: w, lineBreak: false, color: text });
    if (outOf100) { const nw = c.widthOf(numberText); c.font('sans', 11); c.textAt('/100', x + nw + 3, y + 43, { lineBreak: false, color: COLOR.ink2 }); }
    // Hairline: its share of the natural scale.
    const by = y + 71;
    doc.save().roundedRect(x, by, w, 3, 1.5).fill('#dde2ec').restore();
    if (g.ratio !== null && g.ratio > 0) {
      const fw = Math.max(3, Math.min(1, g.ratio) * w);
      if (g.note?.sample === 'insufficient') doc.save().roundedRect(x + 0.4, by + 0.4, Math.max(3, fw - 0.8), 2.2, 1.1).lineWidth(0.7).dash(1.6, { space: 1.2 }).strokeColor(g.color).stroke().undash().restore();
      else if (g.note?.sample === 'indicative') doc.save().roundedRect(x, by, fw, 3, 1.5).fillOpacity(0.5).fill(g.color).restore();
      else doc.save().roundedRect(x, by, fw, 3, 1.5).fill(g.color).restore();
    }
    c.font('sansMedium', 7.4);
    c.textAt(g.detail, x, by + 11, { width: w, oneLine: true, color: COLOR.ink2 });
    if (g.note?.sample) {
      c.font('sansSemi', 6.6);
      const label = c.fit(g.note.text, w - 12);
      const pw = c.widthOf(label) + 12;
      doc.save().roundedRect(x, by + 25, pw, 12.5, 6.25).lineWidth(0.8).strokeColor('#b45309').stroke().restore();
      c.textAt(label, x, by + 28.4, { width: pw, align: 'center', lineBreak: false, color: '#9a3412' });
    } else if (g.note) {
      c.font('sansSemi', 7);
      c.textAt(g.note.text, x, by + 26, { width: w, oneLine: true, color: tone(g.note.tone) });
    }
  });
  c.y = y + FIGURES_HEIGHT - 2;
}

export type ColumnGroup = { label: string; sub?: string; note?: string; score?: number | null; reliability: Reliability; values: Array<number | null> };

/** Grouped columns: one cluster per campaign (or group), one coloured column per indicator, a common 0-based axis, the score under the name. */
export function groupedColumns(c: Canvas, groups: ColumnGroup[], series: Array<{ label: string; color: string }>, o: { perBand?: number; scoreLabel?: boolean; reference?: { value: number; label: string; color: string } } = {}) {
  const doc = c.doc;
  // Bands of at most `perBand` clusters, balanced (12 groups make two bands of 6, never 10 and 2).
  const maxPerBand = Math.max(2, o.perBand ?? 10);
  const perBand = Math.max(2, Math.ceil(groups.length / Math.ceil(groups.length / maxPerBand)));
  const plotH = 86;
  const axisW = 30;
  const left = MARGIN.left + axisW;
  const width = CONTENT_WIDTH - axisW;
  const rawMax = Math.max(0.1, ...groups.flatMap((g) => g.values.filter((v): v is number => v !== null)));
  const max = Math.min(1, Math.ceil(Math.max(rawMax, o.reference?.value ?? 0) * 10) / 10);
  const hasIndicative = groups.some((g) => g.reliability === 'indicative');
  const hasInsufficient = groups.some((g) => g.reliability === 'insufficient');

  for (let from = 0; from < groups.length; from += perBand) {
    const chunk = groups.slice(from, from + perBand);
    const bandH = 22 + 12 + plotH + 6 + 50;
    c.ensure(bandH);
    const top = c.y;
    // Legend.
    let lx = left;
    c.font('sansMedium', 7.2);
    for (const s of series) {
      doc.save().roundedRect(lx, top + 1, 8, 8, 1.5).fill(s.color).restore();
      c.textAt(s.label, lx + 12, top, { lineBreak: false, color: COLOR.ink2 });
      lx += 12 + c.widthOf(s.label) + 14;
    }
    if (hasIndicative) {
      doc.save().rect(lx, top + 1, 8, 8).fillOpacity(0.4).fill(COLOR.ink2).restore();
      doc.save().rect(lx + 0.4, top + 1.4, 7.2, 7.2).lineWidth(0.6).strokeColor(COLOR.ink2).stroke().restore();
      c.font('sans', 6.8);
      c.textAt('indicatif (moins de 30 envois)', lx + 12, top + 0.4, { lineBreak: false, color: COLOR.muted });
      lx += 12 + c.widthOf('indicatif (moins de 30 envois)') + 12;
    }
    if (hasInsufficient) {
      doc.save().rect(lx + 0.4, top + 1.4, 7.2, 7.2).lineWidth(0.7).dash(1.6, { space: 1.2 }).strokeColor(COLOR.ink2).stroke().undash().restore();
      c.font('sans', 6.8);
      c.textAt('insuffisant (moins de 10 envois)', lx + 12, top + 0.4, { lineBreak: false, color: COLOR.muted });
    }

    if (o.reference) {
      // Named in the legend (never on the plot, where a bar could hide it).
      c.font('sansSemi', 6.8);
      const text = o.reference.label;
      const tw = c.widthOf(text);
      const rx = left + width - tw;
      doc.save().moveTo(rx - 20, top + 5).lineTo(rx - 5, top + 5).lineWidth(0.9).dash(3, { space: 2 }).strokeColor(o.reference.color).stroke().undash().restore();
      c.textAt(text, rx, top + 0.6, { lineBreak: false, color: COLOR.ink2 });
    }

    const plotTop = top + 22 + 12;
    const base = plotTop + plotH;
    const yOf = (v: number) => base - (v / max) * plotH;
    c.font('sans', 6.6);
    for (const tick of [0, max / 2, max]) {
      c.rule(yOf(tick), tick === 0 ? COLOR.ruleStrong : COLOR.rule, tick === 0 ? 0.9 : 0.5, left, left + width);
      c.textAt(`${Math.round(tick * 100)}${NBSP}%`, MARGIN.left, yOf(tick) - 3.4, { width: axisW - 5, align: 'right', lineBreak: false, color: COLOR.faint });
    }
    if (o.reference) {
      const ry = yOf(o.reference.value);
      doc.save().moveTo(left, ry).lineTo(left + width, ry).lineWidth(0.9).dash(3, { space: 2 }).strokeColor(o.reference.color).stroke().undash().restore();
    }
    const slot = width / Math.min(perBand, groups.length);
    const n = series.length;
    const barW = Math.max(4, Math.min(15, (slot - 12) / n - 2));
    const total = n * barW + (n - 1) * 2;
    chunk.forEach((g, gi) => {
      const cx = left + slot * gi + slot / 2;
      series.forEach((s, si) => {
        const v = g.values[si];
        const bx = cx - total / 2 + si * (barW + 2);
        if (v === null || v === undefined) {
          c.font('sans', 5.6);
          c.textAt('n. m.', bx - 4, base - 8, { width: barW + 8, align: 'center', lineBreak: false, color: COLOR.faint });
          return;
        }
        const bh = Math.max(v > 0 ? 1.6 : 0, (v / max) * plotH);
        if (bh > 0) {
          if (g.reliability === 'insufficient') doc.save().rect(bx + 0.4, base - bh + 0.4, barW - 0.8, Math.max(0.8, bh - 0.8)).lineWidth(0.8).dash(1.8, { space: 1.4 }).strokeColor(s.color).stroke().undash().restore();
          else if (g.reliability === 'indicative') {
            doc.save().rect(bx, base - bh, barW, bh).fillOpacity(0.4).fill(s.color).restore();
            doc.save().rect(bx + 0.35, base - bh + 0.35, barW - 0.7, Math.max(0.8, bh - 0.7)).lineWidth(0.7).strokeColor(s.color).stroke().restore();
          } else doc.save().roundedRect(bx, base - bh, barW, bh, Math.min(1.6, barW / 3)).fill(s.color).restore();
        }
        c.font('sansSemi', 6.4);
        c.textAt(String(Math.round(v * 100)), bx - 5, base - bh - 8.4, { width: barW + 10, align: 'center', lineBreak: false, color: COLOR.ink2 });
      });
      // Name (two lines at most), date or scenario, reliability, score.
      c.font('sansMedium', 6.9);
      c.textAt(g.label, cx - slot / 2 + 3, base + 6, { width: slot - 6, height: 17, align: 'center', ellipsis: true, lineGap: 0.4, color: COLOR.ink });
      let ty = base + 25;
      if (g.sub) { c.font('sans', 6.2); c.textAt(g.sub, cx - slot / 2 + 2, ty, { width: slot - 4, align: 'center', oneLine: true, color: COLOR.muted }); ty += 8.5; }
      if (g.note) { c.font('sansSemi', 6); c.textAt(g.note, cx - slot / 2 + 2, ty, { width: slot - 4, align: 'center', oneLine: true, color: COLOR.attention }); ty += 8.5; }
      if (o.scoreLabel !== false && g.score !== null && g.score !== undefined) {
        const label = `score ${g.score}`;
        c.font('sansSemi', 6.6);
        const pw = c.widthOf(label) + 10;
        doc.save().roundedRect(cx - pw / 2, ty, pw, 11, 5.5).fill(COLOR.brandSoft).restore();
        c.textAt(label, cx - pw / 2, ty + 2.4, { width: pw, align: 'center', lineBreak: false, color: COLOR.brand });
      }
    });
    c.y = base + 54;
  }
  c.y += 2;
}

export type Share = { label: string; sub?: string; value: number; caption: string; color: string };

/** Part of the people concerned, one bar each on a 0–100 % axis: the personnel's view of the same simulation. */
export function shareBars(c: Canvas, rows: Share[]) {
  const doc = c.doc;
  const rowH = rows.some((r) => r.sub) ? 24 : 19;
  c.ensure(rows.length * rowH + 8);
  const labelW = 150;
  const capW = 84;
  const barW = CONTENT_WIDTH - labelW - capW;
  const top = c.y;
  rows.forEach((r, i) => {
    const y = top + i * rowH;
    c.font('sansMedium', 8.2);
    c.textAt(r.label, MARGIN.left, y + 1.5, { width: labelW - 10, oneLine: true, color: COLOR.ink });
    if (r.sub) { c.font('sans', 6.6); c.textAt(r.sub, MARGIN.left, y + 11.5, { width: labelW - 10, oneLine: true, color: COLOR.muted }); }
    const by = y + 2;
    doc.save().roundedRect(MARGIN.left + labelW, by, barW, 10, 5).fill(COLOR.wash).restore();
    const w = Math.max(r.value > 0 ? 6 : 0, Math.min(1, r.value) * barW);
    if (w > 0) doc.save().roundedRect(MARGIN.left + labelW, by, w, 10, 5).fill(r.color).restore();
    c.font('sansSemi', 8.2);
    c.textAt(r.caption, MARGIN.left + labelW + barW + 10, y + 1.5, { width: capW - 10, lineBreak: false, color: COLOR.ink });
  });
  c.y = top + rows.length * rowH + 6;
}

// --- campaign comparison --------------------------------------------------------------------------------------------------

/** Deeper shades of the indicator colours (same hues as everywhere else: the legend never changes meaning). */
const STRONG = { click: '#e4572e', submission: '#cf2e2e', report: '#0b9d2c', score: '#6d28d9' } as const;
/** Status colours: a fine accent line and a dot + words, never a filled box. */
const STATUS_STYLE = {
  ok: { line: '#1f9d3a', text: '#15803d' },
  attention: { line: '#e8a317', text: '#a14a0a' },
  alert: { line: '#d03b3b', text: '#b42318' },
  muted: { line: '#94a3b8', text: '#475569' },
} as const;
const ROW_H = 98;

export type CardBar = { key: 'click' | 'submission' | 'report'; label: string; value: number | null; text: string; caption: string; marker: number };
export type CampaignCard = { name: string; meta: string; scenario?: string; reliability: Reliability; status: { label: string; tone: keyof typeof STATUS_STYLE }; score: number | null; bars: CardBar[] };
export type Highlight = { label: string; value: string; name: string; key: 'click' | 'report' | 'score' };

function arcStroke(c: Canvas, cx: number, cy: number, r: number, from: number, to: number, color: string, width: number) {
  const doc = c.doc;
  if (to - from >= Math.PI * 2 - 0.001) { doc.save().lineWidth(width).strokeColor(color).circle(cx, cy, r).stroke().restore(); return; }
  const [x0, y0] = at(cx, cy, r, from);
  const [x1, y1] = at(cx, cy, r, to);
  doc.save().lineWidth(width).lineCap('butt').strokeColor(color).path(`M ${f2(x0)} ${f2(y0)} A ${r} ${r} 0 ${to - from > Math.PI ? 1 : 0} 1 ${f2(x1)} ${f2(y1)}`).stroke().restore();
}

/** Who stands out, before the detail: three fine columns (best score, highest click rate, best reporting) in the style of the key figures. */
export function highlights(c: Canvas, items: Highlight[]) {
  const doc = c.doc;
  c.ensure(96);
  const gap = 26;
  const w = (CONTENT_WIDTH - gap * (items.length - 1)) / items.length;
  const y = c.y + 2;
  items.forEach((it, i) => {
    const x = MARGIN.left + i * (w + gap);
    const color = STRONG[it.key];
    doc.save().roundedRect(x, y, 22, 3, 1.5).fill(color).restore();
    c.label(it.label, x, y + 13, { width: w, color: COLOR.ink2 });
    c.font('sansMedium', 27);
    c.textAt(it.value, x - 1, y + 27, { width: w, lineBreak: false, color: it.key === 'click' ? '#c2410c' : color });
    c.rule(y + 66, COLOR.rule, 0.6, x, x + w);
    c.font('sansMedium', 8);
    c.textAt(it.name, x, y + 73, { width: w, oneLine: true, color: COLOR.ink });
  });
  c.y = y + 100;
}

/**
 * One airy row per campaign, no boxes: a fine accent line coloured by status, the identity (name, date, scenario, status in words), three thin
 * bars on a common scale with the vigilance mark on each, and the score in a hairline ring. Every figure is printed, so it reads in greyscale.
 */
export function campaignCards(c: Canvas, cards: CampaignCard[], o: { max: number; legend: Array<{ label: string; value: string }> }) {
  const doc = c.doc;
  const x0 = MARGIN.left;
  const w = CONTENT_WIDTH;
  const legend = () => {
    let lx = x0;
    c.font('sansMedium', 7.2);
    for (const key of ['click', 'submission', 'report'] as const) {
      const label = key === 'click' ? 'Clic' : key === 'submission' ? 'Saisie d’identifiants' : 'Signalement';
      doc.save().circle(lx + 3.5, c.y + 4.4, 3.5).fill(STRONG[key]).restore();
      c.textAt(label, lx + 11, c.y, { lineBreak: false, color: COLOR.ink2 });
      lx += 11 + c.widthOf(label) + 16;
    }
    doc.save().moveTo(lx + 1, c.y - 0.5).lineTo(lx + 1, c.y + 9.5).lineWidth(1).strokeColor(COLOR.ink).stroke().restore();
    c.font('sans', 7);
    c.textAt(`repère de vigilance (${o.legend.map((l) => `${l.label} ${l.value}`).join(', ')})`, lx + 7, c.y + 0.4, { lineBreak: false, color: COLOR.ink2 });
    c.y += 20;
    c.rule(c.y - 6, COLOR.ruleStrong, 0.7);
  };
  c.ensure(ROW_H + 30);
  legend();
  cards.forEach((card) => {
    if (c.y + ROW_H > c.doc.page.height - 74) { c.addPage(); legend(); }
    const y = c.y;
    const style = STATUS_STYLE[card.status.tone];
    doc.save().roundedRect(x0, y + 12, 2.2, ROW_H - 30, 1.1).fill(style.line).restore();

    // Identity.
    const tx = x0 + 14;
    const tw = 150;
    c.font('sansSemi', 10);
    c.textAt(card.name, tx, y + 12, { width: tw, height: 25, ellipsis: true, lineGap: 1, color: COLOR.ink });
    const nameH = Math.min(25, c.heightOf(card.name, { width: tw, lineGap: 1 }));
    let ty = y + 12 + nameH + 4;
    c.font('sansMedium', 7.2);
    c.textAt(card.meta, tx, ty, { width: tw, oneLine: true, color: COLOR.ink2 });
    ty += 10;
    if (card.scenario) { c.font('sans', 6.8); c.textAt(card.scenario, tx, ty, { width: tw, oneLine: true, color: COLOR.muted }); }
    // Status: a dot and words.
    const sy = y + ROW_H - 27;
    doc.save().circle(tx + 3.5, sy + 4.6, 3.5).fill(style.line).restore();
    c.font('sansSemi', 7.4);
    c.textAt(card.status.label, tx + 12, sy, { width: tw - 12, oneLine: true, color: style.text });

    // Bars: thin, on a common scale, vigilance mark on each.
    const bx = x0 + 188;
    const labelW = 52;
    const trackX = bx + labelW;
    const trackW = 104;
    card.bars.forEach((bar, i) => {
      const ry = y + 14 + i * 24;
      c.font('sansMedium', 7.4);
      c.textAt(bar.label, bx, ry - 1.4, { width: labelW - 4, lineBreak: false, color: COLOR.ink2 });
      doc.save().roundedRect(trackX, ry + 1, trackW, 4.5, 2.25).fill('#e3e7ef').restore();
      const color = STRONG[bar.key];
      if (bar.value === null) {
        doc.save().roundedRect(trackX + 0.3, ry + 1.3, trackW - 0.6, 3.9, 2).lineWidth(0.6).dash(1.6, { space: 1.4 }).strokeColor('#64748b').stroke().undash().restore();
        c.font('sans', 7);
        c.textAt('non mesuré', trackX + trackW + 10, ry - 1.4, { lineBreak: false, color: COLOR.muted });
        return;
      }
      const fw = Math.max(bar.value > 0 ? 4.5 : 0, Math.min(1, bar.value / o.max) * trackW);
      if (fw > 0) {
        if (card.reliability === 'insufficient') doc.save().roundedRect(trackX + 0.4, ry + 1.4, Math.max(4, fw - 0.8), 3.7, 1.85).lineWidth(0.8).dash(1.8, { space: 1.3 }).strokeColor(color).stroke().undash().restore();
        else if (card.reliability === 'indicative') doc.save().roundedRect(trackX, ry + 1, fw, 4.5, 2.25).fillOpacity(0.5).fill(color).restore();
        else doc.save().roundedRect(trackX, ry + 1, fw, 4.5, 2.25).fill(color).restore();
      }
      const mx = trackX + Math.min(1, bar.marker / o.max) * trackW;
      doc.save().moveTo(mx, ry - 2).lineTo(mx, ry + 8.5).lineWidth(0.9).strokeColor(COLOR.ink).stroke().restore();
      c.font('sansMedium', 11);
      c.textAt(bar.text, trackX + trackW + 10, ry - 2.6, { width: 34, lineBreak: false, color: bar.key === 'click' ? '#c2410c' : color });
      c.font('sans', 6.8);
      c.textAt(bar.caption, trackX + trackW + 10 + 33, ry - 0.6, { width: 44, lineBreak: false, color: COLOR.muted });
    });

    // Score: a hairline ring.
    const rx = x0 + w - 28;
    const ry = y + 41;
    const R = 20;
    arcStroke(c, rx, ry, R, 0, Math.PI * 2, '#e3e7ef', 2.2);
    if (card.score !== null) {
      arcStroke(c, rx, ry, R, -Math.PI / 2, -Math.PI / 2 + Math.max(0.04, (card.score / 100) * Math.PI * 2 - 0.001), STRONG.score, 2.2);
      c.font('sansMedium', 15);
      c.textAt(String(card.score), rx - 18, ry - 8.5, { width: 36, align: 'center', lineBreak: false, color: COLOR.navy });
    } else {
      c.font('sansMedium', 13);
      c.textAt('—', rx - 18, ry - 7.5, { width: 36, align: 'center', lineBreak: false, color: COLOR.muted });
    }
    c.label('score', rx - 20, y + 70, { width: 40, align: 'center', color: COLOR.ink2, size: 6 });
    c.rule(y + ROW_H - 4, COLOR.rule, 0.6);
    c.y = y + ROW_H;
  });
  c.y += 4;
}
