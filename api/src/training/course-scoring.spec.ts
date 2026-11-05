import type { CourseDocument, QuestionItem } from './course-content';
import { bestScore, computeScore, correctionFor, isCorrect, questionsOf, toPlayerDocument } from './course-scoring';

const q = (over: Partial<QuestionItem> = {}): QuestionItem => ({
  id: 'q1', type: 'QUESTION', kind: 'SINGLE', prompt: 'P', description: '',
  options: [{ id: 'a', text: 'A' }, { id: 'b', text: 'B' }, { id: 'c', text: 'C' }], correctOptionIds: ['a'],
  explanationCorrect: 'Bravo', explanationIncorrect: 'Raté', ...over,
});
const doc = (items: CourseDocument['sections'][number]['items']): CourseDocument => ({ version: 1, objectives: [], sections: [{ id: 's', title: '', items }] });

describe('isCorrect', () => {
  it('SINGLE: exactly the right option', () => {
    expect(isCorrect(q(), ['a'])).toBe(true);
    expect(isCorrect(q(), ['b'])).toBe(false);
    expect(isCorrect(q(), ['a', 'b'])).toBe(false);
  });
  it('MULTIPLE: the exact set — no missing, no extra', () => {
    const multi = q({ kind: 'MULTIPLE', correctOptionIds: ['a', 'c'] });
    expect(isCorrect(multi, ['c', 'a'])).toBe(true);
    expect(isCorrect(multi, ['a'])).toBe(false);
    expect(isCorrect(multi, ['a', 'b', 'c'])).toBe(false);
  });
  it('an empty answer or an unknown option id is never correct', () => {
    expect(isCorrect(q(), [])).toBe(false);
    expect(isCorrect(q(), ['a', 'zzz'])).toBe(false);
    expect(isCorrect(q({ correctOptionIds: [] }), [])).toBe(false);
  });
  it('duplicated ids in the answer do not fake a match', () => {
    expect(isCorrect(q({ kind: 'MULTIPLE', correctOptionIds: ['a', 'b'] }), ['a', 'a'])).toBe(false);
  });
});

describe('computeScore / bestScore', () => {
  it('rounds to a 0-100 percentage and returns null when there is no question', () => {
    expect(computeScore(2, 3)).toBe(67);
    expect(computeScore(0, 4)).toBe(0);
    expect(computeScore(4, 4)).toBe(100);
    expect(computeScore(0, 0)).toBeNull();
  });
  it('clamps an impossible count instead of returning over 100', () => {
    expect(computeScore(9, 3)).toBe(100);
  });
  it('keeps the best attempt, ignoring unscored ones', () => {
    expect(bestScore([50, 80, 60])).toBe(80);
    expect(bestScore([null, 40])).toBe(40);
    expect(bestScore([null])).toBeNull();
    expect(bestScore([])).toBeNull();
  });
});

describe('toPlayerDocument — the learner never receives an answer', () => {
  it('strips correct answers and explanations from questions and leaves other content intact', () => {
    const player = toPlayerDocument(doc([{ id: 's1', type: 'SLIDE', title: 'T', content: '<p>x</p>' }, q()]));
    const question = player.sections[0].items[1] as unknown as Record<string, unknown>;
    expect(question).not.toHaveProperty('correctOptionIds');
    expect(question).not.toHaveProperty('explanationCorrect');
    expect(question).not.toHaveProperty('explanationIncorrect');
    expect(question.options).toHaveLength(3);
    expect(JSON.stringify(player)).not.toContain('Bravo');
    expect(player.sections[0].items[0]).toMatchObject({ type: 'SLIDE', title: 'T' });
  });
});

describe('questionsOf / correctionFor', () => {
  it('lists only questions, across sections', () => {
    expect(questionsOf(doc([{ id: 'k', type: 'KEY_POINT', title: '', body: '' }, q(), q({ id: 'q2' })])).map((x) => x.id)).toEqual(['q1', 'q2']);
  });
  it('reveals the matching explanation only with the correction', () => {
    expect(correctionFor(q(), true)).toEqual({ correct: true, correctOptionIds: ['a'], explanation: 'Bravo' });
    expect(correctionFor(q(), false).explanation).toBe('Raté');
  });
});
