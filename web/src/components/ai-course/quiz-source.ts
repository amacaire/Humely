import type { CourseDocument } from '../../lib/course-content';

/** Below this much teaching text the server refuses to write questions (api/src/ai/course-generation.service.ts `quiz`). */
export const MIN_QUIZ_TEXT = 200;

const strip = (html: string) => html.replace(/<[^>]*>/g, ' ').replace(/\s+/g, ' ').trim();

/** The length of the course's teaching text, counted the way the server counts it (api/src/ai/course-generation.ts `courseText`): slides, key points, tips, checklists, summaries, engagements and video transcripts. */
export function teachingTextLength(doc: CourseDocument): number {
  const parts: string[] = [];
  for (const section of doc.sections) {
    for (const item of section.items) {
      switch (item.type) {
        case 'SLIDE': parts.push(`${item.title}. ${strip(item.content)}`); break;
        case 'KEY_POINT': case 'SECURITY_TIP': parts.push(`${item.title}. ${item.body}`); break;
        case 'CHECKLIST': parts.push(`${item.title}. ${item.items.join(' ; ')}`); break;
        case 'SUMMARY': parts.push(`${item.title}. ${item.points.join(' ; ')}`); break;
        case 'ENGAGEMENT': parts.push(`${item.title}. ${item.statement}`); break;
        case 'VIDEO': if (item.transcript.trim()) parts.push(`${item.title}. ${item.transcript}`); break;
        default: break;
      }
    }
  }
  return parts.map((p) => p.trim()).filter(Boolean).join('\n\n').length;
}
