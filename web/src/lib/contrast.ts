// A lightweight WCAG contrast checker — presentational only (never a security boundary, never sent
// to the server): warns while editing that a text color is hard to read against its own block's
// background, the same "informer sans bloquer" pattern already used elsewhere in this app (e-mail
// compatibility warnings, accessibility hints) rather than a hard validation error.

function hexToRgb(hex: string): [number, number, number] | null {
  const m = /^#([0-9a-fA-F]{3}|[0-9a-fA-F]{6})$/.exec(hex.trim());
  if (!m) return null;
  const h = m[1].length === 3 ? m[1].split('').map((c) => c + c).join('') : m[1];
  return [parseInt(h.slice(0, 2), 16), parseInt(h.slice(2, 4), 16), parseInt(h.slice(4, 6), 16)];
}

function relativeLuminance([r, g, b]: [number, number, number]): number {
  const [rs, gs, bs] = [r, g, b].map((v) => {
    const c = v / 255;
    return c <= 0.03928 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4;
  });
  return 0.2126 * rs + 0.7152 * gs + 0.0722 * bs;
}

/** Returns the WCAG contrast ratio (1–21) between two colors, or null if either isn't a plain hex
 * color this can parse (named colors / rgba() are valid CSS but out of scope for this quick check —
 * it degrades to "no warning" rather than a false one). */
export function contrastRatio(fg: string, bg: string): number | null {
  const a = hexToRgb(fg);
  const b = hexToRgb(bg);
  if (!a || !b) return null;
  const la = relativeLuminance(a);
  const lb = relativeLuminance(b);
  const [lighter, darker] = la > lb ? [la, lb] : [lb, la];
  return (lighter + 0.05) / (darker + 0.05);
}

export type ContrastLevel = 'AAA' | 'AA' | 'insufficient' | null;

/** `largeText` follows the WCAG large-text threshold (≥18.66px bold or ≥24px regular) — the same
 * blocks that pass 3:1 as "large" would fail the stricter 4.5:1 body-text bar. */
export function contrastLevel(fg: string, bg: string, largeText: boolean): ContrastLevel {
  const ratio = contrastRatio(fg, bg);
  if (ratio === null) return null;
  const aaThreshold = largeText ? 3 : 4.5;
  const aaaThreshold = largeText ? 4.5 : 7;
  if (ratio >= aaaThreshold) return 'AAA';
  if (ratio >= aaThreshold) return 'AA';
  return 'insufficient';
}
