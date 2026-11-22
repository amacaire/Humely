// What the library page decides, as pure functions: which templates a combination of filters keeps, in which order, how many are shown at once, what a card says about itself.
// No React here. The filters keep the rules the page always had (a category or "recommended", a difficulty, a free-text search) and add the person's favourites as a filter of their own.

import type { LibraryCard, LibraryDifficulty } from '../../lib/learning-types';
import type { TFunction } from '../../lib/i18n';
import { objectiveLabel } from './library-meta';

export type CategoryFilter = 'ALL' | 'RECOMMENDED' | LibraryCard['libraryCategory'];
export type SortMode = 'recent' | 'name_asc' | 'name_desc';

export type Filters = {
  category: CategoryFilter;
  difficulty: LibraryDifficulty | 'ALL';
  search: string;
  sort: SortMode;
  /** Only the templates the person bookmarked. Combines with every other filter. */
  favoritesOnly: boolean;
};

export const NO_FILTERS: Filters = { category: 'ALL', difficulty: 'ALL', search: '', sort: 'recent', favoritesOnly: false };

/** Cards shown at once; the rest on request (the grid stays quick and the page short however large the library grows). */
export const PAGE_SIZE = 24;

/** The words a search looks into: what the template is called and says, who it pretends to be, what it is about. A match anywhere keeps the card. */
export function searchText(card: LibraryCard): string {
  return [card.name, card.description, card.subject ?? '', card.senderName ?? '', card.tags.join(' '), card.objective ?? '', objectiveLabel(card.objective) ?? '', card.targetAudience ?? '', card.category].join(' ').toLowerCase();
}

export function filterCards(cards: LibraryCard[], filters: Filters, favorites: ReadonlySet<string>): LibraryCard[] {
  const term = filters.search.trim().toLowerCase();
  const kept = cards
    .filter((c) => (filters.category === 'ALL' ? true : filters.category === 'RECOMMENDED' ? c.recommended : c.libraryCategory === filters.category))
    .filter((c) => filters.difficulty === 'ALL' || c.difficulty === filters.difficulty)
    .filter((c) => !filters.favoritesOnly || favorites.has(c.id))
    .filter((c) => !term || searchText(c).includes(term));
  return [...kept].sort((a, b) => {
    if (filters.sort === 'name_asc') return a.name.localeCompare(b.name);
    if (filters.sort === 'name_desc') return b.name.localeCompare(a.name);
    return new Date(b.publishedAt).getTime() - new Date(a.publishedAt).getTime();
  });
}

/** Whether any filter narrows the list (the sort does not: it only orders). */
export const isFiltering = (f: Filters) => f.category !== 'ALL' || f.difficulty !== 'ALL' || f.search.trim() !== '' || f.favoritesOnly;

/** How many templates each category holds (a category with none is not offered). */
export function countByCategory(cards: LibraryCard[]): Map<string, number> {
  const map = new Map<string, number>();
  for (const c of cards) map.set(c.libraryCategory, (map.get(c.libraryCategory) ?? 0) + 1);
  return map;
}

/** How many templates each difficulty holds. */
export function countByDifficulty(cards: LibraryCard[]): Map<string, number> {
  const map = new Map<string, number>();
  for (const c of cards) map.set(c.difficulty, (map.get(c.difficulty) ?? 0) + 1);
  return map;
}

/**
 * The one sentence a card says about its scenario: the author's description when there is one, otherwise the learning objective (turned into its sentence — a key is never shown as such).
 * Null when the template has neither: the card then shows less, never a placeholder.
 */
export function blurbOf(card: Pick<LibraryCard, 'description' | 'objective'>, t?: TFunction): string | null {
  const description = card.description?.trim();
  if (description) return description;
  return objectiveLabel(card.objective, t);
}

/** The slice shown now, and how many are left behind the "show more". */
export function pageOf<T>(items: T[], pages: number): { shown: T[]; rest: number } {
  const count = Math.max(1, pages) * PAGE_SIZE;
  return { shown: items.slice(0, count), rest: Math.max(0, items.length - count) };
}

/** Neighbours of a card in the list being browsed — what "previous / next" in the preview walks through. */
export function neighboursOf<T extends { id: string }>(items: T[], id: string): { index: number; total: number; previous: T | null; next: T | null } {
  const index = items.findIndex((i) => i.id === id);
  if (index < 0) return { index: -1, total: items.length, previous: null, next: null };
  return { index, total: items.length, previous: items[index - 1] ?? null, next: items[index + 1] ?? null };
}
