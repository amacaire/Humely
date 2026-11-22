import { describe, expect, it } from 'vitest';
import { emptyCourseDocument, createQuestion, type CourseDocument } from '../../lib/course-content';
import { validateForPublish } from '../../lib/course-content';
import { finalAssessment, inheritedThreshold, move, objectiveTip, questionStats, readDuration } from './settings-model';

const docWith = (...questions: ReturnType<typeof createQuestion>[]): CourseDocument => ({ ...emptyCourseDocument(), sections: [{ id: 's', title: '', items: questions }] });

describe('readDuration', () => {
  it('keeps digits only, three at most', () => { expect(readDuration('12a3').digits).toBe('123'); expect(readDuration('1234').digits).toBe('123'); expect(readDuration('').minutes).toBeNull(); });
  it('accepts 1 to 480 minutes and refuses the rest', () => {
    expect(readDuration('1').valid).toBe(true); expect(readDuration('480').valid).toBe(true);
    expect(readDuration('0').valid).toBe(false); expect(readDuration('481').valid).toBe(false); expect(readDuration('999').valid).toBe(false);
  });
});

describe('finalAssessment', () => {
  it('says what blocks the publication, in the words of the rule', () => {
    expect(finalAssessment({ total: 0, required: 0 }).ready).toBe(false);
    expect(finalAssessment({ total: 3, required: 0 }).message).toContain('Toutes les questions (3) sont facultatives');
    expect(finalAssessment({ total: 3, required: 1 })).toEqual({ ready: true, message: '1 question obligatoire : la formation pourra être publiée.' });
    expect(finalAssessment({ total: 3, required: 2 }).message).toContain('2 questions obligatoires');
  });
  it('agrees with the publication rule on the same course', () => {
    const optional = { ...createQuestion('SINGLE'), required: false } as ReturnType<typeof createQuestion>;
    const cases: Array<[CourseDocument, boolean]> = [[docWith(), false], [docWith(optional), false], [docWith(createQuestion('SINGLE')), true], [docWith(optional, createQuestion('SINGLE')), true]];
    for (const [doc, ready] of cases) {
      const blocked = validateForPublish({ ...doc, settings: { requireFinalAssessment: true } }).blocking.some((m) => m.startsWith('L’évaluation finale est obligatoire'));
      expect(finalAssessment(questionStats(doc)).ready, JSON.stringify(questionStats(doc))).toBe(ready);
      expect(blocked).toBe(!ready);
    }
  });
});

describe('inheritedThreshold', () => {
  it('shows the organisation bar only when the organisation turned it on', () => {
    expect(inheritedThreshold({ minPassingScoreEnabled: true, minPassingScore: 80 })).toEqual({ known: true, text: 'Seuil de votre organisation : 80 %.' });
    expect(inheritedThreshold({ minPassingScoreEnabled: false, minPassingScore: 80 }).text).toContain('n’impose aucun seuil');
    expect(inheritedThreshold(null).known).toBe(false);
  });
});

describe('objectiveTip', () => {
  it('points at an objective that cannot be observed, and only then', () => {
    expect(objectiveTip('Comprendre le phishing.')).toContain('verbe d’action');
    expect(objectiveTip('  savoir reconnaître un lien')).not.toBeNull();
    expect(objectiveTip('Identifier les signes d’un e-mail de phishing.')).toBeNull();
    expect(objectiveTip('')).toBeNull();
  });
});

describe('move', () => {
  it('swaps neighbours and ignores moves off the ends', () => {
    expect(move(['a', 'b', 'c'], 1, -1)).toEqual(['b', 'a', 'c']);
    expect(move(['a', 'b', 'c'], 1, 1)).toEqual(['a', 'c', 'b']);
    expect(move(['a', 'b'], 0, -1)).toEqual(['a', 'b']);
    const source = ['a', 'b']; move(source, 0, 1); expect(source).toEqual(['a', 'b']);
  });
});
