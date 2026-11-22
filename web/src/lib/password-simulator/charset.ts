/** The alphabet of a password: which kinds of character it uses, how large an alphabet a blind search would have to cover, and how many combinations that makes. */

export type Charset = { lower: boolean; upper: boolean; digit: boolean; symbol: boolean };

export function charsetOf(password: string): Charset {
  return {
    lower: /\p{Ll}/u.test(password),
    upper: /\p{Lu}/u.test(password),
    digit: /\d/.test(password),
    // Anything that is not a cased letter or a digit: letters of scripts without case (Chinese, Arabic, Hebrew…) count here too, otherwise
    // such a password would have an alphabet of size 0 and be estimated at a single guess.
    symbol: /[^\p{Ll}\p{Lu}\d]/u.test(password),
  };
}

/** The size of the alphabet a blind attacker would have to cover: 26 + 26 + 10 + 33. */
export function poolSizeOf(set: Charset): number {
  return (set.lower ? 26 : 0) + (set.upper ? 26 : 0) + (set.digit ? 10 : 0) + (set.symbol ? 33 : 0);
}

/** log10 of the combinations of this length over this alphabet: what a blind search covers, whatever the password really is. */
export function theoreticalCombinationsLog10(length: number, pool: number): number {
  return pool > 0 && length > 0 ? length * Math.log10(pool) : 0;
}
