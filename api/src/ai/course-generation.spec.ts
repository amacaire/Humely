import type { CourseSection } from '../training/course-content';
import { classifySource, courseText, limitSource, generationParameters, mapGeneration, normalizeForMatch, quoteInSource } from './course-generation';

const SOURCE = 'La politique impose des mots de passe d’au moins douze caractères.\nTout message suspect doit être signalé au service informatique sans l’ouvrir.';
const raw = (items: unknown[], extra: object = {}) => ({ title: 'Cours', description: 'D', objectives: ['Savoir signaler'], sections: [{ title: 'Partie', items }], ...extra });
const slide = (source?: string) => ({ type: 'SLIDE', title: 'S', content: '<p>x</p>', ...(source === undefined ? {} : { source }) });
const question = (source?: string) => ({ type: 'QUESTION', questionKind: 'SINGLE', prompt: 'Q ?', options: [{ text: 'A', correct: true }, { text: 'B', correct: false }], explanationCorrect: 'ok', explanationIncorrect: 'ko', ...(source === undefined ? {} : { source }) });

describe('quote verification', () => {
  it('normalises case, spacing, line breaks, dashes and apostrophes', () => {
    expect(normalizeForMatch('  Mots-de-passe\n d’au   moins ')).toBe('mots de passe d au moins');
  });
  it('finds a quote even after the PDF wrapped its lines', () => {
    expect(quoteInSource('mots de passe d’au moins douze caractères', SOURCE)).toBe(true);
    expect(quoteInSource('Tout message suspect doit être signalé au service informatique', SOURCE)).toBe(true);
    expect(quoteInSource('signalé au service\ninformatique sans l’ouvrir', SOURCE)).toBe(true);
  });
  it('refuses an invented, altered or too short quote', () => {
    expect(quoteInSource('les mots de passe doivent changer tous les mois', SOURCE)).toBe(false);
    expect(quoteInSource('au moins quinze caractères', SOURCE)).toBe(false);
    expect(quoteInSource('mots', SOURCE)).toBe(false);
    expect(quoteInSource('', SOURCE)).toBe(false);
  });
});

describe('mapGeneration', () => {
  it('turns the answer into a valid course fragment with unique ids, whatever the instruction-only case', () => {
    const a = mapGeneration(raw([slide(), question()]), null, 'aaa');
    const b = mapGeneration(raw([slide(), question()]), null, 'bbb');
    expect(a.itemCount).toBe(2);
    expect(a.sources).toEqual({});
    const ids = (g: typeof a) => g.sections.flatMap((s) => [s.id, ...s.items.map((i) => i.id)]);
    expect(ids(a).some((id) => ids(b).includes(id))).toBe(false);
    const q = a.sections[0].items[1] as { options: { id: string }[]; correctOptionIds: string[] };
    expect(q.correctOptionIds.every((id) => q.options.some((o) => o.id === id))).toBe(true);
  });
  it('checks each content\'s quote against the document and flags a quote that is not in it', () => {
    const g = mapGeneration(raw([slide('mots de passe d’au moins douze caractères'), slide('une phrase inventée par le modèle'), slide()]), SOURCE, 'x');
    const items = g.sections[0].items;
    expect(g.sources[items[0].id]).toEqual({ quote: 'mots de passe d’au moins douze caractères', verified: true });
    expect(g.sources[items[1].id].verified).toBe(false);
    expect(g.sources[items[2].id]).toBeUndefined(); // no quote = an example the model made up, nothing to verify
    expect(g.ambiguities.join(' ')).toMatch(/1 contenu cite le document de façon inexacte/);
  });
  it('pairs each quote with its content even when the model returned the sections as JSON text', () => {
    const inner = [{ title: 'P', items: [{ type: 'SLIDE', title: 'S', content: '<p>x</p>', source: 'mots de passe d’au moins douze caractères' }] }];
    const g = mapGeneration({ title: 'T', sections: JSON.stringify(inner) } as never, SOURCE, 'x');
    expect(g.itemCount).toBe(1);
    expect(g.sources[g.sections[0].items[0].id]).toEqual({ quote: 'mots de passe d’au moins douze caractères', verified: true });
  });
  it('removes one content the studio would refuse and keeps the others, saying which and why', () => {
    const bad = { type: 'QUESTION', questionKind: 'SINGLE', prompt: 'Une question mal formée ?', options: [{ text: 'Seule réponse', correct: true }] };
    const g = mapGeneration(raw([slide(), bad, question()]), null, 'x');
    expect(g.itemCount).toBe(2);
    expect(g.rejected).toHaveLength(1);
    expect(g.rejected[0]).toMatchObject({ label: 'Une question mal formée ?' });
    expect(g.rejected[0].message).toMatch(/Format invalide/);
  });
  it('carries the model\'s own doubts over, ignoring anything that is not text', () => {
    const g = mapGeneration(raw([slide('Tout message suspect doit être signalé')], { ambiguities: ['La durée de conservation n’est pas précisée', 3, '  ', null] }), SOURCE, 'x');
    expect(g.ambiguities).toEqual(['La durée de conservation n’est pas précisée']);
  });
  it('says so when a document was given but nothing in the answer can be checked against it', () => {
    const g = mapGeneration(raw([slide(), question()]), SOURCE, 'x');
    expect(g.sources).toEqual({});
    expect(g.ambiguities.join(' ')).toMatch(/Aucun contenu ne s’appuie sur une citation vérifiable/);
  });
  it('without a document there is nothing to verify, hence no source flag', () => {
    const g = mapGeneration(raw([slide('whatever')]), null, 'x');
    expect(g.sources).toEqual({});
    expect(g.ambiguities).toEqual([]);
  });
  it('an answer with nothing the studio accepts maps to no content at all, every refusal reported', () => {
    const g = mapGeneration(raw([{ type: 'QUESTION', questionKind: 'SINGLE', prompt: 'Q', options: Array.from({ length: 9 }, () => ({ text: 'x', correct: false })) }]), null, 'x');
    expect(g.itemCount).toBe(0);
    expect(g.rejected).toHaveLength(1);
  });
  it('questionsOnly keeps the questions (at most ten) in one section, and drops everything else', () => {
    const many = Array.from({ length: 14 }, () => question());
    const g = mapGeneration(raw([slide(), ...many]), null, 'q', { questionsOnly: true });
    expect(g.itemCount).toBe(10);
    expect(g.sections).toHaveLength(1);
    expect(g.sections[0].items.every((i) => i.type === 'QUESTION')).toBe(true);
    expect(g.objectives).toEqual([]);
  });
  it('keeps each content\'s own quote when slides are filtered out (questionsOnly)', () => {
    const g = mapGeneration(raw([slide('Tout message suspect doit être signalé'), question('mots de passe d’au moins douze caractères'), question()]), SOURCE, 'q', { questionsOnly: true });
    const [first, second] = g.sections[0].items;
    expect(g.sources[first.id].verified).toBe(true); // the first question's quote, not the slide's
    expect(g.sources[second.id]).toBeUndefined();
  });
});

describe('generationParameters', () => {
  it('adds the source quote and the ambiguities only when there is a document, without touching the shared schema', () => {
    const withSource = generationParameters(true) as any;
    const without = generationParameters(false) as any;
    expect(withSource.properties.sections.items.properties.items.items.properties.source).toBeDefined();
    expect(without.properties.sections.items.properties.items.items.properties.source).toBeUndefined();
    expect(withSource.properties.ambiguities).toBeDefined();
    expect(generationParameters(false)).toEqual(without); // a second call is not polluted by the first
  });
});

describe('courseText', () => {
  it('collects the teaching text in reading order, without markup, and skips exercises', () => {
    const sections: CourseSection[] = [{ id: 's', title: '', items: [
      { id: 'a', type: 'SLIDE', title: 'Intro', content: '<p>Bonjour <b>tous</b></p>' },
      { id: 'b', type: 'KEY_POINT', title: 'Retenir', body: 'Signalez.' },
      { id: 'c', type: 'PASSWORD_SIMULATOR', title: 'Sim', intro: 'x', debrief: '' },
      { id: 'd', type: 'VIDEO', title: 'Vidéo', description: '', source: 'embed', assetId: '', embedUrl: '', posterUrl: '', captionsAssetId: '', transcript: 'Texte de la vidéo.', mustWatch: false },
    ] }];
    expect(courseText(sections)).toBe('Intro. Bonjour tous\n\nRetenir. Signalez.\n\nVidéo. Texte de la vidéo.');
  });
});

describe('source documents', () => {
  it('recognises a PDF, plain text, and refuses the rest by content', () => {
    expect(classifySource(Buffer.from('%PDF-1.7\n...'))).toBe('pdf');
    expect(classifySource(Buffer.from('# Politique\nUtilisez des mots de passe longs. é à ç'))).toBe('text');
    expect(classifySource(Buffer.from([0x4d, 0x5a, 0x90, 0x00, 0x03]))).toBeNull(); // an executable (has NUL)
    expect(classifySource(Buffer.from([0xff, 0xfe, 0xfd, 0xc3, 0x28]))).toBeNull(); // not UTF-8
    expect(classifySource(Buffer.alloc(0))).toBeNull();
  });
  it('limits a long source and says so; leaves a short one alone, tidied', () => {
    expect(limitSource('a  b\r\n\r\n\r\n\r\nc')).toEqual({ text: 'a b\n\nc', truncated: false });
    const long = limitSource('x'.repeat(70_000));
    expect(long.truncated).toBe(true);
    expect(long.text.length).toBe(60_000);
  });
});
