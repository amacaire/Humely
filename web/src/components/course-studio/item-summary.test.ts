import { describe, expect, it } from 'vitest';
import type { CourseItem, QuestionItem } from '../../lib/course-content';
import { itemFamily, itemSummary } from './item-summary';

const question = (over: Partial<QuestionItem> = {}): QuestionItem => ({
  id: 'q', type: 'QUESTION', kind: 'SINGLE', prompt: 'P', description: '',
  options: [{ id: 'a', text: 'A' }, { id: 'b', text: 'B' }, { id: 'c', text: 'C' }], correctOptionIds: ['a'],
  explanationCorrect: '', explanationIncorrect: '', ...over,
});

describe('itemSummary', () => {
  it('counts the answers and the right ones of a question, and says nothing invented for an empty one', () => {
    expect(itemSummary(question())).toBe('Choix unique · 3 réponses, 1 bonne');
    expect(itemSummary(question({ kind: 'MULTIPLE', correctOptionIds: ['a', 'b'] }))).toBe('Choix multiple · 3 réponses, 2 bonnes');
    expect(itemSummary(question({ kind: 'ORDERING' }))).toBe('Remise en ordre · 3 étapes');
    expect(itemSummary(question({ options: [], correctOptionIds: [] }))).toBe('Choix unique');
  });

  it('shows the start of a text without its markup, cut at a readable length', () => {
    const slide: CourseItem = { id: 's', type: 'SLIDE', title: 'T', content: '<p>Un <strong>mot</strong>&nbsp;de passe</p>' };
    expect(itemSummary(slide)).toBe('Un mot de passe');
    const long: CourseItem = { ...slide, content: `<p>${'mot '.repeat(80)}</p>` };
    expect(itemSummary(long).endsWith('…')).toBe(true);
    expect(itemSummary(long).length).toBeLessThanOrEqual(141);
  });

  it('counts lines of a checklist and pairs of an association, ignoring blanks', () => {
    expect(itemSummary({ id: 'c', type: 'CHECKLIST', title: '', items: ['a', ' ', 'b'] })).toBe('2 vérifications');
    expect(itemSummary({ id: 'c', type: 'CHECKLIST', title: '', items: [] })).toBe('');
    expect(itemSummary({ id: 'x', type: 'ASSOCIATION', title: '', instruction: '', pairs: [{ id: '1', left: 'a', right: 'b' }], debrief: '' })).toBe('1 paire à relier');
  });
});

describe('itemFamily', () => {
  it('groups the contents into four families', () => {
    expect(itemFamily({ type: 'SLIDE' })).toBe('text');
    expect(itemFamily({ type: 'QUESTION' })).toBe('question');
    expect(itemFamily({ type: 'VIDEO' })).toBe('media');
    expect(itemFamily({ type: 'MATCHING_GAME' })).toBe('exercise');
  });
});
