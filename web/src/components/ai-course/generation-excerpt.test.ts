import { describe, expect, it } from 'vitest';
import type { CourseItem } from '../../lib/course-content';
import { excerptOf } from './generation-excerpt';

describe('excerptOf', () => {
  it('strips the markup of a slide and clips a long text', () => {
    const slide: CourseItem = { id: 's', type: 'SLIDE', title: 'T', content: `<p>Un texte <b>important</b>&nbsp;ici.</p><p>${'mot '.repeat(80)}</p>` };
    const excerpt = excerptOf(slide, 60);
    expect(excerpt.startsWith('Un texte important ici.')).toBe(true);
    expect(excerpt).not.toMatch(/[<>]/);
    expect(excerpt.length).toBeLessThanOrEqual(60);
    expect(excerpt.endsWith('…')).toBe(true);
  });

  it('shows the body of a key point and the lines of a checklist', () => {
    expect(excerptOf({ id: 'k', type: 'KEY_POINT', title: 'T', body: 'Vérifiez l’expéditeur.' })).toBe('Vérifiez l’expéditeur.');
    expect(excerptOf({ id: 'c', type: 'CHECKLIST', title: 'T', items: ['Domaine', '', 'Lien'] })).toBe('Domaine · Lien');
  });

  it('describes a question without revealing which answer is right', () => {
    const question: CourseItem = { id: 'q', type: 'QUESTION', kind: 'SINGLE', prompt: 'Q ?', description: '', options: [{ id: 'a', text: 'A' }, { id: 'b', text: 'B' }, { id: 'c', text: 'C' }], correctOptionIds: ['b'], explanationCorrect: '', explanationIncorrect: '' };
    expect(excerptOf(question)).toBe('3 réponses · une bonne réponse');
    expect(excerptOf({ ...question, kind: 'MULTIPLE', correctOptionIds: ['a', 'b'] })).toContain('plusieurs bonnes réponses');
  });
});
