import { describe, expect, it } from 'vitest';
import type { CourseDocument, CourseItem } from './course-content';
import { validateForPublish } from './course-content';
import { analyzeCourse, itemIssues, statusOf } from './course-completion';

const doc = (items: CourseItem[], extra: Partial<CourseDocument> = {}): CourseDocument => ({ version: 1, objectives: ['Un objectif'], sections: [{ id: 's', title: '', items }], ...extra });
const point: CourseItem = { id: 'k', type: 'KEY_POINT', title: 'À retenir', body: 'Un texte.' };
const question = (over: Partial<Extract<CourseItem, { type: 'QUESTION' }>> = {}): CourseItem => ({ id: 'q', type: 'QUESTION', kind: 'SINGLE', prompt: 'Que faites-vous ?', description: '', options: [{ id: 'a', text: 'Je signale' }, { id: 'b', text: 'Je clique' }], correctOptionIds: ['a'], explanationCorrect: 'Oui.', explanationIncorrect: 'Non.', ...over });

describe('itemIssues', () => {
  it('has nothing to say about a complete content', () => {
    expect(itemIssues(point)).toEqual([]);
    expect(itemIssues(question())).toEqual([]);
  });

  it('blocks a question without a right answer — the rule the publication itself applies', () => {
    expect(itemIssues(question({ correctOptionIds: [] }))).toEqual([{ level: 'blocking', message: 'Une question n’a pas de bonne réponse définie.' }]);
  });

  it('flags a missing explanation as a warning, not a blocker', () => {
    const issues = itemIssues(question({ explanationCorrect: '' }));
    expect(issues).toEqual([{ level: 'warning', message: 'Une question n’a pas d’explication de feedback complète.' }]);
    expect(statusOf(issues)).toBe('review');
  });

  it('flags an empty text, a document without file, a video without source, an engagement without statement', () => {
    expect(itemIssues({ id: 's', type: 'SLIDE', title: '', content: '' }).map((i) => i.level)).toEqual(['warning']);
    expect(itemIssues({ id: 'd', type: 'DOCUMENT', title: 'Charte', description: '', assetId: '', fileName: '', fileSize: 0 } as never)[0]).toMatchObject({ level: 'blocking', message: 'Un document n’a pas de fichier : importez un PDF.' });
    expect(itemIssues({ id: 'v', type: 'VIDEO', title: 'V', description: '', source: 'embed', embedUrl: '', assetId: '', captionsAssetId: '', posterUrl: '', transcript: '', mustWatch: false } as never).some((i) => i.level === 'blocking')).toBe(true);
    expect(itemIssues({ id: 'e', type: 'ENGAGEMENT', title: 'E', statement: '', checkboxLabel: '' } as never)[0].level).toBe('blocking');
  });

  it('never reports what only makes sense for a whole course (no objective, no question, order of contents)', () => {
    const messages = itemIssues(point).map((i) => i.message);
    expect(messages).toEqual([]);
    const video = { id: 'v', type: 'VIDEO', title: 'V', description: '', source: 'embed', embedUrl: 'https://www.youtube-nocookie.com/embed/abc', assetId: '', captionsAssetId: '', posterUrl: '', transcript: 'texte', mustWatch: true } as never;
    expect(itemIssues(video).some((i) => /n’est suivie d’aucune question/.test(i.message))).toBe(false);
  });
});

describe('statusOf', () => {
  it('ranks blocking over warning over advice', () => {
    expect(statusOf([])).toBe('ok');
    expect(statusOf([{ level: 'suggestion', message: 'x' }])).toBe('ok');
    expect(statusOf([{ level: 'warning', message: 'x' }])).toBe('review');
    expect(statusOf([{ level: 'warning', message: 'x' }, { level: 'blocking', message: 'y' }])).toBe('todo');
  });
});

describe('analyzeCourse', () => {
  it('agrees with the publication: what it calls blocking is exactly what validateForPublish blocks on', () => {
    const courses = [
      doc([point, question()]),
      doc([point, question({ correctOptionIds: [] })]),
      doc([]),
      doc([point], { objectives: [] }),
      doc([question({ explanationIncorrect: '' }), { id: 'e', type: 'ENGAGEMENT', title: '', statement: '', checkboxLabel: '' } as never]),
      doc([point], { settings: { requireFinalAssessment: true } }),
    ];
    for (const course of courses) {
      const published = validateForPublish(course);
      const analysis = analyzeCourse(course);
      expect(analysis.blocking.map((i) => i.message).sort()).toEqual([...published.blocking].sort());
      expect(analysis.warnings.map((i) => i.message).sort()).toEqual([...published.warnings].sort());
      expect(analysis.publishable).toBe(published.blocking.length === 0);
    }
  });

  it('attaches each issue to its content, and the course-wide ones to no content', () => {
    const analysis = analyzeCourse(doc([point, question({ correctOptionIds: [] })], { objectives: [] }));
    expect(analysis.byItem.get('q')?.[0].message).toBe('Une question n’a pas de bonne réponse définie.');
    expect(analysis.byItem.has('k')).toBe(false);
    expect(analysis.issues.find((i) => /objectif/.test(i.message))?.itemId).toBeUndefined();
    expect(analysis.issues.find((i) => /bonne réponse/.test(i.message))?.itemId).toBe('q');
  });

  it('counts the contents that are ready', () => {
    const analysis = analyzeCourse(doc([point, question({ correctOptionIds: [] }), question({ id: 'q2', explanationCorrect: '' })]));
    expect(analysis).toMatchObject({ total: 3, ready: 2, publishable: false });
  });

  it('says a complete course is publishable', () => {
    expect(analyzeCourse(doc([point, question()]))).toMatchObject({ total: 2, ready: 2, publishable: true, blocking: [] });
  });

  it('puts a course with no content at the course level', () => {
    const analysis = analyzeCourse(doc([]));
    expect(analysis.blocking).toEqual([{ level: 'blocking', message: 'Ajoutez au moins un contenu à votre formation.' }]);
    expect(analysis.total).toBe(0);
  });
});
