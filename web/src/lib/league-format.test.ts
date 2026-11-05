import { describe, expect, it } from 'vitest';
import { AVATAR_TONES, avatarTone, gapText, ordinalFr, plural, pointsTrend, rankChangeText, signed } from './league-format';

describe('league formatting', () => {
  it('writes French ordinals', () => {
    expect([1, 2, 3, 11, 42].map(ordinalFr)).toEqual(['1er', '2e', '3e', '11e', '42e']);
  });
  it('signs numbers with a real minus sign', () => {
    expect([signed(24), signed(-12), signed(0)]).toEqual(['+24', '−12', '0']);
  });
  it('pluralises', () => {
    expect([plural(0, 'point', 'points'), plural(1, 'point', 'points'), plural(2, 'point', 'points')]).toEqual(['0 point', '1 point', '2 points']);
  });
  it('gives every person a stable avatar tone', () => {
    expect(avatarTone('Camille D.')).toBe(avatarTone('Camille D.'));
    expect(AVATAR_TONES).toContain(avatarTone(''));
    expect(new Set(['Alice', 'Bob', 'Chloé', 'David', 'Emma', 'Farid', 'Gaëlle', 'Hugo'].map(avatarTone)).size).toBeGreaterThan(2);
  });
  it('words the evolution against last month', () => {
    expect(pointsTrend(24, 60, 'août')).toEqual({ tone: 'up', text: '+24 pts vs août' });
    expect(pointsTrend(-12, 60, 'août')).toEqual({ tone: 'down', text: '−12 pts vs août' });
    expect(pointsTrend(0, 60, 'août')).toEqual({ tone: 'same', text: 'Stable vs août' });
    expect(pointsTrend(30, 0, 'août')).toEqual({ tone: 'none', text: 'Nouveau ce mois-ci' });
  });
  it('words rank changes and stays silent without a previous rank', () => {
    expect(rankChangeText(3)?.text).toBe('3 places gagnées');
    expect(rankChangeText(1)?.text).toBe('1 place gagnée');
    expect(rankChangeText(-2)?.tone).toBe('down');
    expect(rankChangeText(0)?.tone).toBe('same');
    expect(rankChangeText(null)).toBeNull();
  });
  it('words the gap to the next person, naming them only when allowed', () => {
    expect(gapText(18, 11, null)).toBe('18 points pour dépasser la 11e place');
    expect(gapText(1, 1, 'Camille D.')).toBe('1 point pour dépasser Camille D. (1er)');
  });
});
