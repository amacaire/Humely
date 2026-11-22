import { describe, expect, it } from 'vitest';
import {
  createAssociation, createChecklist, createEngagement, createKeyPoint, createQuestion, createSection, createSecurityTip, createSlide, createSummary,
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
    const complete: CourseDocument = { version: 1, objectives: ['Objectif'], sections: [{ id: 's', title: 'x', items: [{ ...withOneSlide.sections[0].items[0], title: 'Titre', content: '<p>Contenu</p>' } as CourseDocument['sections'][0]['items'][0], q] }] };
    expect(validateForPublish(complete)).toEqual({ blocking: [], warnings: [], suggestions: [] });
  });
});

describe('ENGAGEMENT item', () => {
  const docWith = (item: ReturnType<typeof createEngagement>): CourseDocument => ({ ...emptyCourseDocument(), sections: [{ id: 's', title: '', items: [item] }] });
  it('is created empty, with its own title', () => {
    expect(createEngagement()).toMatchObject({ type: 'ENGAGEMENT', title: 'Engagement', statement: '', checkboxLabel: '' });
  });
  it('blocks publication without a text (same rule and message as the API) and only warns without a title', () => {
    expect(validateForPublish(docWith(createEngagement())).blocking.join(' ')).toMatch(/Un engagement n’a pas de texte/);
    const ok = validateForPublish(docWith({ ...createEngagement(), statement: 'Je signale.', title: '' }));
    expect(ok.blocking).toEqual([]);
    expect(ok.warnings.join(' ')).toMatch(/pas de titre/);
  });
});

describe('ASSOCIATION item (elements to link)', () => {
  const docWith = (item: ReturnType<typeof createAssociation>): CourseDocument => ({ ...emptyCourseDocument(), sections: [{ id: 's', title: '', items: [item] }] });
  const filled = (...texts: Array<[string, string]>) => ({ ...createAssociation(), title: 'Notions', pairs: texts.map(([left, right], i) => ({ id: `p${i}`, left, right })) });
  it('is created with two empty pairs and a default instruction', () => {
    const item = createAssociation();
    expect(item).toMatchObject({ type: 'ASSOCIATION', title: '' });
    expect(item.pairs).toHaveLength(2);
    expect(item.instruction).not.toBe('');
    expect(new Set(item.pairs.map((p) => p.id)).size).toBe(2);
  });
  it('blocks an unfinished exercise (same rules and messages as the API)', () => {
    expect(validateForPublish(docWith(createAssociation())).blocking.join(' ')).toMatch(/côté sans texte/);
    expect(validateForPublish(docWith(filled(['A', 'B']))).blocking.join(' ')).toMatch(/au moins 2 paires/);
  });
  it('blocks the same text twice on one side, whatever the case or the spaces', () => {
    expect(validateForPublish(docWith(filled(['A', 'x'], ['B', ' X ']))).blocking.join(' ')).toMatch(/deux éléments identiques/);
    expect(validateForPublish(docWith(filled(['a', 'x'], [' A', 'y']))).blocking.join(' ')).toMatch(/deux éléments identiques/);
  });
  it('publishes a complete exercise, and only warns without a title', () => {
    expect(validateForPublish(docWith(filled(['Hameçonnage', 'Message imitant un tiers'], ['Rançongiciel', 'Logiciel qui chiffre les fichiers']))).blocking).toEqual([]);
    const untitled = validateForPublish(docWith({ ...filled(['A', 'a'], ['B', 'b']), title: '' }));
    expect(untitled.blocking).toEqual([]);
    expect(untitled.warnings.join(' ')).toMatch(/pas de titre/);
  });
});

describe('quality control: warnings and suggestions', () => {
  const slide = (over: object) => ({ id: 's', type: 'SLIDE', title: 'T', content: '<p>Texte</p>', ...over });
  const q = { id: 'q', type: 'QUESTION', kind: 'SINGLE', prompt: 'Q ?', description: '', options: [{ id: 'a', text: 'A' }, { id: 'b', text: 'B' }], correctOptionIds: ['a'], explanationCorrect: 'x', explanationIncorrect: 'y' };
  const docOf = (items: unknown[], extra: object = {}) => ({ version: 1, objectives: ['Savoir'], sections: [{ id: 'sec', title: '', items }], ...extra });
  const check = (d: unknown) => validateForPublish(d as CourseDocument);

  it('warns about an empty slide, but a slide with only a title or only an image is fine', () => {
    expect(check(docOf([slide({ title: '', content: '' }), q])).warnings.join(' ')).toMatch(/diapositive est vide/);
    expect(check(docOf([slide({ title: 'Titre', content: '' }), q])).warnings.join(' ')).not.toMatch(/vide/);
    expect(check(docOf([slide({ title: '', content: '<p><img src="https://example.com/a.png"></p>' }), q])).warnings.join(' ')).not.toMatch(/vide/);
  });
  it('warns about a link without an address, not about a normal one', () => {
    expect(check(docOf([slide({ content: '<p><a>ici</a></p>' }), q])).warnings.join(' ')).toMatch(/lien/);
    expect(check(docOf([slide({ content: '<p><a href="">ici</a></p>' }), q])).warnings.join(' ')).toMatch(/lien/);
    expect(check(docOf([slide({ content: '<p><a href="https://example.com">ici</a></p>' }), q])).warnings.join(' ')).not.toMatch(/lien/);
  });
  it('warns about a passing score with nothing to score', () => {
    expect(check(docOf([slide({})], { settings: { passingScore: 80 } })).warnings.join(' ')).toMatch(/score minimum/);
    expect(check(docOf([slide({}), q], { settings: { passingScore: 80 } })).warnings.join(' ')).not.toMatch(/score minimum/);
  });
  it('only suggests (never blocks) for a very long slide, a long run of reading and an unquestioned video', () => {
    const long = check(docOf([slide({ content: `<p>${'mot '.repeat(600)}</p>` }), q]));
    expect(long.suggestions.join(' ')).toMatch(/très longue/);
    expect(long.blocking).toEqual([]);
    const run = check(docOf([...Array.from({ length: 9 }, (_, i) => slide({ id: `r${i}` })), q]));
    expect(run.suggestions.join(' ')).toMatch(/huit contenus de lecture/);
    expect(check(docOf([...Array.from({ length: 8 }, (_, i) => slide({ id: `r${i}` })), q])).suggestions.join(' ')).not.toMatch(/huit/);
    const video = { id: 'v', type: 'VIDEO', title: 'V', description: '', source: 'embed', assetId: '', embedUrl: 'https://youtu.be/dQw4w9WgXcQ', posterUrl: '', captionsAssetId: '', transcript: 'x', mustWatch: true };
    expect(check(docOf([video])).suggestions.join(' ')).toMatch(/aucune question/);
    expect(check(docOf([video, q])).suggestions.join(' ')).not.toMatch(/aucune question/);
  });
});
