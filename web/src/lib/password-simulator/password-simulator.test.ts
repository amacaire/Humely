import { beforeAll, describe, expect, it, vi } from 'vitest';
import { loadEngine, toEstimate, type PasswordEstimate } from '../password-health/strength/password-strength.service';
import { adviceFor, analyzePassword, bitsOf, charsetOf, levelOf, poolSizeOf, theoreticalCombinationsLog10 } from './analysis';
import { GENERATED_LENGTH, MAX_GENERATED_LENGTH, MIN_GENERATED_LENGTH, generatePassword } from './generator';
import { adjustEstimate, blindSearchExtraLog10, findKnownExpression, passphraseShape, PASSPHRASE_VOCABULARY } from './models';
import { ATTACK_SCENARIOS, crackSecondsLog10, formatDuration, formatMagnitude, riskOf, scenarioResults } from './time';

const YEAR_LOG = Math.log10(31_557_600);
const est = (guessesLog10: number, matches: PasswordEstimate['matches'] = []): PasswordEstimate => ({ guessesLog10, matches });
// The real engine, so the sample passwords of the brief are judged by what the learner will actually see.
const engine = loadEngine('full');
// The dictionaries take a few seconds to load the first time.
beforeAll(async () => { await engine; }, 60_000);
const analyse = async (password: string) => analyzePassword(password, toEstimate((await engine)(password)));

describe('time per scenario', () => {
  it('divides the guesses by the speed, in log10', () => {
    expect(crackSecondsLog10(10, 1e4)).toBeCloseTo(6);
    expect(crackSecondsLog10(0, 1e10)).toBeCloseTo(-10);
  });
  it('never overflows on an enormous estimate', () => {
    expect(Number.isFinite(crackSecondsLog10(Infinity, 1e4))).toBe(true);
    expect(formatDuration(crackSecondsLog10(Infinity, 1e4)).band).toBe('astronomical');
  });
  it('orders the scenarios online > slow hash > fast hash for any password', () => {
    for (const g of [2, 8, 14, 22]) {
      const [online, fast, slow] = scenarioResults(g).map((r) => r.secondsLog10);
      expect(online).toBeGreaterThan(slow);
      expect(slow).toBeGreaterThan(fast);
    }
  });
  it('uses the speeds of the hypotheses, which are the only place they are written', () => {
    expect(ATTACK_SCENARIOS.map((s) => s.id)).toEqual(['online', 'offline-fast', 'offline-slow']);
    const [custom] = scenarioResults(6, [{ ...ATTACK_SCENARIOS[1], guessesPerSecond: 1e6 }]);
    expect(custom.secondsLog10).toBeCloseTo(0);
  });
});

describe('wording of a time', () => {
  const at = (seconds: number) => formatDuration(Math.log10(seconds));
  it('names every band, with an order of magnitude and never a raw number of seconds', () => {
    expect(at(0.2)).toMatchObject({ band: 'instant', label: 'Instantanément' });
    expect(at(12)).toMatchObject({ band: 'seconds', label: 'Quelques secondes', detail: 'environ 12 secondes' });
    expect(at(14 * 60)).toMatchObject({ band: 'minutes', detail: 'environ 14 minutes' });
    expect(at(5 * 3600)).toMatchObject({ band: 'hours', detail: 'environ 5 heures' });
    expect(at(3 * 86_400)).toMatchObject({ band: 'days', detail: 'environ 3 jours' });
    expect(at(90 * 86_400)).toMatchObject({ band: 'months', detail: 'environ 3 mois' });
    expect(at(12 * 31_557_600)).toMatchObject({ band: 'years', label: 'Plusieurs années', detail: 'environ 12 ans' });
    expect(at(450 * 31_557_600)).toMatchObject({ band: 'centuries', label: 'Des siècles' });
    expect(at(5_000 * 31_557_600)).toMatchObject({ band: 'millennia', label: 'Des milliers d’années' });
    expect(at(3e6 * 31_557_600)).toMatchObject({ band: 'millions', label: 'Des millions d’années', detail: 'environ 3 millions d’années' });
    expect(at(2e9 * 31_557_600)).toMatchObject({ band: 'billions', label: 'Des milliards d’années' });
    expect(at(1e12 * 31_557_600)).toMatchObject({ band: 'astronomical', label: 'Temps astronomique' });
  });
  it('uses the singular for one unit', () => {
    expect(at(86_400 * 1.2).detail).toBe('environ 1,2 jour');
  });
  it('rates the risk by how long the attacker needs', () => {
    expect(riskOf(Math.log10(3600))).toBe('critical');
    expect(riskOf(Math.log10(10 * 86_400))).toBe('high');
    expect(riskOf(YEAR_LOG + 1)).toBe('moderate');
    expect(riskOf(YEAR_LOG + 3)).toBe('low');
  });
  it('writes large counts with a power of ten', () => {
    expect(formatMagnitude(3).replace(/\s/g, ' ')).toBe('1 000');
    expect(formatMagnitude(21.8)).toBe('6,3 × 10²¹');
  });
});

describe('the figures that must not be mixed up', () => {
  it('finds the alphabet size and the theoretical combinations of the characters used', () => {
    expect(charsetOf('abcDEF12!')).toEqual({ lower: true, upper: true, digit: true, symbol: true });
    expect(poolSizeOf(charsetOf('abc'))).toBe(26);
    expect(poolSizeOf(charsetOf('Ab1!'))).toBe(95);
    expect(theoreticalCombinationsLog10(10, 10)).toBeCloseTo(10);
    expect(theoreticalCombinationsLog10(0, 26)).toBe(0);
  });
  it('gives two passwords of the same length and alphabet the same theoretical count but not the same guesses', () => {
    const a = analyzePassword('Password123', est(1.2, [{ pattern: 'dictionary', dictionaryName: 'passwords-common' }]));
    const b = analyzePassword('Xk3Pq9Lm7Zr', est(18));
    expect(a.theoreticalLog10).toBeCloseTo(b.theoreticalLog10);
    expect(a.guessesLog10).toBeLessThan(b.guessesLog10);
    expect(a.level).not.toBe(b.level);
  });
  it('converts guesses to bits', () => { expect(bitsOf(3)).toBeCloseTo(9.97, 1); });
});

describe('strength level', () => {
  it('follows the estimate, with the product-wide length floor', () => {
    expect(levelOf(2, 6)).toBe('VERY_WEAK');
    expect(levelOf(6, 12)).toBe('WEAK');
    expect(levelOf(10, 14)).toBe('FAIR');
    expect(levelOf(14, 14)).toBe('STRONG');
    expect(levelOf(20, 20)).toBe('VERY_STRONG');
    expect(levelOf(17, 20)).toBe('STRONG');
    expect(levelOf(20, 6)).toBe('VERY_WEAK');
    expect(levelOf(20, 10)).toBe('FAIR');
  });
});

describe('corrections to the estimate', () => {
  it('recognises a well-known expression whatever the spelling, and not a lookalike', () => {
    expect(findKnownExpression('Qui-sème-le-vent-récolte-la-tempête')).not.toBeNull();
    expect(findKnownExpression('petit a petit l oiseau fait son nid')).not.toBeNull();
    expect(findKnownExpression('Petit-à-petit-l’oiseau-fait-son-nid1')).not.toBeNull();
    expect(findKnownExpression('Lampe-Biscotte-Falaise-Tambour')).toBeNull();
    expect(findKnownExpression('abc')).toBeNull();
  });
  it('treats a quotation hidden in a longer secret as unknown', () => {
    expect(findKnownExpression('mot de passe ' + 'Zq8!vK2#nR5@xL9$tB4&')).toBeNull();
  });
  it('models a passphrase on a vocabulary of words', () => {
    expect(passphraseShape('Lampe-Biscotte-Falaise-Tambour')?.words).toBe(4);
    expect(passphraseShape('LampeBiscotteFalaiseTambour')?.words).toBe(4);
    expect(passphraseShape('lampe biscotte falaise')?.words).toBe(3);
    expect(passphraseShape('Lampe-Biscotte-Falaise-Tambour')?.guessesLog10).toBeCloseTo(4 * Math.log10(PASSPHRASE_VOCABULARY) + 1);
    expect(passphraseShape('Bonjour2026!')).toBeNull();
    expect(passphraseShape('V7#mQ9!pL2@xR8')).toBeNull();
    expect(passphraseShape('azerty123')).toBeNull();
  });
  it('only ever lowers the estimate', () => {
    expect(adjustEstimate('Lampe-Biscotte-Falaise-Tambour', est(30)).guessesLog10).toBeLessThan(30);
    expect(adjustEstimate('Lampe-Biscotte-Falaise-Tambour', est(5)).guessesLog10).toBe(5);
    expect(adjustEstimate('Qui-sème-le-vent-récolte-la-tempête', est(28)).guessesLog10).toBeLessThan(10);
  });
});

describe('stretches with no pattern are priced over their real alphabet', () => {
  const run = (start: number, end: number) => [{ pattern: 'bruteforce', start, end }];
  it('re-prices 14 random characters as 95^14, not as the 10^14 zxcvbn gives them', () => {
    expect(blindSearchExtraLog10('V7#mQ9!pL2@xR8', run(0, 13))).toBeCloseTo(14 * (Math.log10(95) - 1));
    expect(adjustEstimate('V7#mQ9!pL2@xR8', est(14, run(0, 13))).guessesLog10).toBeCloseTo(14 * Math.log10(95));
  });
  it('leaves a short habitual tail alone (a year and a symbol after a word)', () => {
    expect(blindSearchExtraLog10('Bonjour2026!', run(7, 11))).toBe(0);
  });
  it('leaves a run of digits alone: 10 possibilities per digit is already right', () => {
    expect(blindSearchExtraLog10('48291736485', run(0, 10))).toBe(0);
  });
  it('prices a run over the characters it really uses', () => {
    expect(blindSearchExtraLog10('qzjwkxpv', run(0, 7))).toBeCloseTo(8 * (Math.log10(26) - 1));
  });
  it('only counts the unexplained stretches, not the words around them', () => {
    const matches = [{ pattern: 'bruteforce', start: 0, end: 7 }, { pattern: 'dictionary', start: 8, end: 15 }, { pattern: 'bruteforce', start: 16, end: 17 }];
    expect(blindSearchExtraLog10('Zq8!vK2#Marmotte-9', matches)).toBeCloseTo(8 * (Math.log10(95) - 1));
  });
  it('never goes above the combinations of the password’s own alphabet', () => {
    expect(adjustEstimate('abcdefgh', est(30, run(0, 7))).guessesLog10).toBeCloseTo(8 * Math.log10(26));
  });
  it('is never applied without positions to go on', () => {
    expect(blindSearchExtraLog10('V7#mQ9!pL2@xR8', [{ pattern: 'bruteforce' }])).toBe(0);
  });
});

describe('the passwords of the brief, with the real engine', () => {
  it('123456 is very weak and falls at once, even through a slow protection', async () => {
    const a = await analyse('123456');
    expect(a.level).toBe('VERY_WEAK');
    expect(a.scenarios[1].duration.band).toBe('instant');
    expect(a.scenarios[2].duration.band).toBe('instant');
    expect(a.findings.commonPassword).toBe(true);
  });
  it('azerty123 is predictable (keyboard and common password) and weak', async () => {
    const a = await analyse('azerty123');
    expect(['VERY_WEAK', 'WEAK']).toContain(a.level);
    expect(a.criteria.find((c) => c.id === 'common')?.ok).toBe(false);
    expect(a.scenarios[2].risk).toBe('critical');
  });
  it('Bonjour2026! has every kind of character yet stays weak: a word, a year, a symbol', async () => {
    const a = await analyse('Bonjour2026!');
    expect(Object.values(a.charset).every(Boolean)).toBe(true);
    expect(['WEAK', 'FAIR']).toContain(a.level);
    expect(a.scenarios[1].risk).toBe('critical');
    expect(a.advice.map((x) => x.id)).toContain('dictionary');
  });
  it('V7#mQ9!pL2@xR8 is very strong: 14 characters of 95, with nothing to guess from', async () => {
    const a = await analyse('V7#mQ9!pL2@xR8');
    expect(a.level).toBe('VERY_STRONG');
    expect(a.guessesLog10).toBeCloseTo(a.theoreticalLog10, 0);
    // Out of reach online and offline through a slow protection; against the fast one, hundreds of millions of years — never hours.
    expect(['millions', 'billions', 'astronomical']).toContain(a.scenarios[1].duration.band);
    expect(a.scenarios[0].duration.band).toBe('astronomical');
    expect(a.scenarios[2].duration.band).toBe('astronomical');
    expect(a.findings.dictionaryWord || a.findings.sequence || a.findings.commonPassword).toBe(false);
  });
  it('a long passphrase of unrelated words is very strong, without any symbol', async () => {
    const a = await analyse('Cactus-Parapluie-Montagne-Sifflet-Brioche');
    expect(a.level).toBe('VERY_STRONG');
    expect(a.findings.passphraseWords).toBe(5);
    expect(a.advice.map((x) => x.id)).not.toContain('dictionary');
    // The words themselves are not a flaw in a passphrase: no red cross on "predictable patterns".
    expect(a.criteria.find((c) => c.id === 'predictable')?.ok).toBe(true);
  });
  it('still flags a lone dictionary word with a year as predictable', async () => {
    expect((await analyse('Bonjour2026!')).criteria.find((c) => c.id === 'predictable')?.ok).toBe(false);
  });
  it('four unrelated words are strong, and a fifth makes them very strong', async () => {
    const a = await analyse('Lampe-Biscotte-Falaise-Tambour');
    expect(a.level).toBe('STRONG');
    expect((await analyse('Lampe-Biscotte-Falaise-Tambour-Cabane')).level).toBe('VERY_STRONG');
    expect(a.advice.map((x) => x.id)).toContain('add-word');
    expect(['months', 'years', 'centuries', 'millennia', 'millions', 'billions', 'astronomical']).toContain(a.scenarios[1].duration.band);
  });
  it('a famous proverb is not strong, however long', async () => {
    const a = await analyse('Qui-sème-le-vent-récolte-la-tempête');
    expect(['VERY_WEAK', 'WEAK']).toContain(a.level);
    expect(a.findings.knownExpression).toBe(true);
  });
  it('detects sequences and repetitions', async () => {
    expect((await analyse('abcdefgh1234')).findings.sequence).toBe(true);
    expect((await analyse('aaaaaaaaaaaa')).findings.repeat).toBe(true);
  });
  it('detects the classic substitutions', async () => {
    expect((await analyse('P@ssw0rd')).findings.substitution).toBe(true);
  });
});

describe('advice', () => {
  it('says nothing for an empty field', () => { expect(adviceFor(analyzePassword('', est(0)).findings, 0, 'VERY_WEAK')).toEqual([]); });
  it('asks to lengthen a short password and always ends with the password manager', () => {
    const a = analyzePassword('abc', est(1));
    expect(a.advice[0].id).toBe('length');
    expect(a.advice.at(-1)?.id).toBe('manager');
    expect(a.advice.length).toBeLessThanOrEqual(5);
  });
  it('congratulates a strong one but still warns against reuse', () => {
    const a = analyzePassword('Zq8!vK2#nR5@xL9$tB4&', est(30));
    expect(a.advice.map((x) => x.id)).toEqual(['good', 'manager']);
  });
  it('suggests one more word to a four-word passphrase that is not yet beyond reach', () => {
    const f = analyzePassword('Lampe-Biscotte-Falaise-Tambour', est(14)).findings;
    expect(adviceFor(f, 30, 'STRONG').map((x) => x.id)).toContain('add-word');
  });
  it('never repeats a piece of the password in what it says', () => {
    const secret = 'Zorglub-Tr0mbone-9981';
    const a = analyzePassword(secret, est(9, [{ pattern: 'dictionary', dictionaryName: 'commonWords-fr' }]));
    expect(JSON.stringify([a.criteria, a.advice])).not.toContain('Zorglub');
    expect(JSON.stringify([a.criteria, a.advice])).not.toContain('9981');
  });
});

describe('random password', () => {
  it('has the requested length and one character of each kind, every time', () => {
    for (let i = 0; i < 200; i++) {
      const p = generatePassword();
      expect(p).toHaveLength(GENERATED_LENGTH);
      expect(p).toMatch(/[a-z]/);
      expect(p).toMatch(/[A-Z]/);
      expect(p).toMatch(/\d/);
      expect(p).toMatch(/[^A-Za-z0-9]/);
    }
  });
  it('uses only the kinds that were chosen, and at least one of each', () => {
    for (let i = 0; i < 100; i++) {
      const p = generatePassword(12, undefined, { lower: true, upper: false, digits: true, symbols: false });
      expect(p).toHaveLength(12);
      expect(p).toMatch(/^[a-z0-9]+$/);
      expect(p).toMatch(/[a-z]/);
      expect(p).toMatch(/\d/);
    }
    expect(generatePassword(10, undefined, { lower: false, upper: false, digits: true, symbols: false })).toMatch(/^\d{10}$/);
  });
  it('falls back to every kind when none is chosen, and covers the whole length range', () => {
    expect(generatePassword(16, undefined, { lower: false, upper: false, digits: false, symbols: false })).toMatch(/[a-z]/);
    for (const length of [MIN_GENERATED_LENGTH, MAX_GENERATED_LENGTH]) expect(generatePassword(length)).toHaveLength(length);
  });
  it('never draws from Math.random', () => {
    const spy = vi.spyOn(Math, 'random');
    generatePassword(20);
    expect(spy).not.toHaveBeenCalled();
    spy.mockRestore();
  });
  it('differs from one call to the next', () => {
    expect(new Set(Array.from({ length: 50 }, () => generatePassword())).size).toBe(50);
  });
  it('rejects the values that would bias the draw', () => {
    // 0xFFFFFFFF is above the largest multiple of 26: it must be skipped, not wrapped around.
    const values = [0xffffffff, 0xffffffff, 5, 0, 1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12, 13, 14, 15, 16, 17, 18, 19, 20, 21, 22, 23, 24, 25];
    let i = 0;
    const p = generatePassword(8, (buffer) => { buffer[0] = values[i++ % values.length]; });
    expect(p).toHaveLength(8);
  });
});
