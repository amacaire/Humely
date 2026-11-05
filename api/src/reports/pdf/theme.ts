// Design tokens of the PDF reports: an editorial identity of its own (serif headings, quiet grid, one brand violet), still
// recognisably Humely. Colours of the outcomes are the web app's (components/analytics/OutcomeBreakdown.tsx), validated for
// colour-blind separation; every coloured mark is also labelled, so meaning never depends on colour alone.
import { existsSync } from 'node:fs';
import { resolve } from 'node:path';

export const PAGE = { width: 595.28, height: 841.89 }; // A4, points
export const MARGIN = { top: 86, bottom: 74, left: 64, right: 64 };
export const CONTENT_WIDTH = PAGE.width - MARGIN.left - MARGIN.right;
/** Last y a block may reach before the footer. */
export const BOTTOM_LIMIT = PAGE.height - MARGIN.bottom;

export const COLOR = {
  ink: '#0f172a',
  ink2: '#334155',
  muted: '#64748b',
  faint: '#94a3b8',
  rule: '#e2e8f0',
  ruleStrong: '#cbd5e1',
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
export const SPACE = { paragraph: 9, beforeH2: 20, afterH2: 9, lineGap: 3.6 } as const;
