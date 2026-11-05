// Pure (Jest-testable): the reseller's LIBRARY — content written once (in one of their own organisations) and pushed, BY COPY, to N clients.
//
// A copy is independent from the first instant: its own id, its own owner, nothing pointing back. Editing the source later changes nothing
// in a client; deleting a client's copy changes nothing in the source. That is what keeps clients isolated from each other — and from the
// reseller's own organisation. A copy therefore never carries a reference to something that belongs to ANOTHER organisation: a link to a
// platform (global) item survives, a link to an item the push also copies is re-pointed at the copy, anything else is dropped and reported.

export const LIBRARY_TYPES = ['PAGE_TEMPLATE', 'EMAIL_TEMPLATE', 'COURSE', 'SCENARIO'] as const;
export type LibraryType = (typeof LIBRARY_TYPES)[number];

/** Dependencies first: a scenario may point at a page, an e-mail or a course that travels with it. */
export const PUSH_ORDER: Record<LibraryType, number> = { PAGE_TEMPLATE: 0, EMAIL_TEMPLATE: 1, COURSE: 2, SCENARIO: 3 };
export const MAX_LIBRARY_ITEMS = 25;

export const TYPE_LABELS: Record<LibraryType, string> = { PAGE_TEMPLATE: 'Page', EMAIL_TEMPLATE: 'Modèle d’e-mail', COURSE: 'Formation', SCENARIO: 'Scénario' };

/** The right a person needs to READ a type in the source organisation, and to CREATE it in a client. */
export const READ_PERMISSION: Record<LibraryType, string> = { PAGE_TEMPLATE: 'templates.view', EMAIL_TEMPLATE: 'templates.view', SCENARIO: 'templates.view', COURSE: 'training.view' };
export const CREATE_PERMISSION: Record<LibraryType, string> = { PAGE_TEMPLATE: 'templates.create', EMAIL_TEMPLATE: 'templates.create', SCENARIO: 'templates.create', COURSE: 'training.create' };
/** Scenarios live in the Simulator module and courses in Training: a client without it cannot receive them. */
export const REQUIRED_MODULE: Partial<Record<LibraryType, 'SIMULATOR' | 'TRAINING'>> = { SCENARIO: 'SIMULATOR', COURSE: 'TRAINING' };

export type LibraryItemRef = { type: LibraryType; id: string };

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

/** The items asked for: known types, well-formed ids, no duplicates, at most MAX_LIBRARY_ITEMS, dependencies first. */
export function cleanItems(input: unknown): { items: LibraryItemRef[]; tooMany: boolean } {
  if (!Array.isArray(input)) return { items: [], tooMany: false };
  const seen = new Set<string>();
  const items: LibraryItemRef[] = [];
  for (const raw of input) {
    const type = (raw as { type?: unknown } | null)?.type;
    const id = (raw as { id?: unknown } | null)?.id;
    if (typeof type !== 'string' || !(LIBRARY_TYPES as readonly string[]).includes(type) || typeof id !== 'string' || !UUID.test(id)) continue;
    const key = `${type}:${id.toLowerCase()}`;
    if (seen.has(key)) continue;
    seen.add(key);
    items.push({ type: type as LibraryType, id: id.toLowerCase() });
  }
  const ordered = items.sort((a, b) => PUSH_ORDER[a.type] - PUSH_ORDER[b.type]);
  return { items: ordered.slice(0, MAX_LIBRARY_ITEMS), tooMany: ordered.length > MAX_LIBRARY_ITEMS };
}

/**
 * What a link found on a copied item becomes in the client. `ownerOrganizationId` is who owns the linked item (null: the platform's own).
 * `copies` maps the source ids this push has already copied to their copy in THIS client.
 */
export function resolveLink(
  linkedId: string | null | undefined,
  ownerOrganizationId: string | null | undefined,
  sourceOrganizationId: string,
  copies: ReadonlyMap<string, string>,
): { id: string | null; dropped: boolean } {
  if (!linkedId) return { id: null, dropped: false };
  if (ownerOrganizationId === null) return { id: linkedId, dropped: false };
  if (ownerOrganizationId === sourceOrganizationId) {
    const copy = copies.get(linkedId);
    return copy ? { id: copy, dropped: false } : { id: null, dropped: true };
  }
  return { id: null, dropped: true };
}

// ── Course images ─────────────────────────────────────────────────────────────────────────────────────────────────────────────────

/** An image a course holds in its own organisation's folder: /uploads/course-images/<organisation id>/<random id>.<ext>. */
const COURSE_IMAGE = /\/uploads\/course-images\/([0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12})\/([0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}\.(?:png|jpe?g|webp|gif))/gi;

export type CourseImageRef = { url: string; fileName: string };

/** The images of the SOURCE organisation found anywhere in a value (any string, however deep): each is copied into the client's own folder. */
export function courseImageRefs(value: unknown, sourceOrganizationId: string): CourseImageRef[] {
  const found = new Map<string, CourseImageRef>();
  const visit = (node: unknown) => {
    if (typeof node === 'string') {
      for (const match of node.matchAll(COURSE_IMAGE)) {
        if (match[1].toLowerCase() === sourceOrganizationId.toLowerCase()) found.set(match[0], { url: match[0], fileName: match[2] });
      }
    } else if (Array.isArray(node)) node.forEach(visit);
    else if (node && typeof node === 'object') Object.values(node).forEach(visit);
  };
  visit(value);
  return [...found.values()];
}

/** A copy of the value in which each source image URL is replaced by the one in `mapping`. What is not a string, or not in the map, is untouched. */
export function rewriteCourseImages<T>(value: T, mapping: ReadonlyMap<string, string>): T {
  const visit = (node: unknown): unknown => {
    if (typeof node === 'string') return node.replace(COURSE_IMAGE, (whole) => mapping.get(whole) ?? whole);
    if (Array.isArray(node)) return node.map(visit);
    if (node && typeof node === 'object') return Object.fromEntries(Object.entries(node).map(([k, v]) => [k, visit(v)]));
    return node;
  };
  return visit(value) as T;
}
