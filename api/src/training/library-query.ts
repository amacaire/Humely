export const TRAINING_SCOPES = ['PLATFORM', 'ORGANIZATION'] as const;
/** `recent` = the catalogue's natural order (Humely: by category; own courses: last modified first); the others sort by title. */
export const TRAINING_SORTS = ['recent', 'name_asc', 'name_desc'] as const;
export type TrainingSort = (typeof TRAINING_SORTS)[number];
export const TRAINING_STATUSES = ['DRAFT', 'PUBLISHED', 'ARCHIVED'] as const;
export const TRAINING_DIFFICULTIES = ['BEGINNER', 'INTERMEDIATE', 'ADVANCED'] as const;
export type TrainingScope = (typeof TRAINING_SCOPES)[number];
export type TrainingStatus = (typeof TRAINING_STATUSES)[number];
export type TrainingDifficulty = (typeof TRAINING_DIFFICULTIES)[number];

export const DEFAULT_LIMIT = 20;
export const MAX_LIMIT = 50;

/** Page and limit as safe integers: a missing, negative, fractional or absurd value never reaches SQL as-is. */
export function normalizePaging(page?: number, limit?: number): { page: number; limit: number; offset: number } {
  const safeLimit = Number.isFinite(limit) && (limit as number) >= 1 ? Math.min(Math.floor(limit as number), MAX_LIMIT) : DEFAULT_LIMIT;
  const safePage = Number.isFinite(page) && (page as number) >= 1 ? Math.floor(page as number) : 1;
  return { page: safePage, limit: safeLimit, offset: (safePage - 1) * safeLimit };
}

/** Escapes LIKE wildcards so a search for "100%" or "a_b" is a literal search, not a pattern. */
export function likePattern(search: string): string {
  return `%${search.trim().replace(/[\\%_]/g, (c) => `\\${c}`)}%`;
}

export function paginationMeta(page: number, limit: number, total: number) {
  return { page, limit, total, totalPages: Math.max(1, Math.ceil(total / limit)) };
}

/**
 * What a member of an organization may READ: every PUBLISHED Humely course, and everything owned by their own organization.
 * Exposed as a pure predicate so the rule can be unit-tested independently of SQL (the SQL in the repository mirrors it).
 */
export function isVisibleTo(organizationId: string, training: { scope: TrainingScope; status: TrainingStatus; organizationId: string | null }): boolean {
  if (training.scope === 'PLATFORM') return training.status === 'PUBLISHED';
  return training.organizationId === organizationId;
}

/** What a member may CHANGE: only their own organization's courses — never a Humely one. */
export function isEditableBy(organizationId: string, training: { scope: TrainingScope; organizationId: string | null }): boolean {
  return training.scope === 'ORGANIZATION' && training.organizationId === organizationId;
}
