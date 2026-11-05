import { describe, expect, it } from 'vitest';
import {
  createChecklist, createKeyPoint, createQuestion, createSection, createSecurityTip, createSlide, createSummary,
  emptyCourseDocument, isHttpsImageUrl, validateForPublish, type CourseDocument,
} from './course-content';

describe('factories always produce something already valid to insert', () => {
  it('creates a blank slide (title + empty rich content), with distinct ids', () => {
    const a = createSlide();
    const b = createSlide();
    expect(a.id).not.toBe(b.id);
    expect(a).toMatchObject({ type: 'SLIDE', title: '', content: '' });
  });
  it('creates a TRUE_FALSE question with the fixed Vrai/Faux pair, and SINGLE/MULTIPLE with two blank options', () => {
    expect(createQuestion('TRUE_FALSE').options).toEqual([{ id: 'true', text: 'Vrai' }, { id: 'false', text: 'Faux' }]);
    expect(createQuestion('SINGLE').options).toHaveLength(2);
    expect(createQuestion().correctOptionIds).toEqual([]);
  });
  it('creates a section, key point, security tip, checklist and summary that all pass shape expectations', () => {
    expect(createSection()).toMatchObject({ title: '', items: [] });
    expect(createKeyPoint()).toMatchObject({ type: 'KEY_POINT', title: '', body: '' });
    expect(createSecurityTip()).toMatchObject({ type: 'SECURITY_TIP' });
    expect(createChecklist().items).toEqual(['']);
    expect(createSummary().points).toEqual(['']);
  });
});

describe('isHttpsImageUrl', () => {
  it('requires https specifically', () => {
    expect(isHttpsImageUrl('https://example.com/a.png')).toBe(true);
    expect(isHttpsImageUrl('http://example.com/a.png')).toBe(false);
    expect(isHttpsImageUrl('javascript:alert(1)')).toBe(false);
    expect(isHttpsImageUrl('  ')).toBe(false);
  });
});

describe('validateForPublish (client checklist)', () => {
  it('blocks a freshly added, still blank question', () => {
    const doc: CourseDocument = { version: 1, objectives: [], sections: [{ ...createSection(), items: [createQuestion()] }] };
    expect(validateForPublish(doc).blocking).toEqual(['Une question n’a pas d’intitulé.', 'Une question a une réponse sans texte.', 'Une question n’a pas de bonne réponse définie.']);
  });

  const withOneSlide: CourseDocument = { version: 1, objectives: [], sections: [{ id: 's', title: 'x', items: [createSlide()] }] };

  it('blocks only on genuinely empty content, matching the server’s own rule', () => {
    expect(validateForPublish(emptyCourseDocument()).blocking).toEqual(['Ajoutez au moins un contenu à votre formation.']);
    expect(validateForPublish(withOneSlide).blocking).toEqual([]);
  });
  it('warns, never blocks, on missing objectives and missing questions', () => {
    const result = validateForPublish(withOneSlide);
    expect(result.warnings).toContain('Aucun objectif pédagogique défini.');
    expect(result.warnings).toContain('Aucune question interactive : envisagez d’ajouter un QCM.');
  });
  it('has zero warnings for a complete course', () => {
    const q = createQuestion();
    q.prompt = 'p'; q.options.forEach((o, i) => { o.text = `Réponse ${i}`; }); q.correctOptionIds = [q.options[0].id]; q.explanationCorrect = 'ok'; q.explanationIncorrect = 'ko';
    const complete: CourseDocument = { version: 1, objectives: ['Objectif'], sections: [{ id: 's', title: 'x', items: [withOneSlide.sections[0].items[0], q] }] };
    expect(validateForPublish(complete)).toEqual({ blocking: [], warnings: [] });
  });
});
