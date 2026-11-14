import { CourseContentError, validateCourseDocument, type CourseDocument, type CourseItem } from './course-content';

// Converts a course of the first format (training_modules.content = { steps: [{ title, body }] } and training_modules.quiz = { questions:
// [{ question, options: string[], correctIndex }] }) into a Course Studio document. Pure on purpose (Jest-testable), nothing is written
// here: the one-off command that applies it keeps the original columns untouched.
//
// What maps to what:
//  - a step (title + body)        -> a KEY_POINT with the same title and body, in the same order;
//  - a quiz question              -> a SINGLE QUESTION, options in the same order, `correctIndex` -> the matching option id;
//  - explanations / hint / points -> absent in the old format, left empty/omitted (the publish check says so as a warning, nothing is invented);
//  - objectives, settings         -> absent in the old format, left as a new course has them.
// Anything that cannot be converted is NOT dropped quietly: it is returned in `problems` and the caller refuses the course.

export type LegacyConversion = { document: CourseDocument; problems: string[] };

const isRecord = (value: unknown): value is Record<string, unknown> => typeof value === 'object' && value !== null && !Array.isArray(value);
const text = (value: unknown): string => (typeof value === 'string' ? value.trim() : '');

export function convertLegacyCourse(content: unknown, quiz: unknown): LegacyConversion {
  const problems: string[] = [];
  const items: CourseItem[] = [];

  const steps = isRecord(content) && Array.isArray(content.steps) ? content.steps : [];
  steps.forEach((raw, index) => {
    const label = `étape ${index + 1}`;
    if (!isRecord(raw)) { problems.push(`${label} : format inconnu.`); return; }
    const title = text(raw.title);
    const body = text(raw.body);
    if (!title && !body) { problems.push(`${label} : ni titre ni texte.`); return; }
    items.push({ id: `legacy-step-${index + 1}`, type: 'KEY_POINT', title, body });
  });

  const questions = isRecord(quiz) && Array.isArray(quiz.questions) ? quiz.questions : [];
  questions.forEach((raw, index) => {
    const label = `question ${index + 1}`;
    if (!isRecord(raw)) { problems.push(`${label} : format inconnu.`); return; }
    const prompt = text(raw.question);
    const options = Array.isArray(raw.options) ? raw.options.map(text) : [];
    const correct = raw.correctIndex;
    if (!prompt) { problems.push(`${label} : pas d’intitulé.`); return; }
    if (options.length < 2 || options.some((option) => !option)) { problems.push(`${label} : moins de deux réponses ou une réponse vide.`); return; }
    if (typeof correct !== 'number' || !Number.isInteger(correct) || correct < 0 || correct >= options.length) { problems.push(`${label} : la bonne réponse n’est pas identifiable.`); return; }
    const optionIds = options.map((_, optionIndex) => `legacy-q-${index + 1}-o${optionIndex + 1}`);
    items.push({
      id: `legacy-q-${index + 1}`,
      type: 'QUESTION',
      kind: 'SINGLE',
      prompt,
      description: '',
      options: options.map((optionText, optionIndex) => ({ id: optionIds[optionIndex], text: optionText })),
      correctOptionIds: [optionIds[correct]],
      explanationCorrect: '',
      explanationIncorrect: '',
    });
  });

  if (items.length === 0) problems.push('rien à convertir : ni étape ni question.');

  const candidate = { version: 1, objectives: [], sections: [{ id: 'legacy-section', title: '', items }] };
  try {
    return { document: validateCourseDocument(candidate), problems };
  } catch (error) {
    if (error instanceof CourseContentError) return { document: { version: 1, objectives: [], sections: [] }, problems: [...problems, `document invalide : ${error.message}`] };
    throw error;
  }
}
