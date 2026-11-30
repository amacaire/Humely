import { describe, expect, it } from 'vitest';
import { DEFAULT_ACCENT, MIN_CONTRAST, PALETTE, contrastWithWhite, normaliseHex, readable } from './accent-color';

describe('normaliseHex', () => {
  it('reads the usual ways of writing a colour', () => {
    expect(normaliseHex('#ABCDEF')).toBe('#abcdef');
    expect(normaliseHex('4F46E5')).toBe('#4f46e5');
    expect(normaliseHex('#fa0')).toBe('#ffaa00');
    expect(normaliseHex(' abc ')).toBe('#aabbcc');
  });
  it('refuses what is not a colour', () => {
    for (const bad of ['', '#12', '#12345', '#1234567', 'rouge', '#ggg']) expect(normaliseHex(bad), bad).toBeNull();
  });
});

describe('contrast', () => {
  it('is 21:1 for black and 1:1 for white', () => {
    expect(contrastWithWhite('#000000')).toBeCloseTo(21, 0);
    expect(contrastWithWhite('#ffffff')).toBeCloseTo(1, 0);
  });
  it('refuses a colour too light for white text', () => {
    expect(readable('#ffdd00')).toBe(false);
    expect(readable('#1d4ed8')).toBe(true);
  });
  it('offers only colours that keep white text readable, default included', () => {
    expect(readable(DEFAULT_ACCENT)).toBe(true);
    for (const colour of PALETTE) expect(contrastWithWhite(colour.hex), colour.name).toBeGreaterThanOrEqual(MIN_CONTRAST);
  });
});
