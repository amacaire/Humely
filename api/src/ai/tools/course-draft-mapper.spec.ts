import { validateCourseDocument } from '../../training/course-content';
import { buildCourseDocument, type RawCourse } from './course-draft-mapper';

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
