import type { SortKey } from '../components/TemplateGalleryFilters';

type Sortable = { name: string; createdAt: string; updatedAt?: string; usageCount?: number };

export function sortTemplates<T extends Sortable>(items: T[], sort: SortKey): T[] {
  const copy = [...items];
  switch (sort) {
    case 'name':
      return copy.sort((a, b) => a.name.localeCompare(b.name));
    case 'modified':
      return copy.sort((a, b) => new Date(b.updatedAt ?? b.createdAt).getTime() - new Date(a.updatedAt ?? a.createdAt).getTime());
    case 'oldest':
      return copy.sort((a, b) => new Date(a.createdAt).getTime() - new Date(b.createdAt).getTime());
    case 'popular':
      return copy.sort((a, b) => (b.usageCount ?? 0) - (a.usageCount ?? 0));
    case 'newest':
    default:
      return copy.sort((a, b) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime());
  }
}
