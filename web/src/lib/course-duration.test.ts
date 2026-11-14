import { describe, expect, it } from 'vitest';
import type { CourseDocument, CourseItem } from './course-content';
import { estimateMinutes, minutesOfItem } from './course-duration';

const doc = (items: CourseItem[]): CourseDocument => ({ version: 1, objectives: [], sections: [{ id: 's', title: '', items }] });
const slide = (text: string): CourseItem => ({ id: `s${text.length}`, type: 'SLIDE', title: 'T', content: `<p>${text}</p>` });
const question = (): CourseItem => ({ id: 'q', type: 'QUESTION', kind: 'SINGLE', prompt: 'Que faites-vous ?', description: '', options: [{ id: 'a', text: 'Je signale' }, { id: 'b', text: 'Je clique' }], correctOptionIds: ['a'], explanationCorrect: '', explanationIncorrect: '' });

describe('estimateMinutes', () => {
  it('is 0 for an empty course and at least 1 for any course with a content', () => {
    expect(estimateMinutes(doc([]))).toBe(0);
    expect(estimateMinutes(doc([{ id: 'k', type: 'KEY_POINT', title: 'x', body: 'y' }]))).toBe(1);
  });

  it('reads a long text at an ordinary pace', () => {
    const twoThousandWords = 'mot '.repeat(1800);
    const minutes = minutesOfItem(slide(twoThousandWords));
    expect(minutes).toBeGreaterThan(9);
    expect(minutes).toBeLessThan(11);
  });

  it('ignores the markup of a slide', () => {
    expect(minutesOfItem(slide('un deux trois'))).toBeCloseTo(minutesOfItem({ id: 'x', type: 'SLIDE', title: 'T', content: '<p><b>un</b> <i>deux</i></p><ul><li>trois</li></ul>' }), 5);
  });

  it('counts a question at about half a minute, plus its reading', () => {
    expect(minutesOfItem(question())).toBeGreaterThan(0.5);
    expect(minutesOfItem(question())).toBeLessThan(0.7);
  });

  it('gives each interactive content an allowance, and a bigger one to an investigation than a hotspot', () => {
    const inbox = { id: 'i', type: 'INBOX_INVESTIGATION' } as CourseItem;
    const hotspot = { id: 'h', type: 'EMAIL_HOTSPOT' } as CourseItem;
    expect(minutesOfItem(inbox)).toBeGreaterThan(minutesOfItem(hotspot));
  });

  it('adds everything up and rounds, as a short course would be estimated', () => {
    const minutes = estimateMinutes(doc([slide('mot '.repeat(300)), slide('mot '.repeat(300)), question(), question(), question(), { id: 'e', type: 'EMAIL_HOTSPOT' } as CourseItem]));
    expect(minutes).toBeGreaterThanOrEqual(6);
    expect(minutes).toBeLessThanOrEqual(8);
  });

  it('never exceeds the longest duration a course may declare', () => {
    expect(estimateMinutes(doc(Array.from({ length: 100 }, (_, i) => ({ id: `v${i}`, type: 'INBOX_INVESTIGATION' }) as CourseItem)))).toBeLessThanOrEqual(480);
  });
});
