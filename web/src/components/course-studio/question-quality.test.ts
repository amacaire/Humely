import { describe, expect, it } from 'vitest';
import { createQuestion, type QuestionItem } from '../../lib/course-content';
import { itemIssues } from '../../lib/course-completion';
import { isComplete, requirements, tips } from './question-quality';

const make = (changes: Partial<QuestionItem> = {}): QuestionItem => ({ ...createQuestion('SINGLE'), prompt: 'Que faites-vous ?', options: [{ id: 'a', text: 'Je vérifie' }, { id: 'b', text: 'Je clique' }], correctOptionIds: ['a'], explanationCorrect: 'Oui', explanationIncorrect: 'Non', ...changes });

describe('requirements', () => {
  it('names each missing piece in plain words', () => {
    const r = requirements(make({ prompt: ' ', options: [{ id: 'a', text: 'x' }, { id: 'b', text: '' }, { id: 'c', text: '' }], correctOptionIds: [] }));
    expect(r.filter((x) => !x.done).map((x) => x.id)).toEqual(['prompt', 'answers', 'correct']);
    expect(r.find((x) => x.id === 'answers')!.todo).toBe('2 réponses sans texte : rédigez-les ou supprimez-les.');
  });
  it('is all done for a complete question', () => { expect(requirements(make()).every((x) => x.done)).toBe(true); expect(isComplete(make())).toBe(true); });
  it('does not ask for a correct answer on an ordering question, nor for text on true/false', () => {
    expect(requirements(make({ kind: 'ORDERING', correctOptionIds: [] })).map((x) => x.id)).toEqual(['prompt', 'answers']);
    expect(requirements(make({ kind: 'TRUE_FALSE', options: [{ id: 'true', text: 'Vrai' }, { id: 'false', text: 'Faux' }], correctOptionIds: ['true'] })).every((x) => x.done)).toBe(true);
  });
  it('agrees with the publication rules: a question blocks the publication exactly when a requirement is missing', () => {
    const cases: QuestionItem[] = [make(), make({ prompt: '' }), make({ correctOptionIds: [] }), make({ options: [{ id: 'a', text: 'x' }, { id: 'b', text: ' ' }] }), make({ kind: 'MULTIPLE', correctOptionIds: [] }), make({ kind: 'MULTIPLE', correctOptionIds: ['a', 'b'] }), make({ kind: 'ORDERING', correctOptionIds: ['a', 'b'] }), make({ kind: 'TRUE_FALSE', options: [{ id: 'true', text: 'Vrai' }, { id: 'false', text: 'Faux' }], correctOptionIds: ['false'] }), createQuestion('SINGLE')];
    for (const item of cases) {
      const blocking = itemIssues(item).some((i) => i.level === 'blocking');
      // An ordering question stores its own order as its answer (the editor keeps it so); the publication rule reads that.
      expect(isComplete(item), JSON.stringify(item)).toBe(!blocking);
    }
  });
});

describe('tips', () => {
  it('is quiet for a good question', () => expect(tips(make())).toEqual([]));
  it('asks for the explanation, first', () => {
    expect(tips(make({ explanationCorrect: '', explanationIncorrect: '' }))[0]).toContain('Ajoutez une explication');
    expect(tips(make({ explanationIncorrect: '' }))[0]).toContain('Complétez l’explication');
  });
  it('spots identical answers and catch-all answers', () => {
    expect(tips(make({ options: [{ id: 'a', text: 'Je vérifie.' }, { id: 'b', text: ' je  vérifie' }] }))).toContain('Deux réponses sont identiques : rendez-les distinctes.');
    expect(tips(make({ options: [{ id: 'a', text: 'Je vérifie' }, { id: 'b', text: 'Toutes les réponses ci-dessus' }] })).some((t) => t.includes('toutes les réponses'))).toBe(true);
  });
  it('spots a correct answer that is much longer than the others, but only for a real sentence', () => {
    const long = 'Je vérifie la demande par un autre canal avant d’agir, en appelant mon directeur';
    expect(tips(make({ options: [{ id: 'a', text: long }, { id: 'b', text: 'Je clique' }, { id: 'c', text: 'Je réponds' }] })).some((t) => t.includes('nettement plus longue'))).toBe(true);
    expect(tips(make({ options: [{ id: 'a', text: 'Je vérifie bien' }, { id: 'b', text: 'Je' }] })).some((t) => t.includes('plus longue'))).toBe(false);
  });
  it('flags a multiple question where everything, or only one answer, is correct', () => {
    expect(tips(make({ kind: 'MULTIPLE', correctOptionIds: ['a', 'b'] })).some((t) => t.includes('n’évalue rien'))).toBe(true);
    expect(tips(make({ kind: 'MULTIPLE', correctOptionIds: ['a'] })).some((t) => t.includes('choix unique'))).toBe(true);
  });
  it('flags a hint that gives the answer away', () => expect(tips(make({ hint: 'Pensez à : je vérifie, toujours.' })).some((t) => t.includes('L’indice contient'))).toBe(true));
  it('shows at most three', () => expect(tips(make({ explanationCorrect: '', explanationIncorrect: '', hint: 'je vérifie', options: [{ id: 'a', text: 'Je vérifie' }, { id: 'b', text: 'je vérifie' }, { id: 'c', text: 'Toutes les réponses' }] })).length).toBeLessThanOrEqual(3));
});
