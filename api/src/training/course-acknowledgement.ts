import { createHash } from 'node:crypto';
import type { CourseDocument, EngagementItem } from './course-content';

/** What the box says when the author left its sentence empty — the same text the player and the studio's preview show. */
export const DEFAULT_ENGAGEMENT_LABEL = 'J’ai lu et compris ce qui précède.';

export function engagementsOf(doc: CourseDocument): EngagementItem[] {
  return doc.sections.flatMap((s) => s.items).filter((item): item is EngagementItem => item.type === 'ENGAGEMENT');
}

/** The sentence the learner actually ticked (the default when the author left it empty). */
export function effectiveLabel(item: EngagementItem): string {
  return item.checkboxLabel.trim() || DEFAULT_ENGAGEMENT_LABEL;
}

/** A fingerprint of the exact wording the learner confirmed (title, text and sentence). Stored with the acknowledgement: should the
 * author later edit the text, the trace still says which wording was read — the version id alone could not show that for a draft. */
export function statementDigest(item: EngagementItem): string {
  return createHash('sha256').update(JSON.stringify([item.title.trim(), item.statement.trim(), effectiveLabel(item)])).digest('hex');
}

/** The engagements of the pinned version the person has not confirmed yet (ids). Completing the course requires this to be empty. */
export function missingAcknowledgements(doc: CourseDocument, acknowledgedItemIds: Iterable<string>): string[] {
  const done = new Set(acknowledgedItemIds);
  return engagementsOf(doc).filter((item) => !done.has(item.id)).map((item) => item.id);
}
