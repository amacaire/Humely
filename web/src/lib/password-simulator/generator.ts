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

/** `length` characters, with at least one of each kind, shuffled. The random source can be replaced (tests only). */
export function generatePassword(length = GENERATED_LENGTH, random: (buffer: Uint32Array) => void = secureRandom): string {
  const pick = (alphabet: string) => alphabet[randomBelow(alphabet.length, random)];
  const chars = [pick(LOWER), pick(UPPER), pick(DIGITS), pick(SYMBOLS)];
  while (chars.length < Math.max(length, 4)) chars.push(pick(ALL));
  for (let i = chars.length - 1; i > 0; i--) {
    const j = randomBelow(i + 1, random);
    [chars[i], chars[j]] = [chars[j], chars[i]];
  }
  return chars.join('');
}
