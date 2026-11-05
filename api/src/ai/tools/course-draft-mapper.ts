// Pure, dependency-free (no @nestjs/common import — see CreateCourseDraftTool's own comment on why
// that matters for Jest in this project) mapping from the model's loose tool input to a real
// CourseDocument. Kept separate from create-course-draft.tool.ts so this logic — the part most worth
// testing — can actually be unit-tested.

import type { CourseDocument, CourseItem, CourseSection, QuestionKind } from '../../training/course-content';

export type RawOption = { text?: unknown; correct?: unknown };
export type RawItem = {
  type?: unknown; title?: unknown; content?: unknown; body?: unknown; lines?: unknown; points?: unknown;
  questionKind?: unknown; prompt?: unknown; options?: unknown; correctAnswer?: unknown;
  explanationCorrect?: unknown; explanationIncorrect?: unknown;
};
export type RawSection = { title?: unknown; items?: unknown };
export type RawCourse = {
  title?: unknown; description?: unknown; category?: unknown; difficulty?: unknown; durationMinutes?: unknown;
  objectives?: unknown; sections?: unknown;
};

const asString = (v: unknown): string => (typeof v === 'string' ? v : '');
const asStringArray = (v: unknown): string[] => (Array.isArray(v) ? v.filter((x): x is string => typeof x === 'string') : []);

/** Turns the model's loose, flat tool input into a real CourseDocument. Never trusted as-is — every
 * field funnels through `validateCourseDocument` (the same validator the real content-save endpoint
 * uses) right after, before anything is written. A deliberately flat shape (one item shape covering
 * all 6 drafted types, picked by a `type` field) rather than the CourseItem union's exact per-type
 * shape: easier for a model to produce reliably, and the real union structure is reconstructed here
 * either way. EMAIL_HOTSPOT is out of scope for drafting — too visual/specific a format for a model to
 * usefully generate; an author adds one by hand afterward if the course needs it. */
export function buildCourseDocument(input: RawCourse): CourseDocument {
  let counter = 0;
  const nextId = (prefix: string) => `${prefix}_${++counter}`;

  const rawSections = Array.isArray(input.sections) ? (input.sections as RawSection[]) : [];
  const sections: CourseSection[] = rawSections.map((rawSection) => {
    const rawItems = Array.isArray(rawSection.items) ? (rawSection.items as RawItem[]) : [];
    const items: CourseItem[] = rawItems.map((raw): CourseItem => {
      const id = nextId('item');
      const title = asString(raw.title);
      switch (raw.type) {
        case 'KEY_POINT':
          return { id, type: 'KEY_POINT', title, body: asString(raw.body) };
        case 'SECURITY_TIP':
          return { id, type: 'SECURITY_TIP', title, body: asString(raw.body) };
        case 'CHECKLIST':
          return { id, type: 'CHECKLIST', title, items: asStringArray(raw.lines) };
        case 'SUMMARY':
          return { id, type: 'SUMMARY', title, points: asStringArray(raw.points) };
        case 'QUESTION': {
          const kind: QuestionKind = raw.questionKind === 'MULTIPLE' || raw.questionKind === 'TRUE_FALSE' ? raw.questionKind : 'SINGLE';
          const explanationCorrect = asString(raw.explanationCorrect);
          const explanationIncorrect = asString(raw.explanationIncorrect);
          const prompt = asString(raw.prompt);
          if (kind === 'TRUE_FALSE') {
            return {
              id, type: 'QUESTION', kind, prompt, description: '',
              options: [{ id: 'true', text: 'Vrai' }, { id: 'false', text: 'Faux' }],
              correctOptionIds: [raw.correctAnswer === false ? 'false' : 'true'],
              explanationCorrect, explanationIncorrect,
            };
          }
          const rawOptions = Array.isArray(raw.options) ? (raw.options as RawOption[]) : [];
          const options = rawOptions.map((opt, i) => ({ id: `${id}_opt${i}`, text: asString(opt.text) }));
          const correctOptionIds = rawOptions.map((opt, i) => (opt.correct ? `${id}_opt${i}` : null)).filter((v): v is string => v !== null);
          return { id, type: 'QUESTION', kind, prompt, description: '', options, correctOptionIds, explanationCorrect, explanationIncorrect };
        }
        case 'SLIDE':
        default:
          return { id, type: 'SLIDE', title, content: asString(raw.content) };
      }
    });
    return { id: nextId('section'), title: asString(rawSection.title), items };
  });

  return { version: 1, objectives: asStringArray(input.objectives), sections };
}
