// Design tokens of the PDF reports: an editorial identity of its own (serif headings, quiet grid, one brand violet), still
// recognisably Humely. Colours of the outcomes are the web app's (components/analytics/OutcomeBreakdown.tsx), validated for
// colour-blind separation; every coloured mark is also labelled, so meaning never depends on colour alone.
import { existsSync, readFileSync } from 'node:fs';
import { resolve } from 'node:path';

export const PAGE = { width: 595.28, height: 841.89 }; // A4, points
export const MARGIN = { top: 86, bottom: 74, left: 64, right: 64 };
export const CONTENT_WIDTH = PAGE.width - MARGIN.left - MARGIN.right;
/** Last y a block may reach before the footer. */
export const BOTTOM_LIMIT = PAGE.height - MARGIN.bottom;

export const COLOR = {
  ink: '#0f172a',
  /** The navy of the Humely wordmark: cover and brand marks only. */
  navy: '#0f1b4d',
  /** Cover paper (a warm-neutral off-white) and its faint chart motif. */
  paper: '#f6f7fa',
  paperMotif: '#dde3f3',
  ink2: '#1e293b',
  muted: '#475569',
  faint: '#64748b',
  rule: '#d6dde8',
  ruleStrong: '#b4bfcf',
  wash: '#f6f7fb',
  brand: '#5b21b6',
  brandMid: '#7c3aed',
  brandSoft: '#ede9fe',
  brandPale: '#c4b5fd',
  attention: '#b45309',
  attentionWash: '#fffbeb',
  attentionRule: '#f59e0b',
  positive: '#047857',
  white: '#ffffff',
} as const;

export const OUTCOME_COLOR = {
  REPORTED: '#0ca30c',
  IGNORED: '#94a3b8',
  OPENED_ONLY: '#2a78d6',
  CLICKED_OR_VISITED: '#ec835a',
  SUBMITTED: '#d03b3b',
} as const;

/** The exclusive reaction partition (reports/reactions.ts). "…then reported" shares its base colour with the same mistake and is HATCHED:
 * a second channel, so the bar reads in greyscale and for colour-blind readers too. The luminance of neighbours is locked by a test. */
export const REACTION_COLOR = {
  REPORTED_FIRST: '#0b8a3e',
  NO_ACTION: '#c9d1dc',
  CLICKED_THEN_REPORTED: '#ec835a',
  CLICKED: '#ec835a',
  SUBMITTED_THEN_REPORTED: '#d03b3b',
  SUBMITTED: '#d03b3b',
} as const;

/** Status series of the send-day curve (same as the web page). */
export const SERIES_COLOR = { click: '#ec835a', submission: '#d03b3b', report: '#0ca30c' } as const;

export type FontRole = 'serif' | 'serifBold' | 'sans' | 'sansMedium' | 'sansSemi' | 'sansBold' | 'mono';

const FILES: Record<FontRole, string> = {
  serif: 'SourceSerif4-SemiBold.woff',
  serifBold: 'SourceSerif4-Bold.woff',
  sans: 'Geist-Regular.ttf',
  sansMedium: 'Geist-Medium.ttf',
  sansSemi: 'Geist-SemiBold.ttf',
  sansBold: 'Geist-Bold.ttf',
  mono: 'GeistMono-Regular.ttf',
};

/** pdfkit's built-in fonts, used only if the embedded files are missing — the report still renders, in plainer type. */
export const FALLBACK: Record<FontRole, string> = {
  serif: 'Times-Bold', serifBold: 'Times-Bold', sans: 'Helvetica', sansMedium: 'Helvetica', sansSemi: 'Helvetica-Bold', sansBold: 'Helvetica-Bold', mono: 'Courier',
};

/** api/assets/fonts, from src/ (tests, ts-node) and from dist/ (build) alike — both sit three levels below api/. */
export function fontDirectory(): string | null {
  const candidates = [resolve(__dirname, '../../../assets/fonts'), resolve(process.cwd(), 'assets/fonts'), resolve(process.cwd(), 'api/assets/fonts')];
  return candidates.find((dir) => Object.values(FILES).every((file) => existsSync(resolve(dir, file)))) ?? null;
}

export function fontFiles(dir: string): Record<FontRole, string> {
  return Object.fromEntries(Object.entries(FILES).map(([role, file]) => [role, resolve(dir, file)])) as Record<FontRole, string>;
}

/** api/assets/brand (PNG logos copied from web/public/brand), from src/ and from dist/ alike. */
const brandCache = new Map<string, Buffer | null>();
export function brandAsset(name: 'humely-logo-shield.png' | 'humely-star-shield.png'): Buffer | null {
  if (brandCache.has(name)) return brandCache.get(name) ?? null;
  const loaded = readBrandAsset(name);
  brandCache.set(name, loaded);
  return loaded;
}

function readBrandAsset(name: string): Buffer | null {
  const candidates = [resolve(__dirname, '../../../assets/brand', name), resolve(process.cwd(), 'assets/brand', name), resolve(process.cwd(), 'api/assets/brand', name)];
  const found = candidates.find((file) => existsSync(file));
  if (!found) return null;
  try { return readFileSync(found); } catch { return null; }
}

export const TYPE = {
  /** Cover title. */
  cover: 34,
  /** Level-1 heading: one per page, opening a major section. */
  h1: 25,
  /** Level-2 heading, inside a section. */
  h2: 13,
  headline: 15,
  body: 9.6,
  small: 8.4,
  caption: 7.4,
  label: 6.8,
  figure: 22,
} as const;

/** Vertical rhythm. */
export const SPACE = { paragraph: 9, beforeH2: 14, afterH2: 8, lineGap: 3.6 } as const;
