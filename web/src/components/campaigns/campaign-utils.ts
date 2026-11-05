export type CampaignStatus = 'DRAFT' | 'SCHEDULED' | 'QUEUED' | 'RUNNING' | 'PAUSED' | 'COMPLETED' | 'CANCELLED' | 'FAILED';

export type Campaign = {
  id: string;
  name: string;
  objective: string;
  status: CampaignStatus;
  recipientCount: number;
  scheduledAt?: string | null;
  startedAt?: string | null;
  completedAt?: string | null;
  createdAt: string;
  metrics: { sent: number; delivered: number; opened: number; clicked: number; submitted?: number; reported: number };
};

export const STATUS_LABEL: Record<CampaignStatus, string> = {
  DRAFT: 'Brouillon', SCHEDULED: 'Planifiée', QUEUED: 'En file', RUNNING: 'En cours', PAUSED: 'En pause', COMPLETED: 'Terminée', CANCELLED: 'Annulée', FAILED: 'Échec',
};

export const OBJECTIVE_LABEL: Record<string, string> = {
  REDUCE_CLICKS: 'Réduire les clics', IMPROVE_REPORTING: 'Améliorer le signalement', TEST_TEAM: 'Tester une équipe', RAISE_AWARENESS: 'Sensibiliser',
};

/** Filters shown as tabs: a few meaningful groups instead of eight raw statuses. Order is deliberate (not
 * alphabetical or status-table order): the four most-used views first — En cours, Brouillons, Terminées, Toutes —
 * then the rarer ones, which only ever appear in the tab bar at all once there's something in them (see the
 * page's own render logic, which hides an empty, non-default category). */
export const FILTERS = [
  { id: 'ACTIVE', label: 'En cours', statuses: ['RUNNING', 'QUEUED'] },
  { id: 'DRAFT', label: 'Brouillons', statuses: ['DRAFT'] },
  { id: 'COMPLETED', label: 'Terminées', statuses: ['COMPLETED'] },
  { id: 'ALL', label: 'Toutes', statuses: null },
  { id: 'PAUSED', label: 'En pause', statuses: ['PAUSED'] },
  { id: 'SCHEDULED', label: 'Planifiées', statuses: ['SCHEDULED'] },
  { id: 'STOPPED', label: 'Annulées / échec', statuses: ['CANCELLED', 'FAILED'] },
] as const;
export type FilterId = (typeof FILTERS)[number]['id'];

export const inFilter = (campaign: Campaign, filter: FilterId) => {
  const f = FILTERS.find((x) => x.id === filter)!;
  return f.statuses === null || (f.statuses as readonly string[]).includes(campaign.status);
};

export const SORTS = [
  { id: 'recent', label: 'Plus récentes' },
  { id: 'name', label: 'Nom (A → Z)' },
  { id: 'clicks', label: 'Taux de clic (élevé d’abord)' },
  { id: 'reports', label: 'Taux de signalement (élevé d’abord)' },
] as const;
export type SortId = (typeof SORTS)[number]['id'];

/** Rate over e-mails actually sent; null when nothing was sent (a draft has no rate, not "0 %"). */
export const rate = (value: number, sent: number): number | null => (sent > 0 ? Math.round((value / sent) * 100) : null);
export const clickRate = (c: Campaign) => rate(c.metrics.clicked, c.metrics.sent);
export const reportRate = (c: Campaign) => rate(c.metrics.reported, c.metrics.sent);

export function sortCampaigns(list: Campaign[], sort: SortId): Campaign[] {
  const copy = [...list];
  const by = (get: (c: Campaign) => number | null) => copy.sort((a, b) => (get(b) ?? -1) - (get(a) ?? -1));
  if (sort === 'name') return copy.sort((a, b) => a.name.localeCompare(b.name, 'fr'));
  if (sort === 'clicks') return by(clickRate);
  if (sort === 'reports') return by(reportRate);
  return copy.sort((a, b) => b.createdAt.localeCompare(a.createdAt));
}

const dateFmt = new Intl.DateTimeFormat('fr-FR', { day: 'numeric', month: 'short', year: 'numeric' });
const dateTimeFmt = new Intl.DateTimeFormat('fr-FR', { day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' });

/** The one date that matters for the campaign's current state. */
export function contextDate(c: Campaign): string {
  if (c.status === 'SCHEDULED' && c.scheduledAt) return `Prévue le ${dateTimeFmt.format(new Date(c.scheduledAt))}`;
  if (c.status === 'COMPLETED' && c.completedAt) return `Terminée le ${dateFmt.format(new Date(c.completedAt))}`;
  if (c.startedAt) return `Lancée le ${dateFmt.format(new Date(c.startedAt))}`;
  return `Créée le ${dateFmt.format(new Date(c.createdAt))}`;
}

export function summarize(campaigns: Campaign[]) {
  const sum = campaigns.reduce((a, c) => ({ sent: a.sent + c.metrics.sent, clicked: a.clicked + c.metrics.clicked, reported: a.reported + c.metrics.reported, submitted: a.submitted + (c.metrics.submitted ?? 0) }), { sent: 0, clicked: 0, reported: 0, submitted: 0 });
  const count = (...s: CampaignStatus[]) => campaigns.filter((c) => s.includes(c.status)).length;
  return {
    active: count('RUNNING', 'QUEUED'), scheduled: count('SCHEDULED'), drafts: count('DRAFT'), failed: count('FAILED'), paused: count('PAUSED'),
    sent: sum.sent, clickRate: rate(sum.clicked, sum.sent), reportRate: rate(sum.reported, sum.sent), submitRate: rate(sum.submitted, sum.sent),
  };
}
