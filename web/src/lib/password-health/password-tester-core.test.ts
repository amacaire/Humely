import { createHash } from 'node:crypto';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { BREACH_DEBOUNCE_MS, BreachChecker, type BreachState } from './breach-checker';
import { sha1Fallback } from './hashing/sha1-fallback';
import { sha1Hex } from './hashing/sha1.service';
import { HibpError } from './hibp/hibp-password.types';
import { charsetOf, poolSizeOf } from '../password-simulator/charset';
import { compositionOf, normalizeForAnalysis } from '../password-simulator/composition';

const hex = (bytes: Uint8Array) => [...bytes].map((b) => b.toString(16).padStart(2, '0')).join('').toUpperCase();

describe('SHA-1 without Web Crypto', () => {
  it('matches the published test vectors', () => {
    const enc = new TextEncoder();
    expect(hex(sha1Fallback(enc.encode('')))).toBe('DA39A3EE5E6B4B0D3255BFEF95601890AFD80709');
    expect(hex(sha1Fallback(enc.encode('abc')))).toBe('A9993E364706816ABA3E25717850C26C9CD0D89D');
    expect(hex(sha1Fallback(enc.encode('password')))).toBe('5BAA61E4C9B93F3F0682250B6CF8331B7EE68FD8');
  });
  it('matches node:crypto for every length around the block boundaries, with non-ASCII bytes', () => {
    const enc = new TextEncoder();
    for (let n = 0; n <= 200; n++) {
      const text = 'é漢😀x'.repeat(n).slice(0, n);
      const bytes = enc.encode(text);
      expect(hex(sha1Fallback(bytes)), `length ${n}`).toBe(createHash('sha1').update(bytes).digest('hex').toUpperCase());
    }
  });
  it('is used by sha1Hex when the page has no Web Crypto (plain HTTP), and gives the same answer', async () => {
    const withSubtle = await sha1Hex('Bonjour2026!');
    vi.stubGlobal('crypto', {});
    try {
      expect(await sha1Hex('Bonjour2026!')).toBe(withSubtle);
    } finally {
      vi.unstubAllGlobals();
    }
  });
});

describe('Unicode', () => {
  it('a password in a script without case still has an alphabet, so it is never estimated at a single guess', () => {
    for (const password of ['漢字漢字漢字漢字', 'كلمةالسر', 'סיסמה']) expect(poolSizeOf(charsetOf(password)), password).toBeGreaterThan(0);
  });
  it('counts characters, not UTF-16 units: an emoji is one character', () => {
    expect(compositionOf('😀😀😀😀').length).toBe(4);
    expect(compositionOf('😀😀😀😀')).toMatchObject({ symbols: 4, unique: 1 });
  });
  it('counts a decomposed accent like the composed one (NFC)', () => {
    const composed = 'café', decomposed = 'café';
    expect(normalizeForAnalysis(decomposed)).toBe(composed);
    expect(compositionOf(decomposed)).toEqual(compositionOf(composed));
  });
  it('counts the kinds of character of an ordinary password', () => {
    expect(compositionOf('Bonjour2026!')).toEqual({ length: 12, uppercase: 1, lowercase: 6, digits: 4, symbols: 1, unique: 10 });
    expect(compositionOf('')).toEqual({ length: 0, uppercase: 0, lowercase: 0, digits: 0, symbols: 0, unique: 0 });
  });
});

describe('BreachChecker: when to ask', () => {
  let states: BreachState[];
  const last = () => states[states.length - 1];
  beforeEach(() => { vi.useFakeTimers(); states = []; });
  afterEach(() => vi.useRealTimers());

  it('fast typing sends one request, for the final value only', async () => {
    const check = vi.fn().mockResolvedValue({ compromised: false, occurrenceCount: 0 });
    const checker = new BreachChecker((s) => states.push(s), check);
    for (const value of ['pass', 'passw', 'passwo', 'passwor', 'password']) { checker.schedule(value); await vi.advanceTimersByTimeAsync(200); }
    expect(check).not.toHaveBeenCalled();
    await vi.advanceTimersByTimeAsync(BREACH_DEBOUNCE_MS);
    expect(check).toHaveBeenCalledTimes(1);
    expect(check.mock.calls[0][0]).toBe('password');
    expect(last()).toEqual({ status: 'clean' });
  });
  it('reports the number of occurrences when the password is found', async () => {
    const checker = new BreachChecker((s) => states.push(s), vi.fn().mockResolvedValue({ compromised: true, occurrenceCount: 1234 }));
    checker.schedule('password');
    await vi.advanceTimersByTimeAsync(BREACH_DEBOUNCE_MS);
    expect(last()).toEqual({ status: 'found', count: 1234 });
  });
  it('a request in flight is aborted and its late answer ignored when the value changes', async () => {
    let release: (v: { compromised: boolean; occurrenceCount: number }) => void = () => undefined;
    let signal: AbortSignal | undefined;
    const check = vi.fn().mockImplementationOnce((_p: string, o: { signal: AbortSignal }) => { signal = o.signal; return new Promise((r) => { release = r; }); }).mockResolvedValue({ compromised: false, occurrenceCount: 0 });
    const checker = new BreachChecker((s) => states.push(s), check);
    checker.schedule('password');
    await vi.advanceTimersByTimeAsync(BREACH_DEBOUNCE_MS);
    checker.schedule('password1');
    expect(signal?.aborted).toBe(true);
    release({ compromised: true, occurrenceCount: 99 });
    await vi.advanceTimersByTimeAsync(BREACH_DEBOUNCE_MS);
    expect(states.some((s) => s.status === 'found')).toBe(false);
    expect(last()).toEqual({ status: 'clean' });
  });
  it('an unreachable service is "unavailable", never "clean", and can be retried', async () => {
    const check = vi.fn().mockRejectedValueOnce(new HibpError('NETWORK_ERROR')).mockResolvedValue({ compromised: false, occurrenceCount: 0 });
    const checker = new BreachChecker((s) => states.push(s), check);
    checker.schedule('password');
    await vi.advanceTimersByTimeAsync(BREACH_DEBOUNCE_MS);
    expect(last()).toEqual({ status: 'unavailable' });
    checker.retry();
    await vi.advanceTimersByTimeAsync(0);
    expect(check).toHaveBeenCalledTimes(2);
    expect(last()).toEqual({ status: 'clean' });
  });
  it('asks nothing for a very short value, when turned off, or once cleared', async () => {
    const check = vi.fn().mockResolvedValue({ compromised: false, occurrenceCount: 0 });
    const checker = new BreachChecker((s) => states.push(s), check);
    checker.schedule('abc');
    checker.schedule('password', { enabled: false });
    checker.schedule('password');
    checker.reset();
    await vi.advanceTimersByTimeAsync(BREACH_DEBOUNCE_MS * 2);
    expect(check).not.toHaveBeenCalled();
    expect(last()).toEqual({ status: 'idle' });
  });
  it('a retry has nothing to retry once an answer is known (the value is dropped)', async () => {
    const check = vi.fn().mockResolvedValue({ compromised: false, occurrenceCount: 0 });
    const checker = new BreachChecker((s) => states.push(s), check);
    checker.schedule('password');
    await vi.advanceTimersByTimeAsync(BREACH_DEBOUNCE_MS);
    checker.retry();
    await vi.advanceTimersByTimeAsync(BREACH_DEBOUNCE_MS);
    expect(check).toHaveBeenCalledTimes(1);
  });
});
