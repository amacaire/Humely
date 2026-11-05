import { describe, expect, it } from 'vitest';
import { contrastLevel, contrastRatio } from './contrast';

describe('contrastRatio', () => {
  it('gives the maximum ratio (21) for pure black on pure white', () => {
    expect(contrastRatio('#000000', '#ffffff')).toBeCloseTo(21, 0);
  });

  it('gives a ratio of 1 for identical colors', () => {
    expect(contrastRatio('#2563eb', '#2563eb')).toBeCloseTo(1, 5);
  });

  it('is symmetric regardless of argument order', () => {
    expect(contrastRatio('#111827', '#f3f4f6')).toBeCloseTo(contrastRatio('#f3f4f6', '#111827')!, 5);
  });

  it('expands a 3-digit hex the same as its 6-digit equivalent', () => {
    expect(contrastRatio('#fff', '#000')).toBeCloseTo(contrastRatio('#ffffff', '#000000')!, 5);
  });

  it('returns null for a color it cannot parse as plain hex (e.g. a named color)', () => {
    expect(contrastRatio('white', '#000000')).toBeNull();
  });
});

describe('contrastLevel', () => {
  it('reports AAA for black text on white (way past both thresholds)', () => {
    expect(contrastLevel('#000000', '#ffffff', false)).toBe('AAA');
  });

  it('reports insufficient for light grey text on white body text', () => {
    expect(contrastLevel('#cccccc', '#ffffff', false)).toBe('insufficient');
  });

  it('is more lenient for large text — a ratio failing body text can still pass as large text', () => {
    // ~3.5:1 — fails the 4.5:1 body-text bar but clears the 3:1 large-text one.
    const fg = '#767676';
    const bg = '#ffffff';
    expect(contrastLevel(fg, bg, false)).not.toBe('AAA');
    expect(contrastLevel(fg, bg, true)).not.toBe('insufficient');
  });

  it('returns null when a color cannot be parsed, rather than a false warning', () => {
    expect(contrastLevel('rgba(0,0,0,0.5)', '#ffffff', false)).toBeNull();
  });
});
