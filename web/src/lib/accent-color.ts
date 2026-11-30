// The accent colour of the page a collaborator reads after a simulation: its button carries white text, so a colour is only offered when that text stays readable.
// The same rule the page already applied (WCAG AA for normal text: 4.5:1), now in one pure module with the palette that satisfies it.

import { tx } from './i18n';

export const MIN_CONTRAST = 4.5;
export const DEFAULT_ACCENT = '#4f46e5';
const HEX6 = /^#[0-9a-fA-F]{6}$/;

/** Reads « abc », « #abc », « AABBCC » or « #aabbcc » as « #aabbcc »; anything else is not a colour (null). */
export function normaliseHex(raw: string): string | null {
  const text = raw.trim().replace(/^#/, '');
  if (/^[0-9a-fA-F]{3}$/.test(text)) return `#${text.split('').map((c) => c + c).join('').toLowerCase()}`;
  if (/^[0-9a-fA-F]{6}$/.test(text)) return `#${text.toLowerCase()}`;
  return null;
}

export const isHex = (value: string | undefined): value is string => Boolean(value && HEX6.test(value));

/** Contrast ratio of white text on this background (1 to 21). */
export function contrastWithWhite(hex: string): number {
  const channel = (i: number) => {
    const v = parseInt(hex.slice(1 + i * 2, 3 + i * 2), 16) / 255;
    return v <= 0.03928 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4;
  };
  return 1.05 / (0.2126 * channel(0) + 0.7152 * channel(1) + 0.0722 * channel(2) + 0.05);
}

export const readable = (hex: string) => contrastWithWhite(hex) >= MIN_CONTRAST;

/** A few well-contrasted colours to start from (each keeps white text above 4.5:1 — a test checks it). */
export const PALETTE: Array<{ hex: string; name: string }> = [
  { hex: '#4f46e5', name: tx('Indigo') },
  { hex: '#6d28d9', name: tx('Violet') },
  { hex: '#1d4ed8', name: tx('Bleu') },
  { hex: '#0369a1', name: tx('Azur') },
  { hex: '#0f766e', name: tx('Sarcelle') },
  { hex: '#047857', name: tx('Émeraude') },
  { hex: '#b91c1c', name: tx('Rouge') },
  { hex: '#334155', name: tx('Ardoise') },
];
