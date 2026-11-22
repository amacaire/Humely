import type { CourseDocument, CourseItem } from './course-content';

// Pure (Jest-testable): what the model gallery shows of a Humely course before it is used — how big it is and what it contains, in reading order.

export type ModelOutlineEntry = { type: CourseItem['type']; label: string };
export type ModelSummary = { contentCount: number; questionCount: number; interactiveCount: number; outline: ModelOutlineEntry[] };

export const MAX_OUTLINE = 10;
const INTERACTIVE: ReadonlyArray<CourseItem['type']> = ['EMAIL_HOTSPOT', 'INBOX_INVESTIGATION', 'SCENARIO', 'MATCHING_GAME', 'ASSOCIATION', 'PASSWORD_SIMULATOR'];

const clip = (text: string, max = 80): string => (text.length > max ? `${text.slice(0, max - 1).trimEnd()}…` : text);

function labelOf(item: CourseItem): string {
  if (item.type === 'QUESTION') return clip(item.prompt.trim());
  return clip(item.title.trim());
}

export function summarizeModel(doc: CourseDocument): ModelSummary {
  const items = doc.sections.flatMap((s) => s.items);
  return {
    contentCount: items.length,
    questionCount: items.filter((i) => i.type === 'QUESTION').length,
    interactiveCount: items.filter((i) => INTERACTIVE.includes(i.type)).length,
    outline: items.slice(0, MAX_OUTLINE).map((item) => ({ type: item.type, label: labelOf(item) })),
  };
}
