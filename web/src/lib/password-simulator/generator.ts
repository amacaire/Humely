/** A random password for trying the simulator with: made in the browser from the platform's secure random source, never sent anywhere. */

const LOWER = 'abcdefghijkmnopqrstuvwxyz';
const UPPER = 'ABCDEFGHJKLMNPQRSTUVWXYZ';
const DIGITS = '23456789';
const SYMBOLS = '!@#$%&*?+-=_';
const ALL = LOWER + UPPER + DIGITS + SYMBOLS;

export const GENERATED_LENGTH = 16;

/** A uniformly random integer below `max`, without modulo bias (rejects the values that would favour the low ones). */
function randomBelow(max: number, random: (buffer: Uint32Array) => void): number {
  const limit = 0x1_0000_0000 - (0x1_0000_0000 % max);
  const buffer = new Uint32Array(1);
  do random(buffer); while (buffer[0] >= limit);
  return buffer[0] % max;
}

const secureRandom = (buffer: Uint32Array) => { crypto.getRandomValues(buffer); };

/** Which kinds of characters the generated password may use. At least one must stay on: without any, all of them are used. */
export type GeneratorKinds = { lower: boolean; upper: boolean; digits: boolean; symbols: boolean };
export const ALL_KINDS: GeneratorKinds = { lower: true, upper: true, digits: true, symbols: true };
export const MIN_GENERATED_LENGTH = 8;
export const MAX_GENERATED_LENGTH = 40;

/** `length` characters with at least one of each KIND CHOSEN, shuffled. The random source can be replaced (tests only); by default it is the browser's `crypto.getRandomValues`. */
export function generatePassword(length = GENERATED_LENGTH, random: (buffer: Uint32Array) => void = secureRandom, kinds: GeneratorKinds = ALL_KINDS): string {
  const chosen = [kinds.lower && LOWER, kinds.upper && UPPER, kinds.digits && DIGITS, kinds.symbols && SYMBOLS].filter((a): a is string => Boolean(a));
  const alphabets = chosen.length > 0 ? chosen : [LOWER, UPPER, DIGITS, SYMBOLS];
  const pool = alphabets.join('');
  const pick = (alphabet: string) => alphabet[randomBelow(alphabet.length, random)];
  const chars = alphabets.map(pick);
  while (chars.length < Math.max(length, alphabets.length)) chars.push(pick(pool));
  for (let i = chars.length - 1; i > 0; i--) {
    const j = randomBelow(i + 1, random);
    [chars[i], chars[j]] = [chars[j], chars[i]];
  }
  return chars.join('');
}
