import { validateForPublish } from './course-content';
import { convertLegacyCourse } from './legacy-course-conversion';

const CONTENT = { steps: [{ title: 'Ne cliquez pas', body: 'Ne cliquez sur aucun lien.' }, { title: 'Signalez', body: 'Utilisez le bouton de signalement.' }] };
const QUIZ = { questions: [{ question: 'Que faire en premier ?', options: ['Le transférer', 'Ne pas cliquer et le signaler', 'Répondre'], correctIndex: 1 }] };

describe('convertLegacyCourse', () => {
  it('turns every step into a key point and every question into a single-answer question, in order', () => {
    const { document, problems } = convertLegacyCourse(CONTENT, QUIZ);
    expect(problems).toEqual([]);
    const items = document.sections[0].items;
    expect(items.map((i) => i.type)).toEqual(['KEY_POINT', 'KEY_POINT', 'QUESTION']);
    expect(items[0]).toMatchObject({ title: 'Ne cliquez pas', body: 'Ne cliquez sur aucun lien.' });
    expect(items[1]).toMatchObject({ title: 'Signalez', body: 'Utilisez le bouton de signalement.' });
  });

  it('keeps the options in order and maps correctIndex to the matching option id', () => {
    const question = convertLegacyCourse(CONTENT, QUIZ).document.sections[0].items[2];
    if (question.type !== 'QUESTION') throw new Error('expected a question');
    expect(question.kind).toBe('SINGLE');
    expect(question.options.map((o) => o.text)).toEqual(['Le transférer', 'Ne pas cliquer et le signaler', 'Répondre']);
    expect(question.correctOptionIds).toEqual([question.options[1].id]);
    expect(new Set(question.options.map((o) => o.id)).size).toBe(3);
  });

  it('produces a document that can be published (explanations are only a warning, nothing is invented)', () => {
    const { document } = convertLegacyCourse(CONTENT, QUIZ);
    const result = validateForPublish(document);
    expect(result.blocking).toEqual([]);
    expect(result.warnings).toContain('Une question n’a pas d’explication de feedback complète.');
    const question = document.sections[0].items[2];
    if (question.type === 'QUESTION') expect(question.explanationCorrect).toBe('');
  });

  it('is deterministic, so running it twice gives the same document', () => {
    expect(convertLegacyCourse(CONTENT, QUIZ)).toEqual(convertLegacyCourse(CONTENT, QUIZ));
  });

  it('works for a course with steps only or a quiz only', () => {
    expect(convertLegacyCourse(CONTENT, { questions: [] }).document.sections[0].items).toHaveLength(2);
    expect(convertLegacyCourse({ steps: [] }, QUIZ).document.sections[0].items).toHaveLength(1);
  });

  it.each([
    ['a question whose correctIndex is out of range', { questions: [{ question: 'Q ?', options: ['a', 'b'], correctIndex: 5 }] }],
    ['a question with a single option', { questions: [{ question: 'Q ?', options: ['a'], correctIndex: 0 }] }],
    ['a question with an empty option', { questions: [{ question: 'Q ?', options: ['a', ' '], correctIndex: 0 }] }],
    ['a question without a prompt', { questions: [{ question: '', options: ['a', 'b'], correctIndex: 0 }] }],
    ['a non-integer correctIndex', { questions: [{ question: 'Q ?', options: ['a', 'b'], correctIndex: '1' }] }],
  ])('reports instead of dropping silently: %s', (_name, quiz) => {
    expect(convertLegacyCourse(CONTENT, quiz).problems).toHaveLength(1);
  });

  it('reports a step with neither a title nor a text, and an empty course', () => {
    expect(convertLegacyCourse({ steps: [{ title: '', body: '' }] }, QUIZ).problems).toHaveLength(1);
    expect(convertLegacyCourse({ steps: [] }, { questions: [] }).problems).toEqual(['rien à convertir : ni étape ni question.']);
    expect(convertLegacyCourse(null, undefined).problems.length).toBeGreaterThan(0);
  });

  it('reports a text the Studio would refuse (too long) instead of throwing', () => {
    const { problems } = convertLegacyCourse({ steps: [{ title: 'T', body: 'x'.repeat(5000) }] }, null);
    expect(problems.some((p) => p.startsWith('document invalide'))).toBe(true);
  });
});
