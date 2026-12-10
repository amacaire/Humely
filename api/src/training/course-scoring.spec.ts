import type { CourseDocument, QuestionItem } from './course-content';
import { attemptsAllowed, bestScore, completionTransition, computePointScore, computeScore, correctionFor, earnedPoints, gradeAnswer, isCorrect, isFinalAnswer, orderingStart, pointsOf, questionsOf, retryNotice, toPlayerDocument, totalPoints, unansweredRequired } from './course-scoring';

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
    // `final: true` is what tells a settled correction from a try that left tries (retryNotice); a question without tries is always settled.
    expect(correctionFor(q(), true)).toEqual({ correct: true, final: true, correctOptionIds: ['a'], explanation: 'Bravo' });
    expect(correctionFor(q(), false).explanation).toBe('Raté');
  });
});

describe('points: the score is points earned over points available', () => {
  const questions = [q({ id: 'q1' }), q({ id: 'q2', points: 3 }), q({ id: 'q3', points: 6, required: false })];
  it('a question is worth one point unless its author says otherwise', () => {
    expect(pointsOf(q())).toBe(1);
    expect(pointsOf(q({ points: 4 }))).toBe(4);
    expect(totalPoints(questions)).toBe(10);
  });
  it('earns a question\'s points only when it is answered right: wrong, unanswered and optional-skipped questions earn nothing', () => {
    expect(earnedPoints(questions, { q1: { correct: true }, q2: { correct: false } })).toBe(1);
    expect(earnedPoints(questions, { q1: { correct: true }, q2: { correct: true }, q3: { correct: true } })).toBe(10);
    expect(earnedPoints(questions, {})).toBe(0);
  });
  it('computes a rounded 0-100 score, null when there is nothing to score, never above 100', () => {
    expect(computePointScore(4, 10)).toBe(40);
    expect(computePointScore(1, 3)).toBe(33);
    expect(computePointScore(0, 0)).toBeNull();
    expect(computePointScore(99, 10)).toBe(100);
  });
  it('is EXACTLY the old correct/total percentage while every question is worth one point (existing courses do not change)', () => {
    for (const [correct, total] of [[0, 5], [1, 3], [2, 3], [7, 9], [5, 5]]) {
      const qs = Array.from({ length: total }, (_, i) => q({ id: `x${i}` }));
      const answers = Object.fromEntries(qs.map((x, i) => [x.id, { correct: i < correct }]));
      expect(computePointScore(earnedPoints(qs, answers), totalPoints(qs))).toBe(computeScore(correct, total));
    }
  });
});

describe('gradeAnswer: tries', () => {
  it('without a setting, the first answer settles the question, right or wrong (the behaviour of every existing question)', () => {
    expect(attemptsAllowed(q())).toBe(1);
    const wrong = gradeAnswer(q(), undefined, ['b']);
    expect(wrong).toMatchObject({ settled: true, attemptsLeft: 0, entry: { correct: false, tries: 1, final: true } });
    expect(gradeAnswer(q(), undefined, ['a']).entry).toMatchObject({ correct: true, final: true });
  });
  it('with several tries, a wrong answer leaves the question open until the last try; a right one settles it at once', () => {
    const two = q({ maxAttempts: 2 });
    const first = gradeAnswer(two, undefined, ['b']);
    expect(first).toMatchObject({ settled: false, attemptsLeft: 1, entry: { correct: false, tries: 1, final: false } });
    expect(gradeAnswer(two, first.entry, ['a'])).toMatchObject({ settled: true, entry: { correct: true, tries: 2, final: true } });
    expect(gradeAnswer(two, first.entry, ['c'])).toMatchObject({ settled: true, attemptsLeft: 0, entry: { correct: false, tries: 2, final: true } });
    expect(gradeAnswer(q({ maxAttempts: 3 }), undefined, ['b']).attemptsLeft).toBe(2);
  });
  it('treats an answer recorded before tries existed as settled', () => {
    expect(isFinalAnswer({ optionIds: ['b'], correct: false })).toBe(true);
    expect(isFinalAnswer({ optionIds: ['b'], correct: false, tries: 1, final: false })).toBe(false);
  });
  it('keeps one copy of each option picked', () => {
    expect(gradeAnswer(q({ kind: 'MULTIPLE', correctOptionIds: ['a', 'b'] }), undefined, ['a', 'a', 'b']).entry.optionIds).toEqual(['a', 'b']);
  });
});

describe('what a correction may reveal', () => {
  const withFeedback = q({ maxAttempts: 2, hint: 'Pensez au domaine.', optionFeedback: { a: 'Oui : domaine officiel.', b: 'Non : domaine imité.', c: 'Hors sujet.' } });
  it('a wrong try that leaves tries reveals NO right answer and NO explanation: only the comment on what was picked, and the hint', () => {
    const notice = retryNotice(withFeedback, ['b'], 1);
    expect(notice).toEqual({ correct: false, final: false, attemptsLeft: 1, optionFeedback: { b: 'Non : domaine imité.' }, hint: 'Pensez au domaine.' });
    expect(JSON.stringify(notice)).not.toContain('correctOptionIds');
    expect(JSON.stringify(notice)).not.toContain('Bravo');
    expect(JSON.stringify(notice)).not.toContain('domaine officiel');
  });
  it('a settled question reveals the right answers, the explanation and the comments on the options picked AND the right ones', () => {
    const settled = correctionFor(withFeedback, false, ['b'], 2);
    expect(settled).toMatchObject({ correct: false, final: true, correctOptionIds: ['a'], explanation: 'Raté', tries: 2 });
    expect((settled as { optionFeedback: Record<string, string> }).optionFeedback).toEqual({ a: 'Oui : domaine officiel.', b: 'Non : domaine imité.' });
  });
  it('the learner\'s copy of the course carries neither the per-option comments nor any answer, but keeps hint, points and tries', () => {
    const player = toPlayerDocument(doc([withFeedback]));
    const item = player.sections[0].items[0] as Record<string, unknown>;
    expect(item).not.toHaveProperty('optionFeedback');
    expect(item).not.toHaveProperty('correctOptionIds');
    expect(item).toMatchObject({ hint: 'Pensez au domaine.', maxAttempts: 2 });
    expect(JSON.stringify(player)).not.toContain('domaine officiel');
  });
  it('hands the course settings to the player (they are not secret) and adds none when there are none', () => {
    expect(toPlayerDocument({ ...doc([]), settings: { navigation: 'free' } }).settings).toEqual({ navigation: 'free' });
    expect(toPlayerDocument(doc([]))).not.toHaveProperty('settings');
  });
});

describe('ordering questions', () => {
  const ordering: QuestionItem = { id: 'o', type: 'QUESTION', kind: 'ORDERING', prompt: 'Dans quel ordre ?', description: '', options: [{ id: 'a', text: 'Repérer' }, { id: 'b', text: 'Ne pas cliquer' }, { id: 'c', text: 'Signaler' }, { id: 'd', text: 'Supprimer' }], correctOptionIds: ['a', 'b', 'c', 'd'], explanationCorrect: 'Oui', explanationIncorrect: 'Non' };

  it('is right only with every answer, in exactly the right order', () => {
    expect(isCorrect(ordering, ['a', 'b', 'c', 'd'])).toBe(true);
    expect(isCorrect(ordering, ['b', 'a', 'c', 'd'])).toBe(false);
    expect(isCorrect(ordering, ['d', 'c', 'b', 'a'])).toBe(false);
  });
  it('refuses an incomplete, over-long, repeated or unknown arrangement', () => {
    expect(isCorrect(ordering, ['a', 'b', 'c'])).toBe(false);
    expect(isCorrect(ordering, ['a', 'b', 'c', 'd', 'e'])).toBe(false);
    expect(isCorrect(ordering, ['a', 'a', 'c', 'd'])).toBe(false);
    expect(isCorrect(ordering, ['a', 'b', 'c', 'z'])).toBe(false);
    expect(isCorrect(ordering, [])).toBe(false);
  });
  it('never sends the options in the right order, and always in the same order for the same question', () => {
    const doc: CourseDocument = { version: 1, objectives: [], sections: [{ id: 's', title: '', items: [ordering] }] };
    const sent = (toPlayerDocument(doc).sections[0].items[0] as { options: { id: string }[] }).options.map((o) => o.id);
    expect(sent.slice().sort()).toEqual(['a', 'b', 'c', 'd']);
    expect(sent).not.toEqual(['a', 'b', 'c', 'd']);
    expect((toPlayerDocument(doc).sections[0].items[0] as { options: { id: string }[] }).options.map((o) => o.id)).toEqual(sent);
    expect(JSON.stringify(toPlayerDocument(doc))).not.toContain('correctOptionIds');
  });
  it('orderingStart is never the stored order, whatever the seed, even for two options', () => {
    for (let i = 0; i < 200; i++) {
      for (const n of [2, 3, 6]) {
        const opts = Array.from({ length: n }, (_, k) => ({ id: `o${k}` }));
        expect(orderingStart(opts, `seed-${i}`).map((o) => o.id)).not.toEqual(opts.map((o) => o.id));
      }
    }
  });
  it('is graded like any question: tries, points, and the right order is only revealed once settled', () => {
    const twoTries = { ...ordering, maxAttempts: 2, points: 3 };
    const first = gradeAnswer(twoTries, undefined, ['b', 'a', 'c', 'd']);
    expect(first.settled).toBe(false);
    expect(first.attemptsLeft).toBe(1);
    const second = gradeAnswer(twoTries, first.entry, ['a', 'b', 'c', 'd']);
    expect(second.settled).toBe(true);
    expect(second.entry.correct).toBe(true);
    expect(correctionFor(twoTries, true, second.entry.optionIds)).toMatchObject({ final: true, correctOptionIds: ['a', 'b', 'c', 'd'] });
  });
});

describe('unansweredRequired (finishing an attempt)', () => {
  const required = q({ id: 'r' });
  const optional = q({ id: 'o', required: false });
  it('lists every required question without a settled answer', () => {
    expect(unansweredRequired([required, optional], {})).toEqual(['r']);
  });
  it('an optional question may stay unanswered', () => {
    expect(unansweredRequired([required, optional], { r: { optionIds: ['b'], correct: false } })).toEqual([]);
  });
  it('a wrong answer with tries left is not settled yet', () => {
    expect(unansweredRequired([required], { r: { optionIds: ['b'], correct: false, tries: 1, final: false } })).toEqual(['r']);
    expect(unansweredRequired([required], { r: { optionIds: ['b'], correct: false, tries: 2, final: true } })).toEqual([]);
  });
  it('a course without question has nothing to answer', () => {
    expect(unansweredRequired([], {})).toEqual([]);
  });
});

describe('completionTransition (what finishing an attempt does to the assignment)', () => {
  const now = new Date('2026-12-10T10:00:00Z');
  const before = new Date('2026-12-01T10:00:00Z');
  it('a passed attempt completes the course, dated now', () => {
    expect(completionTransition({ status: 'IN_PROGRESS', completedAt: null }, true, now)).toEqual({ status: 'COMPLETED', completedAt: now });
  });
  it('a failed attempt leaves it to retake WITHOUT a completion date', () => {
    expect(completionTransition({ status: 'IN_PROGRESS', completedAt: null }, false, now)).toEqual({ status: 'RETAKE_REQUIRED', completedAt: null });
  });
  it('passing after a failed attempt dates the completion at the pass, not at the failure', () => {
    expect(completionTransition({ status: 'RETAKE_REQUIRED', completedAt: before }, true, now)).toEqual({ status: 'COMPLETED', completedAt: now });
  });
  it('a completed course stays completed, with its first date, whatever a later retake scores', () => {
    expect(completionTransition({ status: 'COMPLETED', completedAt: before }, false, now)).toEqual({ status: 'COMPLETED', completedAt: before });
    expect(completionTransition({ status: 'COMPLETED', completedAt: before }, true, now)).toEqual({ status: 'COMPLETED', completedAt: before });
  });
});
