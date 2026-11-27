import { describe, expect, it } from 'vitest';
import type { Advice, Findings } from '../../../lib/password-simulator/analysis';
import { BREACH_ADVICE, GOOD_PRACTICES, LEVEL_SENTENCE, LEVEL_STYLE, adviceList, compositionShares, weaknessesOf } from './explain';

const none: Findings = { sequence: false, repeat: false, keyboard: false, date: false, commonPassword: false, dictionaryWord: false, personalName: false, substitution: false, knownExpression: false, passphraseWords: null };
const comp = (lowercase: number, uppercase: number, digits: number, symbols: number) => ({ length: lowercase + uppercase + digits + symbols, lowercase, uppercase, digits, symbols, unique: 1 });

describe('the five levels', () => {
  it('have a colour, a sentence, and nothing missing', () => {
    expect(Object.keys(LEVEL_STYLE)).toEqual(['VERY_WEAK', 'WEAK', 'FAIR', 'STRONG', 'VERY_STRONG']);
    expect(Object.keys(LEVEL_SENTENCE)).toHaveLength(5);
    expect(LEVEL_STYLE.VERY_WEAK.bar).toContain('red');
    expect(LEVEL_STYLE.WEAK.bar).toContain('orange');
    expect(LEVEL_STYLE.FAIR.bar).toContain('amber');
    expect(LEVEL_STYLE.STRONG.bar).toContain('green');
    expect(LEVEL_STYLE.VERY_STRONG.bar).not.toBe(LEVEL_STYLE.STRONG.bar);
  });
});

describe('weaknesses', () => {
  it('says what was found, why it is a risk and what to do, for every finding', () => {
    const all: Findings = { ...none, sequence: true, repeat: true, keyboard: true, date: true, commonPassword: true, dictionaryWord: true, personalName: true, substitution: true, knownExpression: true };
    const w = weaknessesOf(all, 8);
    expect(w.map((x) => x.id)).toEqual(['common', 'expression', 'length', 'sequence', 'keyboard', 'repeat', 'date', 'dictionary', 'name', 'substitution']);
    for (const x of w) { expect(x.detected.length).toBeGreaterThan(10); expect(x.why.length).toBeGreaterThan(10); expect(x.fix.length).toBeGreaterThan(10); }
  });
  it('flags a short password only when something was typed, and never a long one', () => {
    expect(weaknessesOf(none, 0)).toEqual([]);
    expect(weaknessesOf(none, 5).map((x) => x.id)).toEqual(['length']);
    expect(weaknessesOf(none, 12)).toEqual([]);
  });
  it('does not blame a passphrase for being made of words', () => {
    expect(weaknessesOf({ ...none, dictionaryWord: true, passphraseWords: 5 }, 30)).toEqual([]);
    expect(weaknessesOf({ ...none, dictionaryWord: true, passphraseWords: 2 }, 14).map((x) => x.id)).toEqual(['dictionary']);
  });
  it('never claims to know the visitor: dates and names are « patterns », not facts about them', () => {
    const w = weaknessesOf({ ...none, date: true, personalName: true }, 20);
    expect(w.find((x) => x.id === 'date')?.why).toContain('ne sait pas');
    expect(w.find((x) => x.id === 'name')?.why).toContain('ne connaît pas');
  });
});

describe('advice', () => {
  const tips: Advice[] = [{ id: 'a', tone: 'tip', title: 'a', text: 'a' }, { id: 'b', tone: 'tip', title: 'b', text: 'b' }];
  it('puts « replace it everywhere » first for a leaked password, and never suggests touching it up', () => {
    expect(adviceList(tips, true)[0]).toBe(BREACH_ADVICE);
    expect(BREACH_ADVICE.text).toContain('ne vous contentez pas de modifier');
    expect(adviceList(tips, false)).toEqual(tips);
  });
  it('never shows more than five', () => {
    const many = Array.from({ length: 8 }, (_, i) => ({ id: String(i), tone: 'tip' as const, title: '', text: '' }));
    expect(adviceList(many, true)).toHaveLength(5);
  });
  it('lists the seven good practices of the brief', () => {
    expect(GOOD_PRACTICES.map((p) => p.id)).toEqual(['length', 'unpredictable', 'common', 'personal', 'unique', 'manager', 'mfa']);
  });
});

describe('composition shares', () => {
  it('add up to 100 for any password and to 0 for an empty field', () => {
    for (const c of [comp(7, 1, 4, 1), comp(1, 1, 1, 0), comp(10, 0, 0, 0), comp(3, 3, 3, 3), comp(33, 33, 33, 1)]) expect(compositionShares(c).reduce((a, s) => a + s.percent, 0)).toBe(100);
    expect(compositionShares(comp(0, 0, 0, 0)).every((s) => s.percent === 0)).toBe(true);
  });
  it('counts what is there', () => {
    expect(compositionShares(comp(6, 1, 4, 1)).map((s) => s.count)).toEqual([6, 1, 4, 1]);
  });
});
