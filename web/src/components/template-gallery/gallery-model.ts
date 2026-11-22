// What the "Pages de simulation" gallery decides, as pure functions: which pages a combination of filters keeps, in which order, which categories deserve to be offered, what a card says.
// No React here. The rules are the page's own (scope, status, category, language, search by name, favourites, sort), with a search that also reads the description and the category.

import { sortTemplates } from '../../lib/template-sort';
import type { SortKey } from '../TemplateGalleryFilters';

export type ItemLike = {
  id: string;
  name: string;
  /** A simulation page has a description; an e-mail template has a subject (and no description). */
  description?: string;
  subject?: string;
  category: string;
  language: string;
  isActive: boolean;
  organizationId: string | null;
  createdAt: string;
  updatedAt?: string;
  usageCount?: number;
};

export type Scope = 'mine' | 'library';
export type StatusFilter = 'Tous' | 'Actifs' | 'Brouillons';

export type Filters = {
  scope: Scope;
  /** Own pages only: all, active, or drafts. */
  status: StatusFilter;
  /** '' = every category. */
  category: string;
  /** '' = every language. */
  language: string;
  search: string;
  sort: SortKey;
  favoritesOnly: boolean;
};

export const NO_FILTERS: Filters = { scope: 'mine', status: 'Tous', category: '', language: '', search: '', sort: 'newest', favoritesOnly: false };

/** Cards shown at once; the rest on request. */
export const PAGE_SIZE = 24;
/** Up to this many categories they are offered as chips; beyond, as a list (twenty chips would be a wall). */
export const CATEGORY_CHIPS_MAX = 8;

/** The pages of the chosen scope: the person's own, or the Humely library. */
export const inScope = <T extends ItemLike>(pages: T[], scope: Scope): T[] => pages.filter((p) => (scope === 'mine' ? p.organizationId !== null : p.organizationId === null));

/** A category that says nothing ("Général", the catch-all) is not worth a label on a card. */
export const isGenericCategory = (category: string) => ['général', 'general', ''].includes(category.trim().toLowerCase());

export function filterItems<T extends ItemLike>(inScopePages: T[], filters: Filters, favorites: ReadonlySet<string>): T[] {
  const term = filters.search.trim().toLowerCase();
  const kept = inScopePages
    .filter((p) => filters.scope !== 'mine' || filters.status === 'Tous' || (filters.status === 'Actifs' ? p.isActive : !p.isActive))
    .filter((p) => !filters.category || p.category === filters.category)
    .filter((p) => !filters.language || p.language === filters.language)
    .filter((p) => !filters.favoritesOnly || favorites.has(p.id))
    .filter((p) => !term || `${p.name} ${p.description ?? ''} ${p.subject ?? ''} ${p.category}`.toLowerCase().includes(term));
  return sortTemplates(kept, filters.sort);
}

/** Whether anything narrows the list (the scope and the sort do not: they only choose and order). */
export const isFiltering = (f: Filters) => f.status !== 'Tous' || f.category !== '' || f.language !== '' || f.search.trim() !== '' || f.favoritesOnly;

/** Distinct values with how many pages carry each, most frequent first (ties by name). */
export function countBy<T>(items: T[], pick: (item: T) => string): Array<{ value: string; count: number }> {
  const map = new Map<string, number>();
  for (const item of items) map.set(pick(item), (map.get(pick(item)) ?? 0) + 1);
  return [...map.entries()].map(([value, count]) => ({ value, count })).sort((a, b) => b.count - a.count || a.value.localeCompare(b.value));
}

export function pageOf<T>(items: T[], pages: number): { shown: T[]; rest: number } {
  const count = Math.max(1, pages) * PAGE_SIZE;
  return { shown: items.slice(0, count), rest: Math.max(0, items.length - count) };
}

/** Neighbours of a page in the list being browsed — what "previous / next" in the preview walks through. */
export function neighboursOf<T extends { id: string }>(items: T[], id: string): { index: number; total: number; previous: T | null; next: T | null } {
  const index = items.findIndex((i) => i.id === id);
  if (index < 0) return { index: -1, total: items.length, previous: null, next: null };
  return { index, total: items.length, previous: items[index - 1] ?? null, next: items[index + 1] ?? null };
}

/** The line under a card's title: what is worth knowing and not already said — the category (unless it is the catch-all), and the language only when the gallery holds several. */
export function metaOf(page: Pick<ItemLike, 'category' | 'language'>, languageLabel: (code: string) => string, multiLanguage: boolean): string[] {
  return [isGenericCategory(page.category) ? null : page.category, multiLanguage ? languageLabel(page.language) : null].filter((x): x is string => Boolean(x));
}
