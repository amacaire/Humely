import { validateForPublish, type CourseDocument, type CourseItem } from './course-content';

// What is missing from a course, content by content — computed by the SAME rules that gate a publication (validateForPublish), never by a second set of
// approximations: a content is validated alone, and only what concerns the whole course (no objective, no question, the order of contents…) is left out of its
// own list. So "À compléter" on a row is exactly what the publish dialog would block on.

export type IssueLevel = 'blocking' | 'warning' | 'suggestion';
export type ItemIssue = { level: IssueLevel; message: string };
export type CourseIssue = ItemIssue & { /** The content concerned; absent for an issue of the course as a whole. */ itemId?: string };

// Messages of validateForPublish that are about the course, not about one content (they would be wrong or meaningless on a single content).
const COURSE_LEVEL = [/^Ajoutez au moins un contenu/, /^Aucun objectif pédagogique/, /^Aucune question interactive/, /^Plus de huit contenus de lecture/, /^Une vidéo à regarder en entier n’est suivie/];

const isCourseLevel = (message: string) => COURSE_LEVEL.some((pattern) => pattern.test(message));

/** The issues of one content on its own. */
export function itemIssues(item: CourseItem): ItemIssue[] {
  const result = validateForPublish({ version: 1, objectives: [], sections: [{ id: 'check', title: '', items: [item] }] });
  const of = (level: IssueLevel, messages: string[]): ItemIssue[] => messages.filter((m) => !isCourseLevel(m)).map((message) => ({ level, message }));
  return [...of('blocking', result.blocking), ...of('warning', result.warnings), ...of('suggestion', result.suggestions)];
}

/** A content's state in the plan: `todo` = something blocks the publication, `review` = a defect a learner would notice, `ok` otherwise (a suggestion is only advice). */
export type ItemStatus = 'ok' | 'review' | 'todo';
export function statusOf(issues: readonly ItemIssue[]): ItemStatus {
  if (issues.some((i) => i.level === 'blocking')) return 'todo';
  return issues.some((i) => i.level === 'warning') ? 'review' : 'ok';
}

export type CourseAnalysis = {
  /** Issues per content id (only contents that have any). */
  byItem: Map<string, ItemIssue[]>;
  /** Every issue, those of contents first (in the order of the plan), then those of the course as a whole. */
  issues: CourseIssue[];
  blocking: CourseIssue[];
  warnings: CourseIssue[];
  suggestions: CourseIssue[];
  total: number;
  /** Contents with nothing blocking: the progress shown above the plan. */
  ready: number;
  /** The course can be published: nothing blocks it. */
  publishable: boolean;
};

export function analyzeCourse(doc: CourseDocument): CourseAnalysis {
  const items = doc.sections.flatMap((s) => s.items);
  const byItem = new Map<string, ItemIssue[]>();
  const issues: CourseIssue[] = [];
  const seen = new Set<string>();
  for (const item of items) {
    const list = itemIssues(item);
    if (list.length === 0) continue;
    byItem.set(item.id, list);
    for (const issue of list) { issues.push({ ...issue, itemId: item.id }); seen.add(issue.message); }
  }
  // What validateForPublish says that no single content explains belongs to the course as a whole.
  const whole = validateForPublish(doc);
  const level: Array<[IssueLevel, string[]]> = [['blocking', whole.blocking], ['warning', whole.warnings], ['suggestion', whole.suggestions]];
  for (const [lvl, messages] of level) for (const message of messages) if (!seen.has(message)) issues.push({ level: lvl, message });

  const blocking = issues.filter((i) => i.level === 'blocking');
  return {
    byItem,
    issues,
    blocking,
    warnings: issues.filter((i) => i.level === 'warning'),
    suggestions: issues.filter((i) => i.level === 'suggestion'),
    total: items.length,
    ready: items.filter((item) => statusOf(byItem.get(item.id) ?? []) !== 'todo').length,
    publishable: blocking.length === 0,
  };
}
