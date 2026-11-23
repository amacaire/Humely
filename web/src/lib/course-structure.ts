import { createSection, flattenCourseItems, type CourseDocument, type CourseItem } from './course-content';

// Moving and removing contents, as pure functions over the course document. The studio keeps everything in one implicit section (and an older course may have
// several): a content moves in the WHOLE flat sequence, the sections keeping their sizes — so a move across a boundary hands the neighbour over to the other section,
// exactly what a person looking at one continuous list expects.

function regroup(doc: CourseDocument, ordered: CourseItem[]): CourseDocument {
  let cursor = 0;
  const sections = doc.sections.map((section) => {
    const items = ordered.slice(cursor, cursor + section.items.length);
    cursor += section.items.length;
    return { ...section, items };
  });
  return { ...doc, sections };
}

/** The content moved to `targetIndex` of the flat sequence (0 = first). The same document when nothing changes (unknown id, same place). */
export function reorderItems(doc: CourseDocument, itemId: string, targetIndex: number): CourseDocument {
  const flat = flattenCourseItems(doc).map((f) => f.item);
  const from = flat.findIndex((item) => item.id === itemId);
  const to = Math.max(0, Math.min(flat.length - 1, targetIndex));
  if (from === -1 || from === to) return doc;
  const next = [...flat];
  const [moved] = next.splice(from, 1);
  next.splice(to, 0, moved);
  return regroup(doc, next);
}

/** One place up (-1) or down (+1). The same document at either end. */
export function moveItemBy(doc: CourseDocument, itemId: string, direction: -1 | 1): CourseDocument {
  const index = flattenCourseItems(doc).findIndex((f) => f.item.id === itemId);
  return index === -1 ? doc : reorderItems(doc, itemId, index + direction);
}

/** The course without that content, and the content to show next (the one that takes its place, else the one before it; null when none is left). */
export function removeItemFrom(doc: CourseDocument, itemId: string): { doc: CourseDocument; neighborId: string | null } {
  const flat = flattenCourseItems(doc);
  const index = flat.findIndex((f) => f.item.id === itemId);
  if (index === -1) return { doc, neighborId: null };
  const neighbor = flat[index + 1] ?? flat[index - 1] ?? null;
  return { doc: { ...doc, sections: doc.sections.map((section) => ({ ...section, items: section.items.filter((item) => item.id !== itemId) })) }, neighborId: neighbor?.item.id ?? null };
}

/** The section a content lives in (the studio selects a content by section id and item id). */
export function sectionIdOf(doc: CourseDocument, itemId: string): string | null {
  return doc.sections.find((section) => section.items.some((item) => item.id === itemId))?.id ?? null;
}

/** The course with `item` inserted at `index` of the flat sequence (0 = first, the length = last). It joins the section of the content just before it (the first section
 * when it opens the course), so an insertion never reshapes the sections; a course without any section gets one. */
export function insertItemAt(doc: CourseDocument, item: CourseItem, index: number): CourseDocument {
  if (doc.sections.length === 0) return { ...doc, sections: [{ ...createSection(), items: [item] }] };
  const flat = flattenCourseItems(doc);
  const at = Math.max(0, Math.min(flat.length, index));
  const previous = at > 0 ? flat[at - 1] : null;
  const sectionId = previous ? previous.sectionId : doc.sections[0].id;
  return {
    ...doc,
    sections: doc.sections.map((section) => {
      if (section.id !== sectionId) return section;
      const position = previous ? section.items.findIndex((i) => i.id === previous.item.id) + 1 : 0;
      const items = [...section.items];
      items.splice(position, 0, item);
      return { ...section, items };
    }),
  };
}
