// Pure (Vitest-testable): what the reseller's tools (team matrix, grouped actions, consolidated report, subscriptions, library, palette) show —
// the shapes the API answers, how a selection of clients is kept, how a verdict or a figure is worded. What is ALLOWED is the API's: each
// organisation decides for itself (rights, hierarchy, last owner, MFA, module…), and these helpers only read the verdicts back.

import type { OrgStatus, Role, SubscriptionState } from './portfolio-view';
import { tx } from './i18n';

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

// ── Subscriptions and renewals ────────────────────────────────────────────────────────────────────────────────────────────────────────

export type SubscriptionRow = { id: string; name: string; status: OrgStatus; role: Role; state: SubscriptionState; plan: string | null; billing: string | null; nextDate: string | null; daysLeft: number | null; canManageBilling: boolean; tags: string[]; commercialStatus: string | null; employees: number | null; members: number };
export type SubscriptionsResponse = { items: SubscriptionRow[]; counters: { total: number; subscribed: number; renewing30: number; trial: number; trialEnded: number; paymentLate: number } };
const PLAN_LABEL: Record<string, string> = { essentiel: 'Essentiel', pro: 'Pro', academie: 'Académie' };
export const planLabel = (plan: string | null): string => (plan ? PLAN_LABEL[plan] ?? plan : '—');
export const billingLabel = (billing: string | null): string => (billing === 'monthly' ? 'Mensuel' : billing === 'yearly' || billing === 'annual' ? 'Annuel' : '—');

/** "dans 10 jours", "demain", "aujourd'hui", "il y a 2 jours" — when the next date falls. */
export function dueText(daysLeft: number | null): string {
  if (daysLeft === null) return '—';
  if (daysLeft === 0) return 'aujourd’hui';
  if (daysLeft === 1) return 'demain';
  if (daysLeft === -1) return 'hier';
  return daysLeft > 0 ? `dans ${daysLeft} jours` : `il y a ${Math.abs(daysLeft)} jours`;
}

export type SubscriptionFilter = 'ALL' | 'RENEWING' | 'TRIAL' | 'LATE' | 'ENDED';
export function filterSubscriptions(rows: SubscriptionRow[], filter: SubscriptionFilter): SubscriptionRow[] {
  switch (filter) {
    case 'RENEWING': return rows.filter((r) => r.state === 'SUBSCRIBED' && r.daysLeft !== null && r.daysLeft >= 0 && r.daysLeft <= 30);
    case 'TRIAL': return rows.filter((r) => r.state === 'TRIAL' || r.state === 'TRIAL_ENDING');
    case 'LATE': return rows.filter((r) => r.state === 'PAYMENT_LATE');
    case 'ENDED': return rows.filter((r) => r.state === 'TRIAL_ENDED');
    default: return rows;
  }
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

export type PaletteEntry =
  | { kind: 'client'; key: string; label: string; hint: string; client: QuickClient }
  | { kind: 'page'; key: string; label: string; hint: string; href: string };

/**
 * The entries of the palette in the order they are offered: what is typed first, then — with nothing typed — the pinned clients, the recent ones
 * and the pages. A client already shown as a pin does not appear again as a recent one. A page matches on its label or its keywords, accents and
 * case aside.
 */
export function paletteEntries(query: string, quick: QuickResponse | undefined, pages: Array<{ label: string; href: string; keywords?: string }>): PaletteEntry[] {
  const norm = (v: string) => v.normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase();
  const q = norm(query.trim());
  const client = (c: QuickClient, hint: string): PaletteEntry => ({ kind: 'client', key: `client:${c.id}`, label: c.name, hint, client: c });
  const pageEntries = pages.filter((p) => !q || norm(`${p.label} ${p.keywords ?? ''}`).includes(q)).map((p): PaletteEntry => ({ kind: 'page', key: `page:${p.href}`, label: p.label, hint: tx('Page'), href: p.href }));
  if (q) return [...(quick?.results ?? []).map((c) => client(c, c.status === 'ACTIVE' ? tx('Client') : tx('Client suspendu'))), ...pageEntries];
  const pinned = quick?.favorites ?? [];
  const pinnedIds = new Set(pinned.map((c) => c.id));
  return [...pinned.map((c) => client(c, tx('Épinglé'))), ...(quick?.recent ?? []).filter((c) => !pinnedIds.has(c.id)).map((c) => client(c, tx('Récent'))), ...pageEntries];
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
