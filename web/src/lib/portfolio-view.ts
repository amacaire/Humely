// Pure (Vitest-testable): the reseller's portfolio as the interface reads it — the shapes the API answers (GET /portfolio, GET /portfolio/:id),
// the filters the page keeps, how they become a query string, and how a signal or a state is worded. Everything that DECIDES (what needs
// attention, who sees what) is the API's: nothing here recomputes it.

export type Role = 'OWNER' | 'ADMIN' | 'ANALYST';
export type OrgStatus = 'ACTIVE' | 'SUSPENDED' | 'ARCHIVED';
export type Severity = 'critical' | 'warning' | 'info';
export type Signal = { code: string; severity: Severity; label: string; count?: number };
export type SubscriptionState = 'SUBSCRIBED' | 'TRIAL' | 'TRIAL_ENDING' | 'TRIAL_ENDED' | 'PAYMENT_LATE' | 'NONE';

export type PortfolioItem = {
  id: string; name: string; role: Role; customRoleName: string | null; logoUrl: string | null; memberCount: number; createdAt: string; status: OrgStatus;
  /** Commercial state and signals: filled only for the organisations the person owns or administers. */
  subscription: { state: SubscriptionState; status: string | null; plan: string | null; billing: string | null; trialEndsAt: string | null; currentPeriodEnd: string | null } | null;
  productAccess: boolean; deletionScheduledAt: string | null; employeeCount: number | null; lastActivityAt: string | null;
  attention: Signal[]; tags: string[];
  /** The person's PRIVATE commercial stage and pin for this client, and when they last entered it. */
  commercialStatus: string | null; favorite: boolean; lastAccessedAt: string | null;
  /** Another organisation of the same account has the same name (the list then shows when each was created). */
  homonym?: boolean;
};

export type Counters = { total: number; active: number; suspended: number; archived: number; attention: number; trial: number; paymentLate: number; employees: number; employeeClients: number; members: number };
export type PortfolioResponse = { items: PortfolioItem[]; page: number; pages: number; total: number; pageSize: number; counters: Counters; queue: PortfolioItem[]; tags: string[] };

export type SortKey = 'name' | 'role' | 'members' | 'created' | 'attention' | 'activity' | 'recent';
export type StatusFilter = 'OPEN' | OrgStatus | 'ALL';
export type Filters = { search: string; status: StatusFilter; subscription: SubscriptionState | ''; commercial: string; favorite: boolean; attention: boolean; sort: SortKey; page: number; pageSize: number };

export const DEFAULT_FILTERS: Filters = { search: '', status: 'OPEN', subscription: '', commercial: '', favorite: false, attention: false, sort: 'name', page: 1, pageSize: 25 };

/** The query string for GET /portfolio: only what differs from the defaults, so the same view always gives the same key. */
export function toQueryString(f: Filters): string {
  const q = new URLSearchParams();
  if (f.search.trim()) q.set('search', f.search.trim());
  if (f.status !== DEFAULT_FILTERS.status) q.set('status', f.status);
  if (f.subscription) q.set('subscription', f.subscription);
  if (f.commercial) q.set('commercial', f.commercial);
  if (f.favorite) q.set('favorite', '1');
  if (f.attention) q.set('attention', '1');
  if (f.sort !== DEFAULT_FILTERS.sort) q.set('sort', f.sort);
  if (f.page > 1) q.set('page', String(f.page));
  if (f.pageSize !== DEFAULT_FILTERS.pageSize) q.set('pageSize', String(f.pageSize));
  const s = q.toString();
  return s ? `?${s}` : '';
}

/** Is the list narrowed by something the person chose (page, size and sort do not count)? */
export const hasActiveFilters = (f: Filters): boolean => Boolean(f.search.trim() || f.status !== 'OPEN' || f.subscription || f.commercial || f.favorite || f.attention);

export const SORT_OPTIONS: Array<{ value: SortKey; label: string }> = [
  { value: 'name', label: 'Nom (A → Z)' },
  { value: 'attention', label: 'Priorité (à traiter d’abord)' },
  { value: 'recent', label: 'Ouverts récemment par moi' },
  { value: 'activity', label: 'Activité récente' },
  { value: 'created', label: 'Plus récents' },
  { value: 'members', label: 'Nombre de membres' },
  { value: 'role', label: 'Mon rôle' },
];

export const SUBSCRIPTION_OPTIONS: Array<{ value: SubscriptionState | ''; label: string }> = [
  { value: '', label: 'Tous les abonnements' },
  { value: 'SUBSCRIBED', label: 'Abonnés' },
  { value: 'TRIAL', label: 'En essai' },
  { value: 'TRIAL_ENDING', label: 'Essai bientôt terminé' },
  { value: 'TRIAL_ENDED', label: 'Essai terminé' },
  { value: 'PAYMENT_LATE', label: 'Paiement en retard' },
];

export const SUBSCRIPTION_STATE_LABEL: Record<SubscriptionState, string> = { SUBSCRIBED: 'Abonné', TRIAL: 'En essai', TRIAL_ENDING: 'Essai bientôt terminé', TRIAL_ENDED: 'Essai terminé', PAYMENT_LATE: 'Paiement en retard', NONE: '—' };

export const STATUS_LABEL: Record<OrgStatus, string> = { ACTIVE: 'Active', SUSPENDED: 'Suspendue', ARCHIVED: 'Archivée' };

/** What each status does, in the words shown next to the action that sets it. */
export const STATUS_EFFECT: Record<OrgStatus, string> = {
  ACTIVE: 'Tout fonctionne : modules, envois et formations.',
  SUSPENDED: 'Tout s’arrête (simulations, formations, envois, synchronisations) ; aucune donnée n’est supprimée. Réversible à tout moment.',
  ARCHIVED: 'Comme la suspension, et le client quitte le portefeuille par défaut. Réversible à tout moment.',
};


/** "créée le 4 novembre 2026 à 21:52" — for two organisations that share a name; never an identifier. */
export function createdLabel(iso: string): string {
  const d = new Date(iso);
  return `créée le ${d.toLocaleDateString('fr-FR', { day: 'numeric', month: 'long', year: 'numeric' })} à ${d.toLocaleTimeString('fr-FR', { hour: '2-digit', minute: '2-digit' })}`;
}

/** The severity as a colour family, always paired with an icon and the label — colour is never the only signal. */
export type Tone = 'bad' | 'warn' | 'neutral';
export const toneOf = (severity: Severity): Tone => (severity === 'critical' ? 'bad' : severity === 'warning' ? 'warn' : 'neutral');

/** The most urgent signals first, at most `max`, and how many are left out. */
export function visibleSignals(signals: Signal[], max = 2): { shown: Signal[]; hidden: number } {
  return { shown: signals.slice(0, max), hidden: Math.max(0, signals.length - max) };
}

/** A short factual line about the client's commercial state, for a manager. Null when there is nothing worth saying. */
export function subscriptionLine(sub: PortfolioItem['subscription'], now: Date = new Date()): string | null {
  if (!sub) return null;
  const date = (iso: string) => new Date(iso).toLocaleDateString('fr-FR', { day: 'numeric', month: 'long' });
  switch (sub.state) {
    case 'SUBSCRIBED': return sub.currentPeriodEnd ? `Abonné · renouvellement le ${date(sub.currentPeriodEnd)}` : 'Abonné';
    case 'PAYMENT_LATE': return 'Paiement en retard';
    case 'TRIAL_ENDED': return 'Essai terminé — aucun abonnement';
    case 'TRIAL':
    case 'TRIAL_ENDING': {
      if (!sub.trialEndsAt) return 'En essai';
      const days = Math.max(0, Math.ceil((new Date(sub.trialEndsAt).getTime() - now.getTime()) / 86_400_000));
      return `Essai · ${days} jour${days > 1 ? 's' : ''} restant${days > 1 ? 's' : ''} (jusqu’au ${date(sub.trialEndsAt)})`;
    }
    default: return null;
  }
}

/** "aujourd'hui", "hier", "il y a 12 jours" — how long ago the last human action in the client was. Null when there is none to tell. */
export function activityLabel(iso: string | null, now: Date = new Date()): string | null {
  if (!iso) return null;
  const days = Math.floor((now.getTime() - new Date(iso).getTime()) / 86_400_000);
  if (days <= 0) return 'actif aujourd’hui';
  if (days === 1) return 'actif hier';
  return `actif il y a ${days} jours`;
}

// ── The client summary (GET /portfolio/:id) ───────────────────────────────────────────────────────────────────────────────────────────

export type ClientSummary = {
  id: string; name: string; status: OrgStatus; createdAt: string; country: string; timezone: string; logoUrl: string | null; role: Role; customRoleName: string | null; memberCount: number;
  subscription: PortfolioItem['subscription']; deletionScheduledAt: string | null; attention: Signal[]; employeeCount: number | null;
  risk: { suppressed: true } | { suppressed: false; score: number | null; level: string | null; trend: string; dataState: string; calculatedOn: string } | null;
  recentCampaigns: Array<{ id: string; name: string; status: string; createdAt: string }> | null;
  team: Array<{ id: string; name: string; email: string; role: Role; customRoleName: string | null; isYou: boolean }> | null;
  pendingInvitations: number | null;
  activity: Array<{ action: string; actorEmail: string; createdAt: string }> | null;
  private: { note: string; tags: string[]; commercialStatus: string | null; favorite: boolean };
  actions: { changeStatus: boolean; leave: boolean };
};

const RISK_LEVEL: Record<string, string> = { VERY_LOW: 'Très faible', LOW: 'Faible', MODERATE: 'Modéré', HIGH: 'Élevé', VERY_HIGH: 'Très élevé' };
const RISK_TREND: Record<string, string> = { IMPROVING: 'en amélioration', STABLE: 'stable', DETERIORATING: 'en dégradation', INSUFFICIENT_DATA: 'tendance non mesurable' };

/** The human-risk reading of a client in words. Null when the person may not see it (no `risk.view` there). */
export function riskText(risk: ClientSummary['risk']): { headline: string; detail: string | null } | null {
  if (!risk) return null;
  if (risk.suppressed) return { headline: 'Masqué', detail: 'Trop peu de collaborateurs pour afficher un chiffre sans identifier quelqu’un.' };
  if (risk.dataState === 'NO_DATA' || !risk.level) return { headline: 'Pas encore mesuré', detail: 'Lancez une simulation pour obtenir une première mesure.' };
  const trend = RISK_TREND[risk.trend] ?? null;
  return { headline: `Niveau ${(RISK_LEVEL[risk.level] ?? risk.level).toLowerCase()}`, detail: [risk.score !== null ? `score ${risk.score}` : null, trend].filter(Boolean).join(' · ') || null };
}

const CAMPAIGN_STATUS: Record<string, string> = { DRAFT: 'Brouillon', SCHEDULED: 'Planifiée', QUEUED: 'En file', RUNNING: 'En cours', PAUSED: 'En pause', COMPLETED: 'Terminée', CANCELLED: 'Annulée', FAILED: 'En échec' };
export const campaignStatusLabel = (status: string): string => CAMPAIGN_STATUS[status] ?? status;

/** The status a client can move to from where it is (the OWNER's actions). */
export function statusActions(status: OrgStatus): Array<{ to: OrgStatus; label: string; danger: boolean }> {
  switch (status) {
    case 'ACTIVE': return [{ to: 'SUSPENDED', label: 'Suspendre', danger: true }, { to: 'ARCHIVED', label: 'Archiver', danger: true }];
    case 'SUSPENDED': return [{ to: 'ACTIVE', label: 'Réactiver', danger: false }, { to: 'ARCHIVED', label: 'Archiver', danger: true }];
    default: return [{ to: 'ACTIVE', label: 'Réactiver', danger: false }];
  }
}
