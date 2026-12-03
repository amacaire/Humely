// Pure (Vitest-testable): what the reseller's tools (team, grouped actions, consolidated report, library, palette) show —
// the shapes the API answers, how a selection of clients is kept, how a verdict or a figure is worded. What is ALLOWED is the API's: each
// organisation decides for itself (rights, hierarchy, last owner, MFA, module…), and these helpers only read the verdicts back.

import type { OrgStatus, Role, SubscriptionState } from './portfolio-view';
import { tx } from './i18n';
import { pageScore, tokensOf } from './palette-match';

// ── Grouped actions ───────────────────────────────────────────────────────────────────────────────────────────────────────────────────

export type BulkOutcome = 'OK' | 'SKIPPED' | 'REFUSED' | 'FAILED';
export type BulkResult = { organizationId: string; organizationName: string; outcome: BulkOutcome; message: string; detail?: Record<string, unknown> };
export type BulkSummary = { total: number; ok: number; skipped: number; refused: number; failed: number };
export type BulkRun = { batchId: string; action: string; dryRun: boolean; headline: string; summary: BulkSummary; results: BulkResult[] };

/** The word of a verdict. In a preview it is conditional ("serait fait"): nothing has happened yet, and the screen never pretends it has. */
export function outcomeLabel(outcome: BulkOutcome, dryRun: boolean): string {
  switch (outcome) {
    case 'OK': return dryRun ? 'Sera fait' : 'Fait';
    case 'SKIPPED': return 'Rien à faire';
    case 'REFUSED': return 'Refusé';
    default: return 'Erreur';
  }
}

const OUTCOME_ORDER: Record<BulkOutcome, number> = { FAILED: 0, REFUSED: 1, OK: 2, SKIPPED: 3 };

/** The problems first: someone reading a result of 80 lines must see what did NOT go through before what did. Stable inside each group. */
export function sortResults(results: BulkResult[]): BulkResult[] {
  return results.map((r, i) => ({ r, i })).sort((a, b) => OUTCOME_ORDER[a.r.outcome] - OUTCOME_ORDER[b.r.outcome] || a.i - b.i).map(({ r }) => r);
}

/** What the confirmation button of a preview may say: nothing to do → no button. */
export const canApply = (run: BulkRun | null): boolean => Boolean(run && run.dryRun && run.summary.ok > 0);

// ── A selection of clients ────────────────────────────────────────────────────────────────────────────────────────────────────────────

export const toggleId = (selected: ReadonlySet<string>, id: string): Set<string> => { const next = new Set(selected); if (next.has(id)) next.delete(id); else next.add(id); return next; };
export const addIds = (selected: ReadonlySet<string>, ids: string[]): Set<string> => new Set([...selected, ...ids]);
export const removeIds = (selected: ReadonlySet<string>, ids: string[]): Set<string> => { const drop = new Set(ids); return new Set([...selected].filter((id) => !drop.has(id))); };
/** 'all' / 'some' / 'none' of `ids` in the selection: drives a tri-state "select this page" checkbox. */
export function selectionState(selected: ReadonlySet<string>, ids: string[]): 'none' | 'some' | 'all' {
  if (ids.length === 0) return 'none';
  const count = ids.filter((id) => selected.has(id)).length;
  return count === 0 ? 'none' : count === ids.length ? 'all' : 'some';
}
export const MAX_SELECTION = 200;
export const selectionLabel = (n: number): string => (n === 0 ? 'Aucune organisation sélectionnée' : n === 1 ? '1 organisation sélectionnée' : `${n} organisations sélectionnées`);
/** The selection is over the API's limit: said BEFORE the person asks, not as an error after. */
export const overLimit = (n: number): boolean => n > MAX_SELECTION;

// ── Commercial stage (private to the reseller) ───────────────────────────────────────────────────────────────────────────────────────

export type CommercialStatus = 'PROSPECT' | 'PILOT' | 'CLIENT' | 'AT_RISK' | 'CHURNED';
export const COMMERCIAL_OPTIONS: Array<{ value: CommercialStatus; label: string }> = [
  { value: 'PROSPECT', label: 'Prospect' }, { value: 'PILOT', label: 'Pilote' }, { value: 'CLIENT', label: 'Client' }, { value: 'AT_RISK', label: 'À risque' }, { value: 'CHURNED', label: 'Perdu' },
];
export const COMMERCIAL_LABEL: Record<CommercialStatus, string> = Object.fromEntries(COMMERCIAL_OPTIONS.map((o) => [o.value, o.label])) as Record<CommercialStatus, string>;

// ── The team matrix ───────────────────────────────────────────────────────────────────────────────────────────────────────────────────

export type TeamClient = { id: string; name: string; status: OrgStatus; role: Role; canInvite: boolean; canRemove: boolean; owners: number; admins: number; analysts: number; pendingInvitations: number };
export type TeamPerson = { userId: string; name: string; email: string; isYou: boolean; counts: { total: number; OWNER: number; ADMIN: number; ANALYST: number }; cells: Record<string, { role: Role; customRoleName: string | null }> };
export type TeamResponse = { clients: TeamClient[]; clientTotal: number; truncated: boolean; maxColumns: number; people: TeamPerson[]; page: number; pages: number; total: number };
export type PersonDetail = { userId: string; name: string; email: string; isYou: boolean; clients: Array<{ id: string; name: string; status: OrgStatus; role: Role; customRoleName: string | null; canRemove: boolean }> };

export const ROLE_SHORT: Record<Role, string> = { OWNER: 'Propriétaire', ADMIN: 'Admin', ANALYST: 'Analyste' };
export const ROLE_LETTER: Record<Role, string> = { OWNER: 'P', ADMIN: 'A', ANALYST: 'L' };

/** "Propriétaire sur 2, administrateur sur 3, analyste sur 1" — a person's reach in words. */
export function reachLine(counts: TeamPerson['counts']): string {
  const parts = [
    counts.OWNER ? `propriétaire sur ${counts.OWNER}` : null,
    counts.ADMIN ? `administrateur sur ${counts.ADMIN}` : null,
    counts.ANALYST ? `analyste sur ${counts.ANALYST}` : null,
  ].filter(Boolean);
  const text = parts.join(', ');
  return text ? text.charAt(0).toUpperCase() + text.slice(1) : 'Aucun accès';
}

/** A cell of the matrix, in words for a screen reader and short for the eye. */
export function cellText(cell: { role: Role; customRoleName: string | null } | undefined): { short: string; full: string } {
  if (!cell) return { short: '—', full: 'Aucun accès' };
  return { short: cell.customRoleName ? 'Perso' : ROLE_SHORT[cell.role], full: cell.customRoleName ? `${cell.customRoleName} (profil ${ROLE_SHORT[cell.role].toLowerCase()})` : ROLE_SHORT[cell.role] };
}

// ── Consolidated report ───────────────────────────────────────────────────────────────────────────────────────────────────────────────

export type DataState = 'MEASURED' | 'INSUFFICIENT' | 'MASKED' | 'NONE';
export type ReportCounts = { exposures: number; clicks: number; reported: number; trainingAssigned: number; trainingCompleted: number };
export type ReportRow = {
  organizationId: string; name: string; status: OrgStatus; commercialStatus: string | null; subscription: SubscriptionState | null; employees: number | null;
  score: number | null; level: string | null; trend: 'IMPROVING' | 'STABLE' | 'DETERIORATING' | 'INSUFFICIENT_DATA' | null; change30d: number | null; change90d: number | null;
  clickRate: number | null; reportRate: number | null; trainingRate: number | null; coverage: number | null; calculatedOn: string | null;
  dataState: DataState; counts: ReportCounts | null; population: number | null; measured: number | null;
};
export type RateTotals = { clients: number; exposures: number; clicks: number; reported: number; trainingAssigned: number; trainingCompleted: number; clickRate: number | null; reportRate: number | null; trainingRate: number | null };
export type ReportSummary = {
  clients: number; measured: number; insufficient: number; masked: number; none: number; averageScore: number | null; medianScore: number | null; totals: RateTotals;
  improving: number; deteriorating: number; stable: number; byLevel: Record<string, number>; highestRisk: Array<{ organizationId: string; name: string; score: number; level: string | null }>;
};
export type ReportOverview = { rows: ReportRow[]; excluded: number; summary: ReportSummary; generatedAt: string };

export const pct = (v: number | null): string => (v === null ? '—' : `${v} %`);
/** Points of risk gained (+) or lost (−): a LOWER score is better, so a fall is good news — the words say so, the sign alone would not. */
export function changeText(points: number | null): { text: string; tone: 'good' | 'bad' | 'flat' | 'none' } {
  if (points === null) return { text: '—', tone: 'none' };
  if (points === 0) return { text: 'stable', tone: 'flat' };
  return points < 0 ? { text: `−${Math.abs(points)} pts (mieux)`, tone: 'good' } : { text: `+${points} pts (moins bien)`, tone: 'bad' };
}

// ── Reading the state of a client's data, and the exact rates ─────────────────────────────────────────────────────────────────────────

/** What a client's figures are, in words. Only MEASURED is a score: the others are NOT "zero risk" and must never read as good news. */
export const DATA_STATE_TEXT: Record<DataState, { label: string; hint: string }> = {
  MEASURED: { label: 'Mesuré', hint: 'Un score de risque existe.' },
  INSUFFICIENT: { label: 'Données insuffisantes', hint: 'Le calcul a tourné mais ne peut pas encore noter : pas ou trop peu d’activité. Ce n’est pas un risque nul.' },
  MASKED: { label: 'Masqué', hint: 'Trop peu de personnes pour montrer un chiffre sans désigner quelqu’un.' },
  NONE: { label: 'Jamais calculé', hint: 'Aucun calcul de risque n’a encore tourné pour ce client.' },
};
export const STATE_ORDER: DataState[] = ['MEASURED', 'INSUFFICIENT', 'MASKED', 'NONE'];
export const STALE_AFTER_DAYS = 14;
/** The last calculation is old: the figure is real but no longer current. */
export function staleDays(calculatedOn: string | null, now: Date = new Date()): number | null {
  if (!calculatedOn) return null;
  const days = Math.floor((now.getTime() - new Date(`${calculatedOn}T00:00:00Z`).getTime()) / 86_400_000);
  return days > STALE_AFTER_DAYS ? days : null;
}
/** "5 clics / 41 messages" — the counts behind a rate, so a percentage is never a bare number. */
export const rateBasis = (num: number, den: number, unit: string): string => `${num.toLocaleString('fr-FR')} / ${den.toLocaleString('fr-FR')} ${unit}`;

/** The segments of the risk-level bar: every client of the scope is in exactly one, the unmeasured ones apart (never inside "low risk"). */
export function levelSegments(summary: Pick<ReportSummary, 'byLevel' | 'insufficient' | 'masked' | 'none'>): Array<{ key: string; label: string; count: number; tone: string }> {
  const levels: Array<[string, string, string]> = [['VERY_LOW', 'Très faible', 'bg-emerald-500'], ['LOW', 'Faible', 'bg-lime-500'], ['MODERATE', 'Modéré', 'bg-amber-400'], ['HIGH', 'Élevé', 'bg-orange-500'], ['VERY_HIGH', 'Très élevé', 'bg-rose-600']];
  return [
    ...levels.map(([key, label, tone]) => ({ key, label, tone, count: summary.byLevel[key] ?? 0 })),
    { key: 'UNMEASURED', label: 'Sans mesure exploitable', tone: 'bg-slate-300 dark:bg-slate-600', count: summary.insufficient + summary.masked + summary.none },
  ];
}

/** Filters a report by data state (an empty selection = all). */
export function filterByState(rows: ReportRow[], states: DataState[]): ReportRow[] {
  return states.length === 0 ? rows : rows.filter((r) => states.includes(r.dataState));
}

export const TREND_TEXT: Record<NonNullable<ReportRow['trend']>, string> = { IMPROVING: 'En amélioration', STABLE: 'Stable', DETERIORATING: 'En dégradation', INSUFFICIENT_DATA: 'Données insuffisantes' };
export const LEVEL_TEXT: Record<string, string> = { VERY_LOW: 'Très faible', LOW: 'Faible', MODERATE: 'Modéré', HIGH: 'Élevé', VERY_HIGH: 'Très élevé' };

export type ReportSortKey = 'name' | 'score' | 'change30d' | 'clickRate' | 'reportRate' | 'trainingRate';
/** Sorts a copy; a client without a figure always goes LAST, whatever the direction (an empty cell is never "the best" or "the worst"). */
export function sortReportRows(rows: ReportRow[], key: ReportSortKey, direction: 'asc' | 'desc'): ReportRow[] {
  const sign = direction === 'asc' ? 1 : -1;
  return [...rows].sort((a, b) => {
    if (key === 'name') return a.name.localeCompare(b.name, 'fr', { sensitivity: 'base' }) * sign;
    const x = a[key]; const y = b[key];
    if (x === null && y === null) return a.name.localeCompare(b.name, 'fr', { sensitivity: 'base' });
    if (x === null) return 1;
    if (y === null) return -1;
    return (x - y) * sign || a.name.localeCompare(b.name, 'fr', { sensitivity: 'base' });
  });
}

// ── The library ───────────────────────────────────────────────────────────────────────────────────────────────────────────────────────

export type LibraryType = 'PAGE_TEMPLATE' | 'EMAIL_TEMPLATE' | 'COURSE' | 'SCENARIO';
export type LibraryItem = { type: LibraryType; id: string; name: string; category: string; available: boolean; reason?: string; pushedTo: number };
export type LibraryResponse = { source: { id: string; name: string }; types: Array<{ type: LibraryType; label: string; readable: boolean }>; items: LibraryItem[] };
export const LIBRARY_TYPE_LABEL: Record<LibraryType, string> = { PAGE_TEMPLATE: 'Page', EMAIL_TEMPLATE: 'Modèle d’e-mail', COURSE: 'Formation', SCENARIO: 'Scénario' };
export const LIBRARY_TYPE_PLURAL: Record<LibraryType, string> = { PAGE_TEMPLATE: 'Pages', EMAIL_TEMPLATE: 'Modèles d’e-mail', COURSE: 'Formations', SCENARIO: 'Scénarios' };
export const LIBRARY_ORDER: LibraryType[] = ['SCENARIO', 'EMAIL_TEMPLATE', 'PAGE_TEMPLATE', 'COURSE'];
export const itemKey = (item: { type: LibraryType; id: string }): string => `${item.type}:${item.id}`;
export function groupLibrary(items: LibraryItem[]): Array<{ type: LibraryType; label: string; items: LibraryItem[] }> {
  return LIBRARY_ORDER.map((type) => ({ type, label: LIBRARY_TYPE_PLURAL[type], items: items.filter((i) => i.type === type).sort((a, b) => a.name.localeCompare(b.name, 'fr', { sensitivity: 'base' })) })).filter((g) => g.items.length > 0);
}
export const pushedLabel = (n: number): string => (n === 0 ? 'Pas encore poussé' : n === 1 ? 'Poussé chez 1 client' : `Poussé chez ${n} clients`);

/** Where the copies of a source's items went, among the clients of the scope (GET /portfolio/library/distribution). */
export type DistributionClient = { id: string; name: string; status: OrgStatus; canCreate: boolean };
export type DistributionResponse = { clients: DistributionClient[]; items: Array<{ type: LibraryType; id: string; presentIn: string[] }> };
export type ItemPresence = { present: DistributionClient[]; missing: DistributionClient[]; total: number };
/**
 * Present = a copy was PUSHED there (the record of the push, not what the client has since renamed or deleted). Missing = every other client of the scope.
 * An item the push never reached has an empty `present`, never an absent row: "0 of 12" is a fact, not missing data.
 */
export function itemPresence(item: { type: LibraryType; id: string }, distribution: DistributionResponse | undefined): ItemPresence | null {
  if (!distribution) return null;
  const row = distribution.items.find((i) => i.type === item.type && i.id === item.id);
  const where = new Set(row?.presentIn ?? []);
  const present = distribution.clients.filter((c) => where.has(c.id));
  const missing = distribution.clients.filter((c) => !where.has(c.id));
  return { present, missing, total: distribution.clients.length };
}

/** The line of one item inside a client's verdict of a library push. */
export type PushLine = { type: LibraryType; name: string; status: 'COPIED' | 'WOULD_COPY' | 'ALREADY' | 'REFUSED'; message?: string };
export function pushLineText(line: PushLine): string {
  const base = `${LIBRARY_TYPE_LABEL[line.type]} « ${line.name} »`;
  switch (line.status) {
    case 'COPIED': return `${base} — copié`;
    case 'WOULD_COPY': return `${base} — sera copié`;
    case 'ALREADY': return `${base} — déjà présent (non écrasé)`;
    default: return `${base} — refusé${line.message ? ` : ${line.message}` : ''}`;
  }
}

// ── The command palette ───────────────────────────────────────────────────────────────────────────────────────────────────────────────

export type QuickClient = { id: string; name: string; logoUrl: string | null; status: OrgStatus; role: Role; favorite: boolean; lastAccessedAt: string | null };
export type QuickResponse = { total: number; favorites: QuickClient[]; recent: QuickClient[]; results: QuickClient[] };

/** The families of pages the search knows (the product's, the organisation's configuration, the person's account); the clients are their own family. */
export type PageSection = 'pages' | 'configuration' | 'account';
export type PaletteEntry =
  | { kind: 'client'; key: string; label: string; hint: string; client: QuickClient }
  | { kind: 'page'; key: string; label: string; hint: string; href: string; section: PageSection; /** The area the page belongs to (its place in the sidebar or in Configuration), when it adds something to the title. */ area?: string };
export type PaletteSource = { label: string; href: string; keywords?: string; area?: string; section?: PageSection };

const SECTION_RANK: Record<PageSection, number> = { pages: 0, configuration: 1, account: 2 };

/**
 * The entries of the palette in the order they are offered — which is the order they are drawn in and the order the arrow keys walk: what is typed first
 * (the clients the server found), then the pages that answer EVERY word typed, best first within each family and the family with the best answer first.
 * With nothing typed: the pinned clients, the recent ones (a pin is not repeated) and the pages in the order of the menus. A page matches on its title,
 * its area or its keywords, accents and case aside.
 */
export function paletteEntries(query: string, quick: QuickResponse | undefined, pages: PaletteSource[]): PaletteEntry[] {
  const tokens = tokensOf(query);
  const client = (c: QuickClient, hint: string): PaletteEntry => ({ kind: 'client', key: `client:${c.id}`, label: c.name, hint, client: c });
  const page = (p: PaletteSource): PaletteEntry => ({ kind: 'page', key: `page:${p.href}`, label: p.label, hint: tx('Page'), href: p.href, section: p.section ?? 'pages', area: p.area });
  if (tokens.length > 0) {
    const scored = pages.map((p, i) => ({ p, i, score: pageScore(tokens, p) })).filter((x): x is { p: PaletteSource; i: number; score: number } => x.score !== null);
    const best = new Map<PageSection, number>();
    for (const x of scored) { const section = x.p.section ?? 'pages'; best.set(section, Math.min(best.get(section) ?? Infinity, x.score)); }
    scored.sort((a, b) => {
      const sa = a.p.section ?? 'pages', sb = b.p.section ?? 'pages';
      if (sa !== sb) return (best.get(sa)! - best.get(sb)!) || (SECTION_RANK[sa] - SECTION_RANK[sb]);
      return (a.score - b.score) || (a.i - b.i);
    });
    return [...(quick?.results ?? []).map((c) => client(c, c.status === 'ACTIVE' ? tx('Client') : tx('Client suspendu'))), ...scored.map((x) => page(x.p))];
  }
  const pinned = quick?.favorites ?? [];
  const pinnedIds = new Set(pinned.map((c) => c.id));
  return [...pinned.map((c) => client(c, tx('Épinglé'))), ...(quick?.recent ?? []).filter((c) => !pinnedIds.has(c.id)).map((c) => client(c, tx('Récent'))), ...pages.map(page)];
}

/** Which entry an arrow key lands on: wraps around, never out of range, safe on an empty list. */
export const moveActive = (index: number, delta: 1 | -1, length: number): number => (length === 0 ? 0 : (index + delta + length) % length);

/**
 * Whether a key event is the palette shortcut (Ctrl+K, or ⌘K on a Mac) — and not someone typing "k" in a field with a modifier meaning something else.
 *
 * `key` is optional on purpose: the DOM types promise a string, but Chrome dispatches a bare `keydown` with NO `key` when a suggestion is picked from
 * a field's autocomplete / autofill list (e.g. an e-mail address in "Destinataires du rapport"). That event is not a keystroke, so it is simply not the shortcut.
 */
export function isPaletteShortcut(e: { key?: string; ctrlKey: boolean; metaKey: boolean; altKey: boolean; shiftKey: boolean }): boolean {
  return typeof e.key === 'string' && e.key.toLowerCase() === 'k' && (e.ctrlKey || e.metaKey) && !e.altKey && !e.shiftKey;
}

// ── The report, read for decisions ────────────────────────────────────────────────────────────────────────────────────────────────────────

/** How much of the scope the figures stand on: four states, never mixed — a client without a score is counted apart, not as "no risk". */
export function coverageParts(summary: Pick<ReportSummary, 'measured' | 'insufficient' | 'masked' | 'none'>): Array<{ key: DataState; label: string; count: number; tone: string }> {
  return [
    { key: 'MEASURED', label: 'Mesurés', count: summary.measured, tone: 'bg-violet-600' },
    { key: 'MASKED', label: 'Masqués', count: summary.masked, tone: 'bg-slate-400' },
    { key: 'INSUFFICIENT', label: 'Données insuffisantes', count: summary.insufficient, tone: 'bg-amber-400' },
    { key: 'NONE', label: 'Jamais calculés', count: summary.none, tone: 'bg-slate-200 dark:bg-slate-600' },
  ];
}

/** The five risk levels of the MEASURED clients only (the unmeasured are in the coverage bar, not here). */
export function measuredLevelSegments(summary: Pick<ReportSummary, 'byLevel'>): Array<{ key: string; label: string; count: number; tone: string }> {
  const levels: Array<[string, string, string]> = [['VERY_LOW', 'Très faible', 'bg-emerald-500'], ['LOW', 'Faible', 'bg-lime-500'], ['MODERATE', 'Modéré', 'bg-amber-400'], ['HIGH', 'Élevé', 'bg-orange-500'], ['VERY_HIGH', 'Très élevé', 'bg-rose-600']];
  return levels.map(([key, label, tone]) => ({ key, label, tone, count: summary.byLevel[key] ?? 0 }));
}

/** Where the measured clients are heading over 30 days — counted from the rows, among the measured only. */
export function trendParts(rows: ReportRow[]): { improving: number; stable: number; deteriorating: number; unknown: number; measured: number } {
  const measured = rows.filter((r) => r.dataState === 'MEASURED');
  const count = (t: ReportRow['trend']) => measured.filter((r) => r.trend === t).length;
  const improving = count('IMPROVING'), stable = count('STABLE'), deteriorating = count('DETERIORATING');
  return { improving, stable, deteriorating, unknown: measured.length - improving - stable - deteriorating, measured: measured.length };
}

export type Accompaniment = { organizationId: string; name: string; reasons: string[]; rank: number };
/**
 * The clients worth a conversation: measured, at a high or very high risk level, or getting worse. Not a league table — a short list of reasons, most pressing first
 * (very high, high, then those whose risk rose most). A client without a score never appears here: it is not "fine", it is unknown, and the table says so.
 */
export function accompaniments(rows: ReportRow[], limit = 5): { items: Accompaniment[]; total: number } {
  const picked = rows.filter((r) => r.dataState === 'MEASURED' && ((r.level === 'HIGH' || r.level === 'VERY_HIGH') || r.trend === 'DETERIORATING')).map((r) => {
    const reasons: string[] = [];
    if (r.level === 'VERY_HIGH' || r.level === 'HIGH') reasons.push(`Risque ${LEVEL_TEXT[r.level].toLowerCase()}${r.score !== null ? ` (${r.score})` : ''}`);
    if (r.trend === 'DETERIORATING') reasons.push(r.change30d !== null && r.change30d > 0 ? `En dégradation (+${r.change30d} pts en 30 j)` : 'En dégradation');
    return { organizationId: r.organizationId, name: r.name, reasons, rank: r.level === 'VERY_HIGH' ? 0 : r.level === 'HIGH' ? 1 : 2, rise: r.change30d ?? 0 };
  }).sort((a, b) => a.rank - b.rank || b.rise - a.rise || a.name.localeCompare(b.name, 'fr', { sensitivity: 'base' }));
  return { items: picked.slice(0, limit).map(({ organizationId, name, reasons, rank }) => ({ organizationId, name, reasons, rank })), total: picked.length };
}
