// Pure, dependency-free (no @nestjs/common import — see CreateCourseDraftTool's own comment on why
// that matters for Jest in this project) mapping from the model's loose tool input to a real
// CourseDocument. Kept separate from create-course-draft.tool.ts so this logic — the part most worth
// testing — can actually be unit-tested.

import type { CourseDocument, CourseItem, CourseSection, QuestionKind } from '../../training/course-content';

export type RawOption = { text?: unknown; correct?: unknown };
export type RawItem = {
  type?: unknown; title?: unknown; content?: unknown; body?: unknown; lines?: unknown; points?: unknown;
  questionKind?: unknown; prompt?: unknown; options?: unknown; correctAnswer?: unknown;
  explanationCorrect?: unknown; explanationIncorrect?: unknown; context?: unknown;
};
export type RawSection = { title?: unknown; items?: unknown };
export type RawCourse = {
  title?: unknown; description?: unknown; category?: unknown; difficulty?: unknown; durationMinutes?: unknown;
  objectives?: unknown; sections?: unknown;
};

const asString = (v: unknown): string => (typeof v === 'string' ? v : '');

/** Some models hand back a nested array or object as a JSON *string* (`"sections": "[{\"title\": …}]"`) instead of the value itself. When the text parses to the
 * expected kind, use it; anything else is left as it was (and then rejected by the validator like any other malformed answer). */
function parseIfString(value: unknown, kind: 'array' | 'object'): unknown {
  if (typeof value !== 'string') return value;
  const text = value.trim();
  if (!(kind === 'array' ? text.startsWith('[') : text.startsWith('{'))) return value;
  const parsed = parseJsonLeniently(text);
  if (kind === 'array') return Array.isArray(parsed) ? parsed : value;
  return parsed !== null && typeof parsed === 'object' && !Array.isArray(parsed) ? parsed : value;
}

/** JSON.parse, and — when the text only lacks its closing brackets (a model that stops one `]` short) — the same text with them added. Never invents content: a
 * text that is broken anywhere else stays broken. */
export function parseJsonLeniently(text: string): unknown {
  try {
    return JSON.parse(text);
  } catch {
    const closers: string[] = [];
    let inString = false;
    for (let i = 0; i < text.length; i += 1) {
      const c = text[i];
      if (inString) { if (c === '\\') i += 1; else if (c === '"') inString = false; continue; }
      if (c === '"') inString = true;
      else if (c === '[') closers.push(']');
      else if (c === '{') closers.push('}');
      else if (c === ']' || c === '}') { if (closers.pop() !== c) return undefined; }
    }
    if (inString || closers.length === 0 || closers.length > 4) return undefined;
    try { return JSON.parse(text + closers.reverse().join('')); } catch { return undefined; }
  }
}

/** The model's loose tool input with every double-encoded nested value decoded (sections, their items, a question's options, the string lists). */
export function repairCourseInput(input: RawCourse & { ambiguities?: unknown }): RawCourse & { ambiguities?: unknown } {
  const sections = parseIfString(input.sections, 'array');
  return {
    ...input,
    objectives: parseIfString(input.objectives, 'array'),
    ambiguities: parseIfString(input.ambiguities, 'array'),
    sections: Array.isArray(sections)
      ? sections.map((rawSection) => {
          const section = parseIfString(rawSection, 'object');
          if (typeof section !== 'object' || section === null) return section;
          const items = parseIfString((section as RawSection).items, 'array');
          return {
            ...(section as RawSection),
            items: Array.isArray(items)
              ? items.map((rawItem) => {
                  const item = parseIfString(rawItem, 'object');
                  if (typeof item !== 'object' || item === null) return item;
                  const typed = item as RawItem;
                  return { ...typed, options: parseIfString(typed.options, 'array'), lines: parseIfString(typed.lines, 'array'), points: parseIfString(typed.points, 'array') };
                })
              : items,
          };
        })
      : sections,
  };
}
const asStringArray = (v: unknown): string[] => (Array.isArray(v) ? v.filter((x): x is string => typeof x === 'string') : []);

// The studio's own limits (training/course-content.ts). A model that runs a little over one of them must not make the whole proposal fail: the text is
// shortened at a word boundary, and a question that is too long to be a question keeps its last sentence as the question and the rest as its context.
const SHORT = 200;
const LONG = 2000;
const LINE = 300;
const MAX_LINES = 12;
export function fit(text: string, max: number): string {
  const clean = text.trim();
  if (clean.length <= max) return clean;
  const cut = clean.slice(0, max - 1);
  const space = cut.lastIndexOf(' ');
  return `${(space > max * 0.6 ? cut.slice(0, space) : cut).trimEnd()}…`;
}
export function splitLongPrompt(prompt: string, context: string): { prompt: string; description: string } {
  const clean = prompt.trim();
  if (clean.length <= SHORT) return { prompt: clean, description: fit(context, LONG) };
  const sentences = clean.split(/(?<=[.?!])\s+/);
  const last = sentences[sentences.length - 1];
  if (sentences.length > 1 && last.length <= SHORT) {
    const lead = sentences.slice(0, -1).join(' ');
    return { prompt: last, description: fit([context.trim(), lead].filter(Boolean).join(' '), LONG) };
  }
  return { prompt: fit(clean, SHORT), description: fit(context, LONG) };
}
const fitList = (items: string[], max = LINE): string[] => items.map((item) => fit(item, max)).filter(Boolean).slice(0, MAX_LINES);

/** Turns the model's loose, flat tool input into a real CourseDocument. Never trusted as-is — every
 * field funnels through `validateCourseDocument` (the same validator the real content-save endpoint
 * uses) right after, before anything is written. A deliberately flat shape (one item shape covering
 * all 6 drafted types, picked by a `type` field) rather than the CourseItem union's exact per-type
 * shape: easier for a model to produce reliably, and the real union structure is reconstructed here
 * either way. EMAIL_HOTSPOT is out of scope for drafting — too visual/specific a format for a model to
 * usefully generate; an author adds one by hand afterward if the course needs it. */
export function buildCourseDocument(rawInput: RawCourse): CourseDocument {
  const input = repairCourseInput(rawInput);
  let counter = 0;
  const nextId = (prefix: string) => `${prefix}_${++counter}`;

  // Only objects can be sections or contents: a stray string or number in those lists is not one, and never becomes an empty one.
  const isObject = (v: unknown): v is Record<string, unknown> => typeof v === 'object' && v !== null && !Array.isArray(v);
  const rawSections = Array.isArray(input.sections) ? (input.sections as unknown[]).filter(isObject) as RawSection[] : [];
  const sections: CourseSection[] = rawSections.map((rawSection) => {
    const rawItems = Array.isArray(rawSection.items) ? (rawSection.items as unknown[]).filter(isObject) as RawItem[] : [];
    const items: CourseItem[] = rawItems.map((raw): CourseItem => {
      const id = nextId('item');
      const title = asString(raw.title);
      switch (raw.type) {
        case 'KEY_POINT':
          return { id, type: 'KEY_POINT', title: fit(title, SHORT), body: fit(asString(raw.body), LONG) };
        case 'SECURITY_TIP':
          return { id, type: 'SECURITY_TIP', title: fit(title, SHORT), body: fit(asString(raw.body), LONG) };
        case 'CHECKLIST':
          return { id, type: 'CHECKLIST', title: fit(title, SHORT), items: fitList(asStringArray(raw.lines)) };
        case 'SUMMARY':
          return { id, type: 'SUMMARY', title: fit(title, SHORT), points: fitList(asStringArray(raw.points)) };
        case 'QUESTION': {
          const kind: QuestionKind = raw.questionKind === 'MULTIPLE' || raw.questionKind === 'TRUE_FALSE' ? raw.questionKind : 'SINGLE';
          const explanationCorrect = fit(asString(raw.explanationCorrect), LONG);
          const explanationIncorrect = fit(asString(raw.explanationIncorrect), LONG);
          const { prompt, description } = splitLongPrompt(asString(raw.prompt), asString(raw.context));
          if (kind === 'TRUE_FALSE') {
            return {
              id, type: 'QUESTION', kind, prompt, description,
              options: [{ id: 'true', text: 'Vrai' }, { id: 'false', text: 'Faux' }],
              correctOptionIds: [raw.correctAnswer === false ? 'false' : 'true'],
              explanationCorrect, explanationIncorrect,
            };
          }
          const rawOptions = Array.isArray(raw.options) ? (raw.options as RawOption[]) : [];
          const options = rawOptions.map((opt, i) => ({ id: `${id}_opt${i}`, text: fit(asString(opt.text), SHORT) }));
          const correctOptionIds = rawOptions.map((opt, i) => (opt.correct ? `${id}_opt${i}` : null)).filter((v): v is string => v !== null);
          return { id, type: 'QUESTION', kind, prompt, description, options, correctOptionIds, explanationCorrect, explanationIncorrect };
        }
        case 'SLIDE':
        default:
          return { id, type: 'SLIDE', title: fit(title, SHORT), content: asString(raw.content) };
      }
    });
    return { id: nextId('section'), title: fit(asString(rawSection.title), SHORT), items };
  });

  return { version: 1, objectives: fitList(asStringArray(input.objectives)), sections };
}
