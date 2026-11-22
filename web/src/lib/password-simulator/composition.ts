/**
 * What a password is made of, counted per Unicode character (a code point, as the NIST counts them: an emoji is one character, not two).
 * This is information, never a score: a long, unpredictable passphrase can lack a capital or a symbol and still be strong, and a password that
 * has one of each kind can be among the first an attacker tries. Pure, no I/O, no piece of the password is returned.
 */
export type Composition = {
  length: number;
  uppercase: number;
  lowercase: number;
  digits: number;
  /** Everything that is neither a cased letter nor a digit: punctuation, spaces, emoji, and letters of scripts without case. */
  symbols: number;
  unique: number;
};

/** The same text always counts the same way, whether an accent was typed as one character or as a letter plus a combining mark. */
export const normalizeForAnalysis = (password: string) => password.normalize('NFC');

export function compositionOf(password: string): Composition {
  const chars = [...normalizeForAnalysis(password)];
  let uppercase = 0, lowercase = 0, digits = 0;
  for (const char of chars) {
    if (/\p{Lu}/u.test(char)) uppercase += 1;
    else if (/\p{Ll}/u.test(char)) lowercase += 1;
    else if (/\p{Nd}/u.test(char)) digits += 1;
  }
  return { length: chars.length, uppercase, lowercase, digits, symbols: chars.length - uppercase - lowercase - digits, unique: new Set(chars).size };
}
