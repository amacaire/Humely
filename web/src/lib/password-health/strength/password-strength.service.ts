import type { PasswordCharacteristic, PasswordStrength, PasswordStrengthLevel } from './password-strength.types';
import { STRENGTH_ORDER } from './password-strength.types';

const LEVELS: PasswordStrengthLevel[] = ['VERY_WEAK', 'WEAK', 'FAIR', 'STRONG', 'VERY_STRONG'];
// zxcvbn works on at most this many characters (longer input only costs time).
export const MAX_ANALYSED_LENGTH = 128;

export type Zxcvbn = (password: string) => { score: 0 | 1 | 2 | 3 | 4; guessesLog10: number; crackTimes: { offlineSlowHashingXPerSecond: { display: string } }; sequence: { pattern: string; dictionaryName?: string; l33t?: boolean; reversed?: boolean; i?: number; j?: number }[] };
/** What the engine found, reduced to what the course's password simulator needs (no token of the password is kept). */
/** `start`/`end` are positions in the password (never its characters). */
export type PasswordMatch = { pattern: string; dictionaryName?: string; l33t?: boolean; reversed?: boolean; start?: number; end?: number };
export type PasswordEstimate = { guessesLog10: number; matches: PasswordMatch[] };
export type StrengthProfile = 'full' | 'lite' | 'interactive';
// `lite` keeps the most common passwords and words only (small enough for a landing page); `full` adds names and Wikipedia lists.
// `interactive` is `full` with the l33t exploration capped (public password tester, recomputed as the visitor types): zxcvbn-ts tries up to 100
// substitution combinations by default, which costs up to ~1.2 s on a 16-character string of symbols; 12 brings the worst case near 150 ms with
// the same level, estimate and findings on the reference set (P@ssw0rd2026!, Tr0ub4dour&3, S0leil!2026…). The product's own measurements keep the default.
const LITE_DICTIONARIES = new Set(['passwords-common', 'commonWords-fr', 'commonWords-en']);
const engines: Partial<Record<StrengthProfile, Promise<Zxcvbn>>> = {};
export const INTERACTIVE_L33T_MAX = 12;

/** Loads zxcvbn-ts and its dictionaries once, only when needed (keeps them out of every other page's bundle). */
export function loadEngine(profile: StrengthProfile): Promise<Zxcvbn> {
  engines[profile] ??= (async () => {
    const [core, common, fr, en] = await Promise.all([
      import('@zxcvbn-ts/core'),
      import('@zxcvbn-ts/language-common'),
      import('@zxcvbn-ts/language-fr'),
      import('@zxcvbn-ts/language-en'),
    ]);
    const factory = new core.ZxcvbnFactory({
      translations: en.translations,
      graphs: common.adjacencyGraphs,
      dictionary: Object.fromEntries(Object.entries({ ...common.dictionary, ...fr.dictionary, ...en.dictionary }).filter(([name]) => profile !== 'lite' || LITE_DICTIONARIES.has(name))),
      ...(profile === 'interactive' ? { l33tMaxSubstitutions: INTERACTIVE_L33T_MAX } : {}),
    });
    return ((password: string) => factory.check(password)) as unknown as Zxcvbn;
  })();
  return engines[profile]!;
}

/** Length is a policy floor, on top of (never instead of) the probabilistic estimate. */
export function capByLength(level: PasswordStrengthLevel, length: number): PasswordStrengthLevel {
  const cap: PasswordStrengthLevel = length < 8 ? 'VERY_WEAK' : length < 12 ? 'FAIR' : 'VERY_STRONG';
  return STRENGTH_ORDER.indexOf(level) > STRENGTH_ORDER.indexOf(cap) ? cap : level;
}

export function lengthCharacteristic(length: number): PasswordCharacteristic {
  return length < 8 ? 'TOO_SHORT' : length < 12 ? 'SHORT' : length < 16 ? 'LONG_ENOUGH' : 'VERY_LONG';
}

/** Local strength estimation (zxcvbn-ts). The password is read, never stored, and nothing here does any I/O. */
export async function analyzeStrength(password: string, profile: StrengthProfile = 'full'): Promise<PasswordStrength> {
  const zxcvbn = await loadEngine(profile);
  const result = zxcvbn(password.slice(0, MAX_ANALYSED_LENGTH));
  const characteristics = new Set<PasswordCharacteristic>([lengthCharacteristic(password.length)]);
  for (const m of result.sequence) {
    if (m.pattern === 'repeat') characteristics.add('REPEATED_PATTERN');
    else if (m.pattern === 'sequence') characteristics.add('SEQUENCE');
    else if (m.pattern === 'spatial') characteristics.add('KEYBOARD_PATTERN');
    else if (m.pattern === 'date') characteristics.add('DATE_PATTERN');
    else if (m.pattern === 'dictionary') characteristics.add((m.dictionaryName ?? '').startsWith('passwords') ? 'COMMON_PASSWORD' : 'COMMON_WORD');
  }
  const level = capByLength(LEVELS[result.score], password.length);
  return { level, score: result.score, crackTimeDisplay: result.crackTimes.offlineSlowHashingXPerSecond.display, characteristics: [...characteristics] };
}

/** The raw zxcvbn-ts estimate (log10 of the guesses before discovery, and the patterns found). Same engine and same guarantees as above: local, no I/O. */
export async function estimatePassword(password: string, profile: StrengthProfile = 'full'): Promise<PasswordEstimate> {
  const zxcvbn = await loadEngine(profile);
  return toEstimate(zxcvbn(password.slice(0, MAX_ANALYSED_LENGTH)));
}

export function toEstimate(result: ReturnType<Zxcvbn>): PasswordEstimate {
  return { guessesLog10: result.guessesLog10, matches: result.sequence.map(({ pattern, dictionaryName, l33t, reversed, i, j }) => ({ pattern, dictionaryName, l33t, reversed, start: i, end: j })) };
}
