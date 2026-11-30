// The mandatory courses of the organisation (assigned to every new employee), read from the published catalogue the API already serves.
// Only what the catalogue really says is shown (category, duration, level, source): nothing is invented. Courses are told apart by their id — two courses
// with the same title are two different contents — and a title shared by several courses is flagged so the person can tell them apart.

import { tr } from './i18n';

export const MAX_MANDATORY_COURSES = 50;

export type CatalogCourse = {
  id: string;
  title: string;
  category: string | null;
  difficulty: string | null;
  durationMinutes: number | null;
  thumbnailUrl: string | null;
  /** 'PLATFORM' = a Humely course; 'ORGANIZATION' = written by the organisation. */
  scope: string | null;
  updatedAt: string | null;
};

const LEVEL: Record<string, string> = { BEGINNER: 'Débutant', INTERMEDIATE: 'Intermédiaire', ADVANCED: 'Avancé' };

const text = (v: unknown): string | null => (typeof v === 'string' && v.trim() !== '' ? v : null);

/** The courses an organisation can make mandatory: published, with a published version (what `/training` returns, as a list or as `{ data }`). */
export function asCatalog(raw: unknown): CatalogCourse[] {
  const rows = Array.isArray(raw) ? raw : raw && typeof raw === 'object' && Array.isArray((raw as { data?: unknown }).data) ? (raw as { data: unknown[] }).data : [];
  const out: CatalogCourse[] = [];
  for (const row of rows) {
    if (!row || typeof row !== 'object') continue;
    const r = row as Record<string, unknown>;
    if (typeof r.id !== 'string' || typeof r.title !== 'string') continue;
    if (r.status !== 'PUBLISHED' || !r.publishedVersionId) continue;
    out.push({
      id: r.id,
      title: r.title,
      category: text(r.category),
      difficulty: text(r.difficulty),
      durationMinutes: typeof r.durationMinutes === 'number' && r.durationMinutes > 0 ? r.durationMinutes : null,
      thumbnailUrl: text(r.thumbnailUrl),
      scope: text(r.scope),
      updatedAt: text(r.updatedAt),
    });
  }
  return out;
}

/** Lower-case, accent-free: « Sécurité » is found by « securite ». */
export function fold(value: string): string {
  return value.normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase().trim();
}

/** The courses whose title or category contains every word typed. */
export function searchCourses(courses: CatalogCourse[], query: string): CatalogCourse[] {
  const words = fold(query).split(/\s+/).filter(Boolean);
  if (words.length === 0) return courses;
  return courses.filter((c) => {
    const haystack = fold(`${c.title} ${c.category ?? ''}`);
    return words.every((w) => haystack.includes(w));
  });
}

/** The ids of the courses whose title is shared with another course of the catalogue. */
export function sharedTitleIds(courses: CatalogCourse[]): Set<string> {
  const byTitle = new Map<string, string[]>();
  for (const c of courses) byTitle.set(fold(c.title), [...(byTitle.get(fold(c.title)) ?? []), c.id]);
  const shared = new Set<string>();
  for (const ids of byTitle.values()) if (ids.length > 1) for (const id of ids) shared.add(id);
  return shared;
}

/** What the catalogue says about a course, in order: category, duration, level, source. Nothing missing is replaced by a guess. */
export function courseFacts(course: CatalogCourse): string[] {
  const facts: string[] = [];
  if (course.category) facts.push(course.category);
  if (course.durationMinutes) facts.push(tr('{minutes} min', { minutes: course.durationMinutes }));
  if (course.difficulty && LEVEL[course.difficulty]) facts.push(tr(LEVEL[course.difficulty]));
  if (course.scope === 'PLATFORM') facts.push('Humely');
  else if (course.scope === 'ORGANIZATION') facts.push(tr('Votre organisation'));
  return facts;
}

export type MandatoryItem = { id: string; course: CatalogCourse | null };

/** The selected ids, in the order they were chosen, each with its course — or null when it is no longer published (the API refuses to save it: it must be removed). */
export function resolveSelection(ids: string[], courses: CatalogCourse[]): MandatoryItem[] {
  const byId = new Map(courses.map((c) => [c.id, c]));
  return ids.map((id) => ({ id, course: byId.get(id) ?? null }));
}

/** The ids that can no longer be saved because their course is not in the published catalogue. */
export function unavailableIds(ids: string[], courses: CatalogCourse[]): string[] {
  const known = new Set(courses.map((c) => c.id));
  return ids.filter((id) => !known.has(id));
}
