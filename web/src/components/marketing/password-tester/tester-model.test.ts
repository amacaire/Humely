import { describe, expect, it } from 'vitest';
import { LEVEL_THRESHOLDS_LOG10, type Findings } from '../../../lib/password-simulator/analysis';
import { isCappedByLength, needlePercent, strengthsOf, timePercent, uncappedLevel, zoneBounds } from './tester-model';

const NONE: Findings = { sequence: false, repeat: false, keyboard: false, date: false, commonPassword: false, dictionaryWord: false, personalName: false, substitution: false, knownExpression: false, passphraseWords: null };

describe('strength ruler', () => {
  it('has five contiguous zones bounded by the engine thresholds', () => {
    const z = zoneBounds();
    expect(z).toHaveLength(5);
    z.slice(1).forEach(([lo], i) => expect(lo).toBe(z[i][1]));
    expect(z[1][0]).toBe(LEVEL_THRESHOLDS_LOG10[0]);
  });
  it('keeps the needle inside the zone of the level shown', () => {
    expect(needlePercent(2, 'VERY_WEAK')).toBeGreaterThanOrEqual(0);
    expect(needlePercent(2, 'VERY_WEAK')).toBeLessThanOrEqual(20);
    expect(needlePercent(10, 'FAIR')).toBeGreaterThanOrEqual(40);
    expect(needlePercent(10, 'FAIR')).toBeLessThanOrEqual(60);
    // A capped level: the estimate says « very strong », the level says « fair » → the needle stays at the top of « fair ».
    expect(needlePercent(25, 'FAIR')).toBe(60);
    expect(needlePercent(Infinity, 'VERY_STRONG')).toBe(100);
  });
  it('tells when the length floor lowered the level', () => {
    expect(uncappedLevel(25)).toBe('VERY_STRONG');
    expect(isCappedByLength({ guessesLog10: 25, level: 'FAIR' })).toBe(true);
    expect(isCappedByLength({ guessesLog10: 10, level: 'FAIR' })).toBe(false);
  });
});

describe('time ruler', () => {
  it('is monotonic and bounded', () => {
    expect(timePercent(-5)).toBe(0);
    expect(timePercent(100)).toBe(100);
    expect(timePercent(Infinity)).toBe(100);
    expect(timePercent(3)).toBeGreaterThan(timePercent(2));
  });
});

describe('strengths', () => {
  it('never counts the mix of character kinds as a strength', () => {
    const all = strengthsOf(NONE, 20).map((s) => s.text).join(' ');
    expect(all).not.toMatch(/majuscule|chiffre|symbole|caractère spécial/i);
  });
  it('lists nothing for an empty field', () => {
    expect(strengthsOf(NONE, 0)).toEqual([]);
  });
  it('does not call a dictionary word unpredictable, unless it is part of a passphrase', () => {
    expect(strengthsOf({ ...NONE, dictionaryWord: true }, 9).map((s) => s.id)).not.toContain('no-pattern');
    expect(strengthsOf({ ...NONE, dictionaryWord: true, passphraseWords: 4 }, 28).map((s) => s.id)).toEqual(expect.arrayContaining(['passphrase', 'no-pattern', 'long']));
  });
  it('does not praise a common password', () => {
    expect(strengthsOf({ ...NONE, commonPassword: true, sequence: true }, 6)).toEqual([]);
  });
});
