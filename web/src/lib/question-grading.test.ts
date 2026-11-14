import { describe, expect, it } from 'vitest';
import { createQuestion, type QuestionItem } from './course-content';
import { attemptsAllowed, correctionFor, gradeAnswer, isCorrect, pointsOf, previewAnswer, retryNotice } from './question-grading';

const q = (over: Partial<QuestionItem> = {}): QuestionItem => ({ ...createQuestion('SINGLE'), id: 'q', options: [{ id: 'a', text: 'A' }, { id: 'b', text: 'B' }, { id: 'c', text: 'C' }], correctOptionIds: ['a'], explanationCorrect: 'Bravo', explanationIncorrect: 'Raté', ...over });

describe('question grading (client mirror of the server rules, for the preview)', () => {
  it('is right only for exactly the right set', () => {
    expect(isCorrect(q(), ['a'])).toBe(true);
    expect(isCorrect(q(), ['b'])).toBe(false);
    expect(isCorrect(q({ kind: 'MULTIPLE', correctOptionIds: ['a', 'c'] }), ['c', 'a'])).toBe(true);
    expect(isCorrect(q({ kind: 'MULTIPLE', correctOptionIds: ['a', 'c'] }), ['a'])).toBe(false);
    expect(isCorrect(q(), [])).toBe(false);
    expect(isCorrect(q(), ['a', 'zzz'])).toBe(false);
  });
  it('defaults: one point, one try', () => {
    expect(pointsOf(q())).toBe(1);
    expect(attemptsAllowed(q())).toBe(1);
    expect(pointsOf(q({ points: 4 }))).toBe(4);
  });
  it('settles at the first answer when there is one try', () => {
    expect(gradeAnswer(q(), undefined, ['b'])).toMatchObject({ settled: true, entry: { correct: false, final: true, tries: 1 } });
  });
  it('lets a wrong answer try again until the last try, and settles as soon as it is right', () => {
    const two = q({ maxAttempts: 2 });
    const first = gradeAnswer(two, undefined, ['b']);
    expect(first).toMatchObject({ settled: false, attemptsLeft: 1 });
    expect(gradeAnswer(two, first.entry, ['a'])).toMatchObject({ settled: true, entry: { correct: true, tries: 2 } });
    expect(gradeAnswer(two, first.entry, ['c'])).toMatchObject({ settled: true, entry: { correct: false, tries: 2 } });
  });
  it('a try that leaves tries reveals nothing about the right answer, only the comment on what was picked and the hint', () => {
    const withFeedback = q({ maxAttempts: 2, hint: 'Regardez le domaine.', optionFeedback: { a: 'Domaine officiel.', b: 'Domaine imité.' } });
    const notice = retryNotice(withFeedback, ['b'], 1);
    expect(notice).toEqual({ correct: false, final: false, attemptsLeft: 1, optionFeedback: { b: 'Domaine imité.' }, hint: 'Regardez le domaine.' });
    expect(JSON.stringify(notice)).not.toContain('Domaine officiel');
  });
  it('a settled question shows the explanation and the comments on the picked AND the right options', () => {
    const c = correctionFor(q({ optionFeedback: { a: 'Oui', b: 'Non', c: 'Hors sujet' } }), false, ['b'], 2);
    expect(c).toMatchObject({ correct: false, final: true, correctOptionIds: ['a'], explanation: 'Raté', tries: 2 });
    expect((c as { optionFeedback: Record<string, string> }).optionFeedback).toEqual({ a: 'Oui', b: 'Non' });
  });
  it('previewAnswer chains the tries like the real course does', () => {
    const two = q({ maxAttempts: 2 });
    const one = previewAnswer(two, undefined, ['b']);
    expect(one.correction).toMatchObject({ final: false, attemptsLeft: 1 });
    expect(previewAnswer(two, one.entry, ['a']).correction).toMatchObject({ final: true, correct: true });
  });
});

describe('ordering questions (preview mirror of the server)', () => {
  const q = { id: 'o', type: 'QUESTION' as const, kind: 'ORDERING' as const, prompt: '', description: '', options: [{ id: 'a', text: '1' }, { id: 'b', text: '2' }, { id: 'c', text: '3' }], correctOptionIds: ['a', 'b', 'c'], explanationCorrect: '', explanationIncorrect: '' };
  it('is right only in exactly the right order', () => {
    expect(isCorrect(q, ['a', 'b', 'c'])).toBe(true);
    expect(isCorrect(q, ['b', 'a', 'c'])).toBe(false);
    expect(isCorrect(q, ['a', 'b'])).toBe(false);
    expect(isCorrect(q, ['a', 'a', 'c'])).toBe(false);
    expect(isCorrect(q, ['a', 'b', 'z'])).toBe(false);
  });
});
