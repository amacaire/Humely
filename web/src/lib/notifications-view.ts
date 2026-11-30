// Pure module (Vitest-testable): the state of the notifications page — which status, type, search and page are shown — as it is kept in the address.
import { NOTIFICATION_TYPE_LIST, type ListFilter, type NotificationType } from './notifications';

export const PAGE_SIZES = [25, 50, 100] as const;
export const DEFAULT_PAGE_SIZE = 25;
export const SEARCH_MIN = 2;
export const SEARCH_MAX = 100;

export type NotificationsView = { status: ListFilter; type: NotificationType | ''; q: string; page: number; size: number };
export const DEFAULT_VIEW: NotificationsView = { status: 'open', type: '', q: '', page: 1, size: DEFAULT_PAGE_SIZE };

/** The status in the address, in words a person can read in a link. */
const STATUS_PARAM: Record<ListFilter, string> = { open: '', unread: 'non-lues', archived: 'traitees' };
const STATUS_BY_PARAM: Record<string, ListFilter> = { 'non-lues': 'unread', traitees: 'archived' };

type Params = { get(name: string): string | null };

/** Reads the view from the address. Anything unknown or out of range falls back to the default, never to an error. */
export function parseView(params: Params): NotificationsView {
  const status = STATUS_BY_PARAM[params.get('statut') ?? ''] ?? 'open';
  const type = params.get('type') ?? '';
  const page = Number(params.get('page'));
  const size = Number(params.get('par'));
  return {
    status,
    type: (NOTIFICATION_TYPE_LIST as readonly string[]).includes(type) ? (type as NotificationType) : '',
    q: (params.get('q') ?? '').replace(/\s+/g, ' ').trim().slice(0, SEARCH_MAX),
    page: Number.isInteger(page) && page >= 1 && page <= 10_000 ? page : 1,
    size: (PAGE_SIZES as readonly number[]).includes(size) ? size : DEFAULT_PAGE_SIZE,
  };
}

/** The query string of a view, without what is the default (a clean link for the plain page). */
export function viewQuery(view: NotificationsView): string {
  const p = new URLSearchParams();
  if (STATUS_PARAM[view.status]) p.set('statut', STATUS_PARAM[view.status]);
  if (view.type) p.set('type', view.type);
  if (view.q) p.set('q', view.q);
  if (view.page > 1) p.set('page', String(view.page));
  if (view.size !== DEFAULT_PAGE_SIZE) p.set('par', String(view.size));
  const text = p.toString();
  return text ? `?${text}` : '';
}

/** A search shorter than this is not sent: one letter matches nearly everything and says nothing. */
export const effectiveQuery = (q: string) => (q.trim().length >= SEARCH_MIN ? q.trim() : '');

export const hasFilters = (view: Pick<NotificationsView, 'type' | 'q'>) => Boolean(view.type) || effectiveQuery(view.q) !== '';

export const lastPage = (total: number, size: number) => Math.max(1, Math.ceil(total / size));

/**
 * The page numbers to show: the first, the last and the neighbours of the current one, with a gap (`null`) where numbers are left out.
 * Ten pages or fewer are shown whole.
 */
export function pageWindow(current: number, count: number): Array<number | null> {
  if (count <= 7) return Array.from({ length: count }, (_, i) => i + 1);
  const keep = new Set([1, count, current - 1, current, current + 1].filter((n) => n >= 1 && n <= count));
  const sorted = [...keep].sort((a, b) => a - b);
  const out: Array<number | null> = [];
  sorted.forEach((n, i) => { if (i > 0 && n - sorted[i - 1] > 1) out.push(sorted[i - 1] + 2 === n ? n - 1 : null); out.push(n); });
  return out;
}
