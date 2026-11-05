/**
 * Corrections applied on top of zxcvbn's estimate. Two of them lower it, where zxcvbn is too optimistic about what a real attacker tries:
 *
 *  1. Well-known expressions (proverbs, common phrases). zxcvbn knows words, names and keyboard patterns, but not quotations: a 35-character
 *     proverb looks to it like a random string. A short list of very common French and English expressions fixes the most telling cases;
 *     it cannot be exhaustive, and the simulator says so.
 *  2. Passphrases. zxcvbn only knows the words of its dictionaries, so four unusual-but-ordinary words (« Guitare-Nuage-Café-Bateau ») look
 *     like noise to it, and worth 10^19. An attacker who knows people build passphrases draws words from a vocabulary instead. Modelling that
 *     (a vocabulary of PASSPHRASE_VOCABULARY common words per word) gives the figure that is honest for a passphrase.
 *
 * A third one goes the other way, because zxcvbn is too pessimistic about what it cannot explain: a stretch of characters with no recognisable
 * pattern is priced by zxcvbn as 10 possibilities per character, whatever the characters are (14 random characters = 10^14, while 95^14 = 10^27.7
 * really have to be tried). `blindSearchExtraLog10` re-prices such a stretch over the alphabet it actually uses. The final estimate is never
 * above the number of combinations of the password's own alphabet and length.
 *
 * Pure functions, no I/O, nothing keeps the password.
 */

import type { PasswordEstimate } from '../password-health/strength/password-strength.service';
import { charsetOf, poolSizeOf, theoreticalCombinationsLog10 } from './charset';

/** The vocabulary size assumed for one word of a passphrase: the common words of a language, not the whole dictionary. */
export const PASSPHRASE_VOCABULARY = 20_000;

/** Expressions that everyone knows, as they would be typed. Matching ignores case, accents, spaces and punctuation. */
export const KNOWN_EXPRESSIONS: readonly string[] = [
  'petit à petit l’oiseau fait son nid',
  'qui sème le vent récolte la tempête',
  'l’habit ne fait pas le moine',
  'pierre qui roule n’amasse pas mousse',
  'chat échaudé craint l’eau froide',
  'tout est bien qui finit bien',
  'mieux vaut tard que jamais',
  'la nuit porte conseil',
  'il n’y a pas de fumée sans feu',
  'aide-toi le ciel t’aidera',
  'rien ne sert de courir il faut partir à point',
  'l’union fait la force',
  'qui va à la chasse perd sa place',
  'on n’est jamais mieux servi que par soi-même',
  'les petits ruisseaux font les grandes rivières',
  'liberté égalité fraternité',
  'vive la france',
  'allez les bleus',
  'je ne regrette rien',
  'je t’aime',
  'bonjour tout le monde',
  'aujourd’hui il fait beau',
  'mon petit chat',
  'ma petite famille',
  'à bon entendeur salut',
  'métro boulot dodo',
  'mot de passe',
  'to be or not to be',
  'the quick brown fox jumps over the lazy dog',
  'correct horse battery staple',
  'let it be',
  'i love you',
  'open sesame',
  'may the force be with you',
  'hello world',
];

/** Lower case, no accent, only letters and digits: what is compared, so « Qui-sème le_vent » equals « quisemelevent ». */
export function normalizeForMatch(text: string): string {
  return text.normalize('NFD').replace(/\p{M}/gu, '').toLowerCase().replace(/[^a-z0-9]/g, '');
}

const NORMALIZED_EXPRESSIONS = KNOWN_EXPRESSIONS.map(normalizeForMatch);
/** A known expression only counts when it makes up most of the password: a proverb with « 1 » after it is still the proverb. */
const EXPRESSION_SHARE = 0.7;
/** A well-known expression is tried early by any attacker: a few million guesses, whatever its length. */
export const KNOWN_EXPRESSION_GUESSES_LOG10 = 6.5;

/** The well-known expression the password is made of, or null. Returns its index in the list, never the password. */
export function findKnownExpression(password: string): number | null {
  const normalized = normalizeForMatch(password);
  if (normalized.length < 6) return null;
  const index = NORMALIZED_EXPRESSIONS.findIndex((e) => e.length >= 6 && normalized.includes(e) && e.length >= EXPRESSION_SHARE * normalized.length);
  return index === -1 ? null : index;
}

export type PassphraseShape = {
  /** Alphabetic tokens of at least 3 letters (the words that are drawn from the vocabulary). */
  words: number;
  /** Other alphabetic tokens (initials, particles): counted as a small extra choice. */
  shortTokens: number;
  /** Digits in the numeric tokens. */
  digits: number;
  /** log10 of the guesses a vocabulary-based attacker needs. */
  guessesLog10: number;
};

/**
 * Splits a password the way a passphrase is written — words separated by a space, a dash, an underscore, a dot… or run together with a capital
 * letter at the start of each (CorrectHorseBattery) — and, when it really is a sequence of words, estimates the effort of an attacker who draws
 * each word from a common vocabulary. Null when it is not shaped like that (a single token, or anything with other symbols mixed in).
 */
export function passphraseShape(password: string): PassphraseShape | null {
  const spaced = password.trim().split(/[\s\-_.,;:+/]+/).filter(Boolean);
  const trimmed = password.trim();
  const tokens = spaced.length > 1 ? spaced : (trimmed.match(/\p{Lu}?\p{Ll}+|\p{Lu}+(?!\p{Ll})|\d+/gu) ?? []);
  if (tokens.length < 2) return null;
  // Run-together words: every character must belong to a word or a number, or it is not a passphrase (a stray symbol is extra choice we do not model).
  if (spaced.length <= 1 && tokens.join('').length !== trimmed.length) return null;
  let words = 0, shortTokens = 0, digits = 0;
  for (const token of tokens) {
    if (/^\p{L}+$/u.test(token)) {
      if ([...token].length >= 3) words += 1; else shortTokens += 1;
    } else if (/^\d+$/.test(token)) digits += token.length;
    else return null;
  }
  if (words < 2) return null;
  const separators = spaced.length > 1 ? 10 : 1;
  const guessesLog10 = words * Math.log10(PASSPHRASE_VOCABULARY) + shortTokens * 3 + digits + Math.log10(separators);
  return { words, shortTokens, digits, guessesLog10 };
}

/** A stretch of this many characters or more, with nothing recognisable in it, can only be found by trying combinations (a short tail such as « 2026! » is a habit, not noise). */
export const MIN_BLIND_RUN = 6;

/**
 * How much (log10) to add to zxcvbn's estimate for the stretches it prices at 10 possibilities per character, once priced over their real
 * alphabet instead. A run of digits only has 10 possibilities per character already, so it adds nothing.
 */
export function blindSearchExtraLog10(password: string, matches: PasswordEstimate['matches']): number {
  let extra = 0;
  for (const m of matches) {
    if (m.pattern !== 'bruteforce' || m.start === undefined || m.end === undefined) continue;
    const segment = password.slice(m.start, m.end + 1);
    const length = [...segment].length;
    if (length < MIN_BLIND_RUN) continue;
    const pool = poolSizeOf(charsetOf(segment));
    if (pool > 10) extra += length * (Math.log10(pool) - 1);
  }
  return extra;
}

export type AdjustedEstimate = {
  guessesLog10: number;
  /** The password is built from a well-known expression. */
  knownExpression: boolean;
  /** Set when the password is a sequence of words: how many. */
  passphraseWords: number | null;
};

/** zxcvbn's estimate, corrected to what a real attacker would need: raised for unexplained stretches, lowered for known expressions and passphrases. */
export function adjustEstimate(password: string, estimate: PasswordEstimate): AdjustedEstimate {
  const length = [...password].length;
  let guessesLog10 = estimate.guessesLog10 + blindSearchExtraLog10(password, estimate.matches);
  // A blind search over the password's own alphabet is the most that could ever be needed.
  if (length > 0) guessesLog10 = Math.min(guessesLog10, theoreticalCombinationsLog10(length, poolSizeOf(charsetOf(password))));
  const knownExpression = findKnownExpression(password) !== null;
  if (knownExpression) guessesLog10 = Math.min(guessesLog10, KNOWN_EXPRESSION_GUESSES_LOG10);
  const shape = passphraseShape(password);
  if (shape) guessesLog10 = Math.min(guessesLog10, shape.guessesLog10);
  return { guessesLog10, knownExpression, passphraseWords: shape ? shape.words : null };
}
