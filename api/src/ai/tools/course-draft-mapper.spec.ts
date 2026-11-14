import { validateCourseDocument } from '../../training/course-content';
import { buildCourseDocument, fit, parseJsonLeniently, splitLongPrompt, type RawCourse } from './course-draft-mapper';

describe('buildCourseDocument', () => {
  it('maps every item type and produces a document that passes the real validator', () => {
    const input: RawCourse = {
      objectives: ['Reconnaître un e-mail suspect'],
      sections: [
        {
          title: 'Introduction',
          items: [
            { type: 'SLIDE', title: 'Bienvenue', content: '<p>Bonjour</p>' },
            { type: 'KEY_POINT', title: 'À retenir', body: 'Ne cliquez jamais sans vérifier.' },
            { type: 'SECURITY_TIP', title: 'Conseil', body: 'Vérifiez le domaine.' },
            { type: 'CHECKLIST', title: 'Checklist', lines: ['Vérifier l’expéditeur', 'Survoler le lien'] },
            { type: 'SUMMARY', title: 'Résumé', points: ['Point 1', 'Point 2'] },
            {
              type: 'QUESTION', questionKind: 'SINGLE', prompt: 'Que faire ?',
              options: [{ text: 'Cliquer', correct: false }, { text: 'Vérifier', correct: true }],
              explanationCorrect: 'Bien joué', explanationIncorrect: 'Non',
            },
            { type: 'QUESTION', questionKind: 'TRUE_FALSE', prompt: 'Le phishing existe-t-il ?', correctAnswer: true },
          ],
        },
      ],
    };

    const doc = buildCourseDocument(input);
    expect(() => validateCourseDocument(doc)).not.toThrow();
    expect(doc.sections).toHaveLength(1);
    expect(doc.sections[0].items).toHaveLength(7);
  });

  it('gives every item and section a unique, non-empty id', () => {
    const input: RawCourse = { sections: [{ title: 'A', items: [{ type: 'SLIDE' }, { type: 'SLIDE' }] }, { title: 'B', items: [{ type: 'SLIDE' }] }] };
    const doc = buildCourseDocument(input);
    const ids = [...doc.sections.map((s) => s.id), ...doc.sections.flatMap((s) => s.items.map((i) => i.id))];
    expect(new Set(ids).size).toBe(ids.length);
    expect(ids.every((id) => id.length > 0)).toBe(true);
  });

  it('computes correctOptionIds from the "correct" flag for a SINGLE/MULTIPLE question', () => {
    const doc = buildCourseDocument({
      sections: [{ title: 'S', items: [{
        type: 'QUESTION', questionKind: 'MULTIPLE', prompt: 'P',
        options: [{ text: 'a', correct: true }, { text: 'b', correct: false }, { text: 'c', correct: true }],
      }] }],
    });
    const question = doc.sections[0].items[0];
    if (question.type !== 'QUESTION') throw new Error('expected a QUESTION item');
    expect(question.options).toHaveLength(3);
    expect(question.correctOptionIds).toHaveLength(2);
    expect(question.correctOptionIds).toContain(question.options[0].id);
    expect(question.correctOptionIds).toContain(question.options[2].id);
  });

  it('fixes TRUE_FALSE options to the real id/text pair the validator expects, regardless of input', () => {
    const doc = buildCourseDocument({ sections: [{ title: 'S', items: [{ type: 'QUESTION', questionKind: 'TRUE_FALSE', prompt: 'P', correctAnswer: false }] }] });
    const question = doc.sections[0].items[0];
    if (question.type !== 'QUESTION') throw new Error('expected a QUESTION item');
    expect(question.options).toEqual([{ id: 'true', text: 'Vrai' }, { id: 'false', text: 'Faux' }]);
    expect(question.correctOptionIds).toEqual(['false']);
  });

  it('defaults an unknown or missing item type to SLIDE rather than throwing', () => {
    const doc = buildCourseDocument({ sections: [{ title: 'S', items: [{ type: 'EMAIL_HOTSPOT', title: 'X' }, {}] }] });
    expect(doc.sections[0].items.every((i) => i.type === 'SLIDE')).toBe(true);
  });

  it('tolerates empty/garbage input without throwing, producing an empty but valid document', () => {
    for (const raw of [{}, { sections: 'nope' }, { sections: [{ items: 'nope' }] }] as RawCourse[]) {
      expect(() => validateCourseDocument(buildCourseDocument(raw))).not.toThrow();
    }
  });
});

describe('a model that double-encodes its nested arrays', () => {
  const sectionItems = [{ type: 'KEY_POINT', title: 'Vérifiez l’expéditeur', body: 'Contrôlez le domaine réel.' }, { type: 'QUESTION', questionKind: 'SINGLE', prompt: 'Que faites-vous ?', options: [{ text: 'Je signale', correct: true }, { text: 'Je clique', correct: false }], explanationCorrect: 'Oui', explanationIncorrect: 'Non' }];

  it('reads "sections" given as JSON text exactly like the real array', () => {
    const plain = buildCourseDocument({ title: 'T', sections: [{ title: 'S', items: sectionItems }] });
    const encoded = buildCourseDocument({ title: 'T', sections: JSON.stringify([{ title: 'S', items: sectionItems }]) });
    expect(encoded).toEqual(plain);
    expect(encoded.sections[0].items).toHaveLength(2);
  });

  it('decodes at every level: a section as text, its items as text, an item as text, its options as text, string lists as text', () => {
    const doc = buildCourseDocument({
      objectives: JSON.stringify(['Reconnaître un faux e-mail']),
      sections: [JSON.stringify({ title: 'S', items: JSON.stringify([JSON.stringify(sectionItems[0]), { ...sectionItems[1], options: JSON.stringify(sectionItems[1].options) }, JSON.stringify({ type: 'CHECKLIST', title: 'À vérifier', lines: JSON.stringify(['a', 'b']) })]) })],
    });
    expect(doc.objectives).toEqual(['Reconnaître un faux e-mail']);
    expect(doc.sections[0].items.map((i) => i.type)).toEqual(['KEY_POINT', 'QUESTION', 'CHECKLIST']);
    const q = doc.sections[0].items[1];
    expect(q.type === 'QUESTION' && q.options.length).toBe(2);
    const list = doc.sections[0].items[2];
    expect(list.type === 'CHECKLIST' && list.items).toEqual(['a', 'b']);
  });

  it('leaves text that is not JSON of the expected kind alone, so it is still treated as malformed', () => {
    expect(buildCourseDocument({ title: 'T', sections: 'pas du JSON' }).sections).toEqual([]);
    expect(buildCourseDocument({ title: 'T', sections: '{"title":"un objet, pas un tableau"}' }).sections).toEqual([]);
    expect(buildCourseDocument({ title: 'T', sections: '[1, 2' }).sections).toEqual([]);
  });
});

describe('fit and splitLongPrompt', () => {
  it('leaves a text within its limit alone and shortens a longer one at a word boundary', () => {
    expect(fit('court', 200)).toBe('court');
    const cut = fit('mot '.repeat(100), 50);
    expect(cut.length).toBeLessThanOrEqual(50);
    expect(cut.endsWith('…')).toBe(true);
    expect(cut).not.toMatch(/mo…$/);
  });

  it('keeps a short question as it is, and puts the situation given separately in the question\'s context', () => {
    expect(splitLongPrompt('Que faites-vous ?', 'Un e-mail urgent arrive.')).toEqual({ prompt: 'Que faites-vous ?', description: 'Un e-mail urgent arrive.' });
  });

  it('turns a question that is too long into a short question plus its situation (the last sentence is the question)', () => {
    const situation = 'Vous recevez un e-mail de votre directeur qui demande de régler tout de suite une facture inhabituelle. ' + 'Il insiste et répète que c’est confidentiel. '.repeat(3);
    const { prompt, description } = splitLongPrompt(`${situation}Que faites-vous en premier ?`, '');
    expect(prompt).toBe('Que faites-vous en premier ?');
    expect(description.startsWith('Vous recevez un e-mail de votre directeur')).toBe(true);
    expect(description).not.toContain('Que faites-vous en premier');
  });

  it('shortens a long text with no usable last sentence instead of failing', () => {
    const { prompt } = splitLongPrompt('x'.repeat(500), '');
    expect(prompt.length).toBeLessThanOrEqual(200);
  });
});

describe('buildCourseDocument stays within the studio\'s limits', () => {
  it('makes a long scenario question valid instead of failing the whole proposal', () => {
    const long = `${'Vous recevez un message très détaillé de la direction. '.repeat(6)}Que faites-vous ?`;
    const doc = buildCourseDocument({ title: 'T', sections: [{ title: 'S', items: [{ type: 'QUESTION', questionKind: 'SINGLE', prompt: long, context: '', options: [{ text: 'Je signale', correct: true }, { text: 'Je clique', correct: false }], explanationCorrect: 'a', explanationIncorrect: 'b' }] }] });
    const q = doc.sections[0].items[0];
    expect(q.type === 'QUESTION' && q.prompt).toBe('Que faites-vous ?');
    expect(() => validateCourseDocument(doc)).not.toThrow();
  });

  it('caps objectives and lines to the studio\'s counts and lengths', () => {
    const doc = buildCourseDocument({ title: 'T', objectives: Array.from({ length: 20 }, (_, i) => `Objectif ${i} ${'x'.repeat(400)}`), sections: [{ title: 'S', items: [{ type: 'CHECKLIST', title: 'C', lines: Array.from({ length: 30 }, (_, i) => `ligne ${i}`) }] }] });
    expect(doc.objectives).toHaveLength(12);
    expect(doc.objectives.every((o) => o.length <= 300)).toBe(true);
    const list = doc.sections[0].items[0];
    expect(list.type === 'CHECKLIST' && list.items).toHaveLength(12);
    expect(() => validateCourseDocument(doc)).not.toThrow();
  });
});

describe('parseJsonLeniently', () => {
  it('parses valid JSON as it is', () => expect(parseJsonLeniently('[{"a":1}]')).toEqual([{ a: 1 }]));

  it('adds the closing brackets a model forgot, and nothing else', () => {
    expect(parseJsonLeniently('[{"title":"S","items":[{"type":"SLIDE"}]}')).toEqual([{ title: 'S', items: [{ type: 'SLIDE' }] }]);
    expect(parseJsonLeniently('[{"a":"un ] dans une chaîne"}')).toEqual([{ a: 'un ] dans une chaîne' }]);
  });

  it('gives up on anything broken elsewhere', () => {
    expect(parseJsonLeniently('[{"a":1,}]')).toBeUndefined();
    expect(parseJsonLeniently('[{"a":"non terminée')).toBeUndefined();
    expect(parseJsonLeniently('[1, 2}')).toBeUndefined();
  });
});
