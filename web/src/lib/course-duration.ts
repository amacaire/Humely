import { flattenCourseItems, type CourseDocument, type CourseItem } from './course-content';

// An estimate of how long a course takes, from what is in it — so the duration never has to be typed. Reading at an ordinary pace, a few seconds per question,
// a fixed allowance for the interactive contents. It is an indication, shown as one ("≈ 8 min"), and the author can always set their own figure.

const WORDS_PER_MINUTE = 180;
const MAX_MINUTES = 480;

const stripHtml = (html: string) => html.replace(/<[^>]*>/g, ' ');
const words = (text: string): number => text.split(/\s+/).filter(Boolean).length;
const reading = (...texts: string[]): number => words(texts.join(' ')) / WORDS_PER_MINUTE;

/** Minutes one content takes (fractional). */
export function minutesOfItem(item: CourseItem): number {
  switch (item.type) {
    case 'SLIDE': return reading(item.title, stripHtml(item.content)) + 0.1;
    case 'KEY_POINT': case 'SECURITY_TIP': return reading(item.title, item.body) + 0.15;
    case 'CHECKLIST': return reading(item.title, ...item.items) + 0.2;
    case 'SUMMARY': return reading(item.title, ...item.points) + 0.1;
    case 'QUESTION': return 0.5 + reading(item.prompt, item.description, ...item.options.map((o) => o.text));
    case 'EMAIL_HOTSPOT': return 1.5;
    case 'INBOX_INVESTIGATION': return 4;
    case 'SCENARIO': return 2.5;
    case 'MATCHING_GAME': return 3;
    case 'ASSOCIATION': return 1 + item.pairs.length * 0.25;
    case 'PASSWORD_SIMULATOR': return 1.5;
    case 'ENGAGEMENT': return 0.5;
    case 'DOCUMENT': return 3;
    case 'VIDEO': return 3;
  }
}

/** Whole minutes for the course, at least 1 for a course that has anything in it, 0 for an empty one. */
export function estimateMinutes(doc: CourseDocument): number {
  const items = flattenCourseItems(doc);
  if (items.length === 0) return 0;
  const total = items.reduce((sum, { item }) => sum + minutesOfItem(item), 0);
  return Math.min(MAX_MINUTES, Math.max(1, Math.round(total)));
}
