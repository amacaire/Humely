import { describe, expect, it } from 'vitest';
import type { CourseDocument } from '../../lib/course-content';
import { MIN_QUIZ_TEXT, teachingTextLength } from './quiz-source';

const doc = (items: CourseDocument['sections'][number]['items']): CourseDocument => ({ version: 1, objectives: [], sections: [{ id: 's', title: '', items }] });

describe('teachingTextLength', () => {
  it('is zero for an empty course and ignores contents that carry no teaching text', () => {
    expect(teachingTextLength(doc([]))).toBe(0);
    expect(teachingTextLength(doc([{ id: 'q', type: 'QUESTION', kind: 'SINGLE', prompt: 'Une longue question '.repeat(30), description: '', options: [], correctOptionIds: [], explanationCorrect: '', explanationIncorrect: '' }]))).toBe(0);
  });
  it('counts a slide without its markup, and a checklist with its lines', () => {
    const length = teachingTextLength(doc([
      { id: 'a', type: 'SLIDE', title: 'T', content: '<p>Bonjour <strong>vous</strong></p>' },
      { id: 'b', type: 'CHECKLIST', title: 'C', items: ['un', 'deux'] },
    ]));
    expect(length).toBe('T. Bonjour vous'.length + 2 + 'C. un ; deux'.length);
  });
  it('reaches the threshold with a few real paragraphs', () => {
    expect(teachingTextLength(doc([{ id: 'a', type: 'SLIDE', title: 'Titre', content: `<p>${'mot '.repeat(60)}</p>` }]))).toBeGreaterThanOrEqual(MIN_QUIZ_TEXT);
  });
});
