// The Employees list's state and queries, kept out of the page so the rules can be tested: what lives in the URL, what a segment overrides,
// and which parameters each endpoint (list, ids of a global selection, export, counters) is given. The state is the URL: Back, a shared link and
// the profile's "Employés" breadcrumb all return to exactly this view.

import { isSegmentId, type LearningSummary, type SegmentId } from './employee-learning';
import { tx } from './i18n';

export type Employee = {
  id: string;
  email: string;
  firstName: string;
  lastName: string;
  avatarUrl?: string | null;
  jobTitle?: string | null;
  company?: string | null;
  department?: string | null;
  status: 'ACTIVE' | 'INACTIVE';
  createdAt: string;
  deletedAt?: string | null;
  groups: Array<{ id: string; name: string }>;
  /** Present only for a reader of training, when the list was asked with `include=learning`. */
  learning?: LearningSummary;
};
export type ListResponse = { items: Employee[]; total: number; page: number; pageSize: number; learningAvailable?: boolean };
export type Stats = { total: number; active: number; inactive: number; groups: number; archived?: number };
export type SegmentCounts = { training: boolean; counts: Record<SegmentId, number | null> };

export type StatusFilter = '' | 'ACTIVE' | 'INACTIVE' | 'ARCHIVED';
export type Sort = 'name' | 'name_desc' | 'recent' | 'email' | 'department' | 'status' | 'overdue';

/** The words for the four situations of a person (the technical statuses are unchanged: ACTIVE, INACTIVE, archived = deleted_at, erased). */
export const STATUS_FILTERS: Array<{ value: StatusFilter; label: string; hint: string }> = [
  { value: '', label: tx('Tous'), hint: tx('Les personnes actives et en pause') },
  { value: 'ACTIVE', label: tx('Actifs'), hint: tx('Reçoivent les campagnes et les formations ; comptent dans votre abonnement') },
  { value: 'INACTIVE', label: tx('En pause'), hint: tx('Ne reçoivent rien et ne comptent pas dans votre abonnement ; reprennent quand vous les réactivez') },
  { value: 'ARCHIVED', label: tx('Partis'), hint: tx('Retirés des listes avec leur historique ; restaurables') },
];

export const SORTS: Array<{ value: Sort; label: string; needsTraining?: boolean }> = [
  { value: 'name', label: tx('Nom (A → Z)') },
  { value: 'name_desc', label: tx('Nom (Z → A)') },
  { value: 'department', label: tx('Département') },
  { value: 'overdue', label: tx('En retard d’abord'), needsTraining: true },
  { value: 'recent', label: tx('Ajoutés récemment') },
  { value: 'email', label: tx('E-mail (A → Z)') },
  { value: 'status', label: tx('Statut') },
];
const SORT_VALUES = SORTS.map((s) => s.value);
export const PAGE_SIZES = [10, 25, 50, 100];

export type ListState = {
  search: string;
  status: StatusFilter;
  segment: SegmentId | '';
  group: string;
  department: string;
  sort: Sort;
  page: number;
  size: number;
};

export function parseListState(params: URLSearchParams): ListState {
  const rawStatus = params.get('status') ?? '';
  const segmentParam = params.get('segment');
  const segment: SegmentId | '' = isSegmentId(segmentParam) ? segmentParam : '';
  // A segment describes active people: it replaces the status filter, so a stale link never shows "En retard" inside the archive.
  const status = (segment ? '' : (['ACTIVE', 'INACTIVE', 'ARCHIVED'].includes(rawStatus) ? rawStatus : '')) as StatusFilter;
  const sortParam = params.get('sort') as Sort | null;
  return {
    search: params.get('q') ?? '',
    status,
    segment,
    group: params.get('group') ?? '',
    department: params.get('department') ?? '',
    sort: sortParam && SORT_VALUES.includes(sortParam) ? sortParam : 'name',
    page: Math.max(1, Number(params.get('page')) || 1),
    size: PAGE_SIZES.includes(Number(params.get('size'))) ? Number(params.get('size')) : 25,
  };
}

/** What narrows WHO is listed — the part shared by the list, the ids of "select everyone matching", the export and (minus status/segment) the counters. */
export function filterQuery(state: Pick<ListState, 'search' | 'status' | 'segment' | 'group' | 'department'>): string {
  const qs = new URLSearchParams();
  if (state.search) qs.set('search', state.search);
  if (state.segment) qs.set('segment', state.segment);
  else if (state.status) qs.set('status', state.status);
  if (state.group) qs.set('groupId', state.group);
  if (state.department) qs.set('department', state.department);
  return qs.toString();
}

export function listQuery(state: ListState, withLearning: boolean): string {
  const qs = new URLSearchParams(filterQuery(state));
  qs.set('page', String(state.page));
  qs.set('limit', String(state.size));
  qs.set('sort', state.sort);
  if (withLearning) qs.set('include', 'learning');
  return qs.toString();
}

/** The counters follow the search, group and department filters — never the status or another segment (a counter says how many people the segment WOULD show). */
export function segmentsQuery(state: Pick<ListState, 'search' | 'group' | 'department'>): string {
  const qs = new URLSearchParams();
  if (state.search) qs.set('search', state.search);
  if (state.group) qs.set('groupId', state.group);
  if (state.department) qs.set('department', state.department);
  return qs.toString();
}

export function hasActiveFilters(state: Pick<ListState, 'search' | 'status' | 'segment' | 'group' | 'department'>): boolean {
  return Boolean(state.search || state.status || state.segment || state.group || state.department);
}

export const fullName = (e: Pick<Employee, 'firstName' | 'lastName'>) => `${e.firstName} ${e.lastName}`.trim();
/** The placeholder an import leaves for a missing name. */
export const MISSING_NAME = '—';
export const needsCompletion = (e: Pick<Employee, 'firstName' | 'lastName'>) => e.firstName === MISSING_NAME || e.lastName === MISSING_NAME || !e.firstName || !e.lastName;
/** "Marie Dupont", or just what is known: a missing part is not shown as a dash in the middle of a name. */
export function displayName(e: Pick<Employee, 'firstName' | 'lastName' | 'email'>): string {
  const parts = [e.firstName, e.lastName].filter((p) => p && p !== MISSING_NAME);
  return parts.length > 0 ? parts.join(' ') : e.email;
}
