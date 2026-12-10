// Where the tester places things on its two rulers, and what it says is good about a password. Pure (no React, no I/O): it reads the analysis
// computed by the existing engine (lib/password-health + lib/password-simulator) and never contains, stores or returns a piece of the password.

import { LEVEL_THRESHOLDS_LOG10, type Findings, type PasswordAnalysis } from '../../../lib/password-simulator/analysis';
import { SECONDS_PER_YEAR } from '../../../lib/password-simulator/time';
import { STRENGTH_ORDER, type PasswordStrengthLevel } from '../../../lib/password-health/strength/password-strength.types';

/** Upper bound drawn for the last zone of the strength ruler (log10 of guesses): beyond it the needle stays at the end. */
export const RULER_MAX_LOG10 = 30;

/** The five zones of the strength ruler, in log10 of estimated guesses: their bounds are the engine's own level thresholds. */
export function zoneBounds(): Array<[number, number]> {
  const t = [0, ...LEVEL_THRESHOLDS_LOG10, RULER_MAX_LOG10];
  return t.slice(0, -1).map((lo, i) => [lo, t[i + 1]] as [number, number]);
}

/** The level the estimate alone gives, before the length floor (`capByLength`) of the product. */
export function uncappedLevel(guessesLog10: number): PasswordStrengthLevel {
  return STRENGTH_ORDER[LEVEL_THRESHOLDS_LOG10.filter((t) => guessesLog10 >= t).length];
}

/** True when the length floor lowered the level: the interface must say so, otherwise the level and the times seem to disagree. */
export const isCappedByLength = (a: Pick<PasswordAnalysis, 'guessesLog10' | 'level'>) => STRENGTH_ORDER.indexOf(uncappedLevel(a.guessesLog10)) > STRENGTH_ORDER.indexOf(a.level);

/**
 * Position of the needle on the strength ruler, 0 to 100. Each of the five zones takes a fifth of the ruler; inside a zone the needle moves
 * with the estimate. It never leaves the zone of the level shown (a capped level keeps the needle at the top of its zone).
 */
export function needlePercent(guessesLog10: number, level: PasswordStrengthLevel): number {
  const zone = STRENGTH_ORDER.indexOf(level);
  const [lo, hi] = zoneBounds()[zone];
  const g = Number.isFinite(guessesLog10) ? guessesLog10 : RULER_MAX_LOG10;
  const within = Math.min(1, Math.max(0, (g - lo) / (hi - lo)));
  return Math.round((zone * 20 + within * 20) * 10) / 10;
}

/** The time ruler: log10 of seconds, from under a second to beyond the age of the universe. */
export const TIME_MIN_LOG10 = -1;
export const TIME_MAX_LOG10 = 18;
const Y = Math.log10(SECONDS_PER_YEAR);
/** Landmarks drawn on the time ruler. */
export const TIME_TICKS: ReadonlyArray<{ label: string; short: string; log10: number }> = [
  { label: '1 seconde', short: '1 s', log10: 0 },
  { label: '1 heure', short: '1 h', log10: Math.log10(3600) },
  { label: '1 jour', short: '1 j', log10: Math.log10(86_400) },
  { label: '1 an', short: '1 an', log10: Y },
  { label: '1 siècle', short: '100 ans', log10: Y + 2 },
  { label: '1 million d’années', short: '1 M ans', log10: Y + 6 },
  { label: '1 milliard d’années', short: '1 Md ans', log10: Y + 9 },
];

export function timePercent(secondsLog10: number): number {
  const l = Number.isFinite(secondsLog10) ? secondsLog10 : TIME_MAX_LOG10;
  const clamped = Math.min(TIME_MAX_LOG10, Math.max(TIME_MIN_LOG10, l));
  return Math.round(((clamped - TIME_MIN_LOG10) / (TIME_MAX_LOG10 - TIME_MIN_LOG10)) * 1000) / 10;
}

export type Strength = { id: string; text: string };

/**
 * What genuinely helps this password resist. Only length, the absence of predictable patterns and the passphrase structure count: having a
 * capital, a digit and a symbol is never listed as a strength, because a predictable password can have all three.
 */
export function strengthsOf(f: Findings, length: number): Strength[] {
  const out: Strength[] = [];
  const passphrase = f.passphraseWords !== null && f.passphraseWords >= 4;
  if (length >= 16) out.push({ id: 'long', text: `Il est long : ${length} caractères. C’est ce qui protège le plus.` });
  else if (length >= 12) out.push({ id: 'length', text: `Sa longueur est suffisante : ${length} caractères.` });
  if (passphrase) out.push({ id: 'passphrase', text: `Il est construit comme une phrase de passe de ${f.passphraseWords} mots.` });
  if (!f.commonPassword && !f.knownExpression && length > 0) out.push({ id: 'not-common', text: 'Il ne figure pas dans les listes de mots de passe et d’expressions courants consultées par le moteur.' });
  const predictable = f.sequence || f.keyboard || f.repeat || f.date || f.substitution || f.personalName || (f.dictionaryWord && !passphrase);
  if (!predictable && length > 0) out.push({ id: 'no-pattern', text: 'Aucun motif prévisible détecté : ni suite, ni répétition, ni date, ni touches voisines, ni mot déguisé.' });
  return out;
}

/** Characters from a script the engine's dictionaries do not know (French and English only): the estimate is then probably optimistic. */
export const NON_LATIN = /(?!\p{Script=Latin})\p{L}/u;
