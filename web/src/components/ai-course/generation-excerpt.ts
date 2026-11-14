import type { CourseItem } from '../../lib/course-content';

const plain = (html: string) => html.replace(/<[^>]*>/g, ' ').replace(/&nbsp;/g, ' ').replace(/\s+/g, ' ').trim();
const clip = (text: string, max: number) => (text.length > max ? `${text.slice(0, max - 1).trimEnd()}…` : text);

/** A one-line reminder of what a proposed content says, for the review list: enough to judge it without opening it. */
export function excerptOf(item: CourseItem, max = 140): string {
  switch (item.type) {
    case 'SLIDE': return clip(plain(item.content), max);
    case 'KEY_POINT': case 'SECURITY_TIP': return clip(item.body, max);
    case 'CHECKLIST': return clip(item.items.filter(Boolean).join(' · '), max);
    case 'SUMMARY': return clip(item.points.filter(Boolean).join(' · '), max);
    case 'QUESTION': return `${item.options.length} réponses · ${item.correctOptionIds.length > 1 ? 'plusieurs bonnes réponses' : 'une bonne réponse'}`;
    default: return '';
  }
}
