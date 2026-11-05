// Small, pure formatting helpers of the Cyber League page (French copy, deterministic avatar tones).

/** 1 → "1er", 2 → "2e", 12 → "12e". */
export const ordinalFr = (n: number): string => (n === 1 ? '1er' : `${n}e`);

const MINUS = '−';
/** "+24", "−12" (a real minus sign), "0". */
export const signed = (n: number): string => (n > 0 ? `+${n}` : n < 0 ? `${MINUS}${Math.abs(n)}` : '0');

export const plural = (n: number, one: string, many: string): string => `${n} ${n > 1 ? many : one}`;

/** Static class names (Tailwind cannot see built strings). All keep white text above 4.5:1. */
export const AVATAR_TONES = ['bg-violet-600', 'bg-indigo-600', 'bg-sky-700', 'bg-teal-700', 'bg-emerald-700', 'bg-slate-700'] as const;

/** Same label → same colour, everywhere on the page. */
export function avatarTone(label: string): (typeof AVATAR_TONES)[number] {
  let sum = 0;
  for (let i = 0; i < label.length; i += 1) sum = (sum * 31 + label.charCodeAt(i)) % 9973;
  return AVATAR_TONES[sum % AVATAR_TONES.length];
}

export type Trend = { tone: 'up' | 'same' | 'down' | 'none'; text: string };

/** Evolution against the previous month, in points. A drop is worded neutrally: it is information, never a reproach. */
export function pointsTrend(delta: number, previousScore: number, previousLabel: string): Trend {
  if (previousScore <= 0 && delta > 0) return { tone: 'none', text: `Nouveau ce mois-ci` };
  if (delta > 0) return { tone: 'up', text: `${signed(delta)} pts vs ${previousLabel}` };
  if (delta < 0) return { tone: 'down', text: `${signed(delta)} pts vs ${previousLabel}` };
  return { tone: 'same', text: `Stable vs ${previousLabel}` };
}

/** "3 places gagnées" / "1 place perdue" / null when there is nothing to say. */
export function rankChangeText(change: number | null): Trend | null {
  if (change === null) return null;
  if (change > 0) return { tone: 'up', text: `${plural(change, 'place gagnée', 'places gagnées')}` };
  if (change < 0) return { tone: 'down', text: `${plural(Math.abs(change), 'place', 'places')} de moins` };
  return { tone: 'same', text: 'Même rang' };
}

/** Points needed for the next step, as a sentence. */
export function gapText(points: number, toRank: number, label: string | null): string {
  return label ? `${plural(points, 'point', 'points')} pour dépasser ${label} (${ordinalFr(toRank)})` : `${plural(points, 'point', 'points')} pour dépasser la ${ordinalFr(toRank)} place`;
}
