import { describe, expect, it } from 'vitest';
import { asCatalog, courseFacts, resolveSelection, searchCourses, sharedTitleIds, unavailableIds, type CatalogCourse } from './mandatory-courses';

const row = (id: string, title: string, extra: Record<string, unknown> = {}) => ({ id, title, status: 'PUBLISHED', publishedVersionId: `v-${id}`, ...extra });

describe('asCatalog', () => {
  it('keeps only published courses that have a published version', () => {
    const list = asCatalog([row('a', 'Phishing'), { ...row('b', 'Brouillon'), status: 'DRAFT' }, { ...row('c', 'Sans version'), publishedVersionId: null }, 'x', null]);
    expect(list.map((c) => c.id)).toEqual(['a']);
  });
  it('reads a list or a { data } page, and nothing else', () => {
    expect(asCatalog({ data: [row('a', 'A')] })).toHaveLength(1);
    expect(asCatalog(undefined)).toEqual([]);
    expect(asCatalog({ error: true })).toEqual([]);
  });
  it('keeps only what the catalogue says', () => {
    const [c] = asCatalog([row('a', 'A', { category: 'Mots de passe', durationMinutes: 12, difficulty: 'BEGINNER', thumbnailUrl: '', scope: 'PLATFORM' })]);
    expect(c).toMatchObject({ category: 'Mots de passe', durationMinutes: 12, difficulty: 'BEGINNER', thumbnailUrl: null, scope: 'PLATFORM' });
    expect(asCatalog([row('b', 'B', { durationMinutes: 0 })])[0].durationMinutes).toBeNull();
  });
});

describe('searchCourses', () => {
  const courses = asCatalog([row('1', 'Sécuriser ses mots de passe', { category: 'Mots de passe' }), row('2', 'Comprendre le MFA', { category: 'Authentification' })]);
  it('ignores case and accents, and wants every word', () => {
    expect(searchCourses(courses, 'SECURISER mots').map((c) => c.id)).toEqual(['1']);
    expect(searchCourses(courses, 'mfa authent').map((c) => c.id)).toEqual(['2']);
    expect(searchCourses(courses, 'mfa phishing')).toEqual([]);
  });
  it('finds by category and returns everything for an empty query', () => {
    expect(searchCourses(courses, 'authentification')).toHaveLength(1);
    expect(searchCourses(courses, '  ')).toHaveLength(2);
  });
});

describe('same title, different courses', () => {
  const courses = asCatalog([row('1', 'Comprendre le phishing'), row('2', 'Comprendre le phishing'), row('3', 'Autre')]);
  it('flags every course whose title is shared, never merges them', () => {
    expect([...sharedTitleIds(courses)].sort()).toEqual(['1', '2']);
    expect(resolveSelection(['1', '2'], courses).map((i) => i.id)).toEqual(['1', '2']);
  });
});

describe('selection', () => {
  const courses = asCatalog([row('1', 'A')]);
  it('keeps the chosen order and marks a course that is gone', () => {
    const items = resolveSelection(['9', '1'], courses);
    expect(items.map((i) => i.course?.id ?? null)).toEqual([null, '1']);
    expect(unavailableIds(['9', '1'], courses)).toEqual(['9']);
  });
});

describe('courseFacts', () => {
  it('lists category, duration, level and source in that order, and skips what is missing', () => {
    const full: CatalogCourse = { id: 'a', title: 'A', category: 'Phishing', difficulty: 'INTERMEDIATE', durationMinutes: 8, thumbnailUrl: null, scope: 'PLATFORM', updatedAt: null };
    expect(courseFacts(full)).toEqual(['Phishing', '8 min', 'Intermédiaire', 'Humely']);
    expect(courseFacts({ ...full, category: null, durationMinutes: null, difficulty: null, scope: null })).toEqual([]);
  });
});
