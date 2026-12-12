// Pure (Jest-testable): the rules of the reseller's PORTFOLIO — what needs attention in a client organisation, how the list is filtered,
// sorted and paged, how a private note and tags are cleaned. The service (portfolio.service.ts) only gathers the facts; every decision is here.

import { parseScope } from './portfolio-scope';

export type OrgStatus = 'ACTIVE' | 'SUSPENDED' | 'ARCHIVED';
export type Severity = 'critical' | 'warning' | 'info';
export type SignalCode = 'DELETION_REQUESTED' | 'PAYMENT_LATE' | 'TRIAL_ENDED' | 'TRIAL_ENDING' | 'CAMPAIGN_FAILED' | 'DIRECTORY_SYNC_ERROR' | 'REAL_REPORTS_PENDING' | 'RISK_DETERIORATING' | 'NO_EMPLOYEES' | 'DORMANT';
export type Signal = { code: SignalCode; severity: Severity; label: string; count?: number };
export type SubscriptionState = 'SUBSCRIBED' | 'TRIAL' | 'TRIAL_ENDING' | 'TRIAL_ENDED' | 'PAYMENT_LATE' | 'NONE';
export type Role = 'OWNER' | 'ADMIN' | 'ANALYST';

// The reseller's own commercial stage for a client — private to them (organization_private_meta), never shown to the client.
export const COMMERCIAL_STATUSES = ['PROSPECT', 'PILOT', 'CLIENT', 'AT_RISK', 'CHURNED'] as const;
export type CommercialStatus = (typeof COMMERCIAL_STATUSES)[number];
export const COMMERCIAL_LABELS: Record<CommercialStatus, string> = { PROSPECT: 'Prospect', PILOT: 'Pilote', CLIENT: 'Client', AT_RISK: 'À risque', CHURNED: 'Perdu' };
/** Anything that is not one of the stages is "none" (null): the field is optional and never rejects a save. */
export const normalizeCommercialStatus = (value: unknown): CommercialStatus | null => (typeof value === 'string' && (COMMERCIAL_STATUSES as readonly string[]).includes(value) ? (value as CommercialStatus) : null);

export const TRIAL_WARNING_DAYS = 7;
export const DORMANT_DAYS = 30;
export const FAILED_CAMPAIGN_DAYS = 30;
const DAY = 24 * 60 * 60 * 1000;
const SEVERITY_RANK: Record<Severity, number> = { critical: 0, warning: 1, info: 2 };

/** Where an organisation stands commercially. `NONE` = predates the trial (no date, no subscription): never locked, nothing to say. */
export function subscriptionState(input: { subscriptionStatus: string | null; trialEndsAt: Date | null; now?: Date }): SubscriptionState {
  const now = input.now ?? new Date();
  const status = input.subscriptionStatus;
  if (status === 'active' || status === 'trialing') return 'SUBSCRIBED';
  if (status === 'past_due' || status === 'unpaid') return 'PAYMENT_LATE';
  if (!input.trialEndsAt) return 'NONE';
  const left = input.trialEndsAt.getTime() - now.getTime();
  if (left <= 0) return 'TRIAL_ENDED';
  return left <= TRIAL_WARNING_DAYS * DAY ? 'TRIAL_ENDING' : 'TRIAL';
}

export const trialDaysLeft = (trialEndsAt: Date | null, now: Date = new Date()): number | null =>
  trialEndsAt ? Math.max(0, Math.ceil((trialEndsAt.getTime() - now.getTime()) / DAY)) : null;

export type SignalFacts = {
  status: OrgStatus;
  deletionRequested: boolean;
  subscription: SubscriptionState;
  trialEndsAt: Date | null;
  failedCampaigns: number;
  directoryErrors: number;
  pendingReports: number;
  employeeCount: number;
  lastActivityAt: Date | null;
  createdAt: Date;
  /** The client's own latest risk trend and the points gained over 30 days — only when the caller may read its risk and the figure is not hidden. */
  riskTrend?: string | null;
  riskChange30d?: number | null;
  now?: Date;
};

const bySeverity = (a: Signal, b: Signal) => SEVERITY_RANK[a.severity] - SEVERITY_RANK[b.severity];

/**
 * What needs the reseller's attention in ONE client. A pending erasure always comes first. An organisation that is suspended or archived is
 * switched off on purpose: it raises nothing but a pending erasure — no "dormant", no "no employees" noise about a client the reseller stopped.
 */
export function attentionSignals(f: SignalFacts): Signal[] {
  const now = f.now ?? new Date();
  const out: Signal[] = [];
  if (f.deletionRequested) out.push({ code: 'DELETION_REQUESTED', severity: 'critical', label: 'Suppression demandée' });
  if (f.status !== 'ACTIVE') return out;

  if (f.subscription === 'PAYMENT_LATE') out.push({ code: 'PAYMENT_LATE', severity: 'critical', label: 'Paiement en retard' });
  if (f.subscription === 'TRIAL_ENDED') out.push({ code: 'TRIAL_ENDED', severity: 'critical', label: 'Essai terminé, aucun abonnement' });
  if (f.subscription === 'TRIAL_ENDING') {
    const days = trialDaysLeft(f.trialEndsAt, now) ?? 0;
    out.push({ code: 'TRIAL_ENDING', severity: 'warning', label: days <= 1 ? 'Essai : dernier jour' : `Essai : ${days} jours restants`, count: days });
  }
  if (f.failedCampaigns > 0) out.push({ code: 'CAMPAIGN_FAILED', severity: 'warning', label: f.failedCampaigns > 1 ? `${f.failedCampaigns} campagnes en échec` : 'Une campagne en échec', count: f.failedCampaigns });
  if (f.directoryErrors > 0) out.push({ code: 'DIRECTORY_SYNC_ERROR', severity: 'warning', label: 'Synchronisation de l’annuaire en erreur' });
  if (f.pendingReports > 0) out.push({ code: 'REAL_REPORTS_PENDING', severity: 'warning', label: f.pendingReports > 1 ? `${f.pendingReports} signalements à qualifier` : 'Un signalement à qualifier', count: f.pendingReports });

  // The risk model's own verdict on the trend (never a threshold invented here): a client whose risk is rising is a client to call before it says so itself.
  if (f.riskTrend === 'DETERIORATING') {
    const gained = f.riskChange30d !== null && f.riskChange30d !== undefined && f.riskChange30d > 0 ? Math.round(f.riskChange30d) : null;
    out.push({ code: 'RISK_DETERIORATING', severity: 'warning', label: gained ? `Risque en hausse : +${gained} pts en 30 j` : 'Risque en dégradation', count: gained ?? undefined });
  }

  const ageDays = (now.getTime() - f.createdAt.getTime()) / DAY;
  if (f.employeeCount === 0 && ageDays >= 2) out.push({ code: 'NO_EMPLOYEES', severity: 'info', label: 'Aucun collaborateur importé' });
  else if (ageDays >= DORMANT_DAYS && (!f.lastActivityAt || now.getTime() - f.lastActivityAt.getTime() >= DORMANT_DAYS * DAY)) out.push({ code: 'DORMANT', severity: 'info', label: `Aucune activité depuis ${DORMANT_DAYS} jours` });
  return out.sort(bySeverity);
}

export const worstSeverity = (signals: Signal[]): Severity | null => (signals.length ? signals.reduce((a, b) => (SEVERITY_RANK[b.severity] < SEVERITY_RANK[a.severity] ? b : a)).severity : null);

// ── The portfolio list ────────────────────────────────────────────────────────────────────────────────────────────────────────────────

export type PortfolioItem = {
  id: string;
  name: string;
  role: Role;
  customRoleName: string | null;
  logoUrl: string | null;
  memberCount: number;
  createdAt: string;
  status: OrgStatus;
  /** Commercial facts and signals are only told to those who manage the organisation (OWNER, ADMIN): null / [] for the others. */
  subscription: { state: SubscriptionState; status: string | null; plan: string | null; billing: string | null; trialEndsAt: string | null; currentPeriodEnd: string | null } | null;
  productAccess: boolean;
  deletionScheduledAt: string | null;
  employeeCount: number | null;
  lastActivityAt: string | null;
  attention: Signal[];
  tags: string[];
  /**
   * The client's latest risk, from its own snapshot: only where the caller may read its risk figures (`risk.view` there) and the figure is not hidden by the
   * client's confidentiality threshold. null otherwise — never a zero, which would read as "no risk". A lower score is better.
   */
  risk: { score: number; level: string | null; trend: string | null; change30d: number | null; calculatedOn: string } | null;
  /** The reseller's private commercial stage, and whether they pinned the client. */
  commercialStatus: CommercialStatus | null;
  favorite: boolean;
  /** When this account last entered the client (null: never since this was recorded). */
  lastAccessedAt: string | null;
  /** Another organisation of the same account has the same name (case and accents aside): the list then says when each was created. */
  homonym?: boolean;
  /** The client requires MFA and the account has none: nothing but its name and status is told (portfolio-access `mfaBlocked`). */
  mfaRequired?: boolean;
};

export type StatusFilter = 'OPEN' | OrgStatus | 'ALL';
export type SortKey = 'name' | 'role' | 'members' | 'created' | 'attention' | 'activity' | 'recent' | 'risk';
export type PortfolioQuery = {
  /** An explicit scope: only these clients (a filter of what is shown; the list is always the caller's own, so an id outside it matches nothing). */
  ids: string[] | null;
  search: string;
  status: StatusFilter;
  subscription: SubscriptionState | null;
  tag: string | null;
  commercial: CommercialStatus | 'NONE' | null;
  favorite: boolean;
  attention: boolean;
  sort: SortKey;
  page: number;
  pageSize: number;
};

export const MAX_PAGE_SIZE = 100;
export const DEFAULT_PAGE_SIZE = 25;
const STATUS_FILTERS: StatusFilter[] = ['OPEN', 'ACTIVE', 'SUSPENDED', 'ARCHIVED', 'ALL'];
const SORTS: SortKey[] = ['name', 'role', 'members', 'created', 'attention', 'activity', 'recent', 'risk'];
const SUBSCRIPTIONS: SubscriptionState[] = ['SUBSCRIBED', 'TRIAL', 'TRIAL_ENDING', 'TRIAL_ENDED', 'PAYMENT_LATE', 'NONE'];

const toInt = (value: string | undefined, fallback: number, min: number, max: number) => {
  const n = value !== undefined && /^\d{1,6}$/.test(value) ? Number(value) : NaN;
  return Number.isFinite(n) ? Math.min(max, Math.max(min, n)) : fallback;
};

/** Reads the query string. Never throws: an unknown value falls back to the default (the default view hides ARCHIVED clients). */
export function parsePortfolioQuery(raw: Record<string, string | undefined>): PortfolioQuery {
  const upper = (v?: string) => (v ?? '').toUpperCase();
  return {
    ids: parseScope({ ids: raw.ids }).ids,
    search: (raw.search ?? '').trim().slice(0, 100),
    status: (STATUS_FILTERS as string[]).includes(upper(raw.status)) ? (upper(raw.status) as StatusFilter) : 'OPEN',
    subscription: (SUBSCRIPTIONS as string[]).includes(upper(raw.subscription)) ? (upper(raw.subscription) as SubscriptionState) : null,
    tag: raw.tag && raw.tag.trim() ? raw.tag.trim().slice(0, 30) : null,
    commercial: upper(raw.commercial) === 'NONE' ? 'NONE' : normalizeCommercialStatus(upper(raw.commercial)),
    favorite: raw.favorite === '1' || raw.favorite === 'true',
    attention: raw.attention === '1' || raw.attention === 'true',
    sort: (SORTS as string[]).includes(raw.sort ?? '') ? (raw.sort as SortKey) : 'name',
    page: toInt(raw.page, 1, 1, 100_000),
    pageSize: toInt(raw.pageSize, DEFAULT_PAGE_SIZE, 1, MAX_PAGE_SIZE),
  };
}

const norm = (value: string) => value.normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase();
const ROLE_ORDER: Record<Role, number> = { OWNER: 0, ADMIN: 1, ANALYST: 2 };
const SEVERITY_SCORE: Record<Severity, number> = { critical: 0, warning: 1, info: 2 };

function matches(item: PortfolioItem, q: PortfolioQuery): boolean {
  if (q.ids && !q.ids.includes(item.id)) return false;
  if (q.status === 'OPEN' ? item.status === 'ARCHIVED' : q.status !== 'ALL' && item.status !== q.status) return false;
  if (q.search && !norm(item.name).includes(norm(q.search))) return false;
  // « En essai » is every trial still running, the one about to end included (the list's own tile counts them together).
  if (q.subscription && !(q.subscription === 'TRIAL' ? item.subscription?.state === 'TRIAL' || item.subscription?.state === 'TRIAL_ENDING' : item.subscription?.state === q.subscription)) return false;
  if (q.tag && !item.tags.some((t) => norm(t) === norm(q.tag!))) return false;
  if (q.commercial && (q.commercial === 'NONE' ? item.commercialStatus !== null : item.commercialStatus !== q.commercial)) return false;
  if (q.favorite && !item.favorite) return false;
  if (q.attention && item.attention.length === 0) return false;
  return true;
}

function compare(a: PortfolioItem, b: PortfolioItem, sort: SortKey): number {
  const byName = a.name.localeCompare(b.name, 'fr', { sensitivity: 'base' });
  switch (sort) {
    case 'role': return ROLE_ORDER[a.role] - ROLE_ORDER[b.role] || byName;
    case 'members': return b.memberCount - a.memberCount || byName;
    case 'created': return b.createdAt.localeCompare(a.createdAt) || byName;
    case 'recent': return (b.lastAccessedAt ?? '').localeCompare(a.lastAccessedAt ?? '') || byName;
    case 'activity': return (b.lastActivityAt ?? '').localeCompare(a.lastActivityAt ?? '') || byName;
    // Highest risk first; the clients without a figure last (they are not "safe", they are unknown).
    case 'risk': return (b.risk?.score ?? -1) - (a.risk?.score ?? -1) || byName;
    case 'attention': {
      const rank = (i: PortfolioItem) => (i.attention.length ? SEVERITY_SCORE[worstSeverity(i.attention)!] : 3);
      return rank(a) - rank(b) || b.attention.length - a.attention.length || byName;
    }
    default: return byName;
  }
}

export function filterAndSort(items: PortfolioItem[], q: PortfolioQuery): PortfolioItem[] {
  return items.filter((i) => matches(i, q)).sort((a, b) => compare(a, b, q.sort));
}

export function paginate<T>(items: T[], page: number, pageSize: number): { items: T[]; page: number; pages: number; total: number } {
  const pages = Math.max(1, Math.ceil(items.length / pageSize));
  const current = Math.min(Math.max(1, page), pages);
  return { items: items.slice((current - 1) * pageSize, current * pageSize), page: current, pages, total: items.length };
}

/** The ids of organisations whose name another one of the account also bears. */
export function duplicateNameIds(items: Array<{ id: string; name: string }>): Set<string> {
  const count = new Map<string, number>();
  for (const i of items) count.set(norm(i.name.trim()), (count.get(norm(i.name.trim())) ?? 0) + 1);
  return new Set(items.filter((i) => (count.get(norm(i.name.trim())) ?? 0) > 1).map((i) => i.id));
}

/** The headline figures, over the WHOLE portfolio (never the filtered view): they are what the filters chips and the page's top line say. */
export type Counters = {
  total: number; active: number; suspended: number; archived: number; attention: number; trial: number; paymentLate: number;
  /** People: employees of the clients the caller MANAGES (only they are told it — `employeeClients` says how many clients that is), and members of every open client. */
  employees: number; employeeClients: number; members: number;
};
export function portfolioCounters(items: PortfolioItem[]): Counters {
  const open = items.filter((i) => i.status !== 'ARCHIVED');
  return {
    total: open.length,
    active: items.filter((i) => i.status === 'ACTIVE').length,
    suspended: items.filter((i) => i.status === 'SUSPENDED').length,
    archived: items.filter((i) => i.status === 'ARCHIVED').length,
    attention: open.filter((i) => i.attention.length > 0).length,
    trial: open.filter((i) => i.subscription?.state === 'TRIAL' || i.subscription?.state === 'TRIAL_ENDING').length,
    paymentLate: open.filter((i) => i.subscription?.state === 'PAYMENT_LATE').length,
    employees: open.reduce((t, i) => t + (i.employeeCount ?? 0), 0),
    employeeClients: open.filter((i) => i.employeeCount !== null).length,
    members: open.reduce((t, i) => t + i.memberCount, 0),
  };
}

/** The "À traiter" queue: the open clients that raise something, the most urgent first, at most `limit`. */
export function attentionQueue(items: PortfolioItem[], limit = 8): PortfolioItem[] {
  return items.filter((i) => i.status !== 'ARCHIVED' && i.attention.length > 0).sort((a, b) => compare(a, b, 'attention')).slice(0, limit);
}

// ── Private note and tags ───────────────────────────────────────────────────────────────────────────────────────────────────────────

export const MAX_TAGS = 10;
export const MAX_TAG_LENGTH = 30;
export const MAX_NOTE_LENGTH = 2000;

/** Up to 10 tags of up to 30 characters: trimmed, inner spaces collapsed, control characters dropped, duplicates (case and accents aside) removed. */
export function normalizeTags(input: unknown): string[] {
  if (!Array.isArray(input)) return [];
  const seen = new Set<string>();
  const out: string[] = [];
  for (const raw of input) {
    if (typeof raw !== 'string') continue;
    // eslint-disable-next-line no-control-regex
    const tag = raw.replace(/[\u0000-\u001f\u007f]/g, ' ').replace(/\s+/g, ' ').trim().slice(0, MAX_TAG_LENGTH).trim();
    if (!tag || seen.has(norm(tag))) continue;
    seen.add(norm(tag));
    out.push(tag);
    if (out.length === MAX_TAGS) break;
  }
  return out;
}

export function normalizeNote(input: unknown): string {
  // eslint-disable-next-line no-control-regex
  return typeof input === 'string' ? input.replace(/\r\n/g, '\n').replace(/[\u0000-\u0008\u000b\u000c\u000e-\u001f\u007f]/g, '').slice(0, MAX_NOTE_LENGTH) : '';
}
