// What the audit log screen shows around the raw entries, as pure functions: the target of an event in words (not "organization · 00000000…"), the shape of the
// actor (a person or the platform), the periods one can pick, and the list of active filters with the way to remove each. Nothing here reads or
// invents data: it only words what the API recorded.

import { tr, tx } from './i18n';
import { AUTOMATIC_ACTOR_PREFIX } from './audit-constants';

export type AuditEntryLike = { actorEmail: string; resourceType: string | null; resourceId: string | null; targetLabel?: string | null };

/** The kinds of target the API records, in words. An unknown kind falls back to a readable form of its own code. */
const TARGET_KIND: Record<string, string> = {
  organization: tx('Organisation'),
  user: tx('Membre'),
  custom_role: tx('Rôle sur mesure'),
  employee: tx('Collaborateur'),
  group: tx('Groupe'),
  campaign: tx('Campagne'),
  risk_calculation_run: tx('Calcul du risque'),
  risk_report: tx('Rapport de risque'),
  risk_individual_list: tx('Liste individuelle du risque'),
  risk_recommendation: tx('Recommandation de risque'),
  training: tx('Formation'),
  program: tx('Programme'),
  template: tx('Modèle'),
  smtp_config: tx('Serveur d’envoi'),
  invitation: tx('Invitation'),
  report: tx('Rapport'),
  employee_export: tx('Export de collaborateurs'),
};

/** « risk_calculation_run » → « Calcul du risque » ; an unknown « some_new_kind » → « Some new kind ». */
export function targetKind(resourceType: string | null): string | null {
  if (!resourceType) return null;
  const known = TARGET_KIND[resourceType];
  if (known) return tr(known);
  const words = resourceType.split('_').filter(Boolean).join(' ');
  return words ? `${words.charAt(0).toUpperCase()}${words.slice(1)}` : null;
}

/** A long identifier shortened for a table (« 63ef2d00… »), the full one staying available in the detail. */
export const shortId = (id: string, length = 8) => (id.length > length + 2 ? `${id.slice(0, length)}…` : id);

export type TargetView = { kind: string | null; name: string | null; id: string | null };

/**
 * The target of an event: its kind in words, its name when the API resolved one (a member), its identifier when there is one. The organisation itself
 * is simply « Organisation » — its identifier is the tenant's own and says nothing more to the person reading.
 */
export function targetView(entry: AuditEntryLike): TargetView {
  const kind = targetKind(entry.resourceType);
  if (entry.resourceType === 'organization') return { kind, name: null, id: entry.resourceId };
  return { kind, name: entry.targetLabel ?? null, id: entry.resourceId };
}

export const isAutomatic = (actorEmail: string) => actorEmail.startsWith(AUTOMATIC_ACTOR_PREFIX);

/** « system@phishaware » → « Plateforme » (the platform acting on its own); a person keeps their address. */
export const actorName = (actorEmail: string) => (isAutomatic(actorEmail) ? tr('Plateforme') : actorEmail);

/** One or two letters for the actor's mark. */
export function actorInitials(actorEmail: string): string {
  const local = actorEmail.split('@')[0] ?? '';
  const parts = local.split(/[._-]+/).filter(Boolean);
  const letters = (parts.length > 1 ? `${parts[0][0]}${parts[1][0]}` : local.slice(0, 2)) || '?';
  return letters.toUpperCase();
}

export type PeriodId = 'all' | '1' | '7' | '30' | '90' | '365' | 'custom';
export const PERIOD_PRESETS: Array<{ id: Exclude<PeriodId, 'custom'>; days: number; label: string }> = [
  { id: 'all', days: 0, label: tx('Tout') },
  { id: '1', days: 1, label: tx('24 h') },
  { id: '7', days: 7, label: tx('7 jours') },
  { id: '30', days: 30, label: tx('30 jours') },
  { id: '90', days: 90, label: tx('90 jours') },
  { id: '365', days: 365, label: tx('12 mois') },
];

/**
 * The bounds the API takes (`from` inclusive, `to` exclusive) for a period: a preset counts back from now; a custom range takes two calendar days
 * (the last one included, so `to` is the start of the day after). An unreadable date gives no bound rather than a wrong one.
 */
export function periodBounds(period: PeriodId, custom: { from: string; to: string }, now = new Date()): { from?: string; to?: string } {
  if (period === 'custom') {
    const out: { from?: string; to?: string } = {};
    const from = custom.from ? new Date(`${custom.from}T00:00:00`) : null;
    const to = custom.to ? new Date(`${custom.to}T00:00:00`) : null;
    if (from && !Number.isNaN(from.getTime())) out.from = from.toISOString();
    if (to && !Number.isNaN(to.getTime())) { to.setDate(to.getDate() + 1); out.to = to.toISOString(); }
    return out;
  }
  const days = PERIOD_PRESETS.find((p) => p.id === period)?.days ?? 0;
  return days ? { from: new Date(now.getTime() - days * 86_400_000).toISOString() } : {};
}

export type AuditFilterState = { text: string; action: string; actor: string; period: PeriodId; custom: { from: string; to: string }; hideAutomatic: boolean };
export const NO_FILTER: AuditFilterState = { text: '', action: '', actor: '', period: 'all', custom: { from: '', to: '' }, hideAutomatic: false };

export type ActiveFilter = { key: 'text' | 'action' | 'actor' | 'period' | 'automatic'; label: string };

/** The filters that narrow the log right now, each worded so it can be shown as a removable chip. `actionLabel` words the action code the person picked. */
export function activeFilters(state: AuditFilterState, actionLabel: (code: string) => string, dateLabel: (iso: string) => string): ActiveFilter[] {
  const out: ActiveFilter[] = [];
  if (state.text.trim().length >= 2) out.push({ key: 'text', label: tr('« {text} »', { text: state.text.trim() }) });
  if (state.action) out.push({ key: 'action', label: actionLabel(state.action) });
  if (state.actor) out.push({ key: 'actor', label: state.actor });
  if (state.period === 'custom' && (state.custom.from || state.custom.to)) {
    out.push({ key: 'period', label: state.custom.from && state.custom.to ? tr('Du {from} au {to}', { from: dateLabel(state.custom.from), to: dateLabel(state.custom.to) }) : state.custom.from ? tr('Depuis le {from}', { from: dateLabel(state.custom.from) }) : tr('Jusqu’au {to}', { to: dateLabel(state.custom.to) }) });
  } else if (state.period !== 'all' && state.period !== 'custom') {
    out.push({ key: 'period', label: tr(PERIOD_PRESETS.find((p) => p.id === state.period)?.label ?? state.period) });
  }
  if (state.hideAutomatic) out.push({ key: 'automatic', label: tr('Sans les événements automatiques') });
  return out;
}

/** The query string of the log (and of its export): the same filters in the same words, so what is exported is what is shown. */
export function auditQuery(state: AuditFilterState, qActions: string[], now = new Date()): URLSearchParams {
  const p = new URLSearchParams();
  if (state.action) p.set('actions', state.action);
  if (state.actor) p.set('actor', state.actor);
  const text = state.text.replace(/\s+/g, ' ').trim();
  if (text.length >= 2) {
    p.set('q', text);
    if (qActions.length) p.set('qActions', qActions.join(','));
  }
  const bounds = periodBounds(state.period, state.custom, now);
  if (bounds.from) p.set('from', bounds.from);
  if (bounds.to) p.set('to', bounds.to);
  if (state.hideAutomatic) p.set('automatic', 'false');
  return p;
}

/** The recorded details of an event as « label : value » lines, from its metadata — only what is really there, scalar values only. */
export function metadataRows(metadata: Record<string, unknown> | null | undefined): Array<{ key: string; value: string }> {
  if (!metadata) return [];
  const rows: Array<{ key: string; value: string }> = [];
  for (const [key, value] of Object.entries(metadata)) {
    if (value === null || value === undefined || key === 'changes') continue;
    if (typeof value === 'object') { if (Array.isArray(value) && value.every((v) => typeof v !== 'object')) rows.push({ key, value: value.join(', ') }); continue; }
    rows.push({ key, value: typeof value === 'boolean' ? (value ? tr('oui') : tr('non')) : String(value) });
  }
  return rows;
}
