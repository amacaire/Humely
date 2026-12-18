// Model of the account inventory (/sentinel/identities and /sentinel/privileged): filters <-> address, and the words for what the API returns.
// One row is one account as read in one directory. Nothing here merges, ranks or scores accounts: values come from GET /sentinel/identities.

import { dateTime, KIND_LABEL, MFA_META, shortDate, type IdentityRow, type MfaStatus, type Overview } from './sentinel';

export const SOURCE_LABEL: Record<string, string> = { ENTRA: 'Microsoft 365', AD: 'Active Directory' };
export const SERVICE_LABEL: Record<string, string> = { CONFIRMED: 'Comptes de service gérés', SUSPECTED: 'Comptes de service suspectés', NONE: 'Hors comptes de service' };
export const PAGE_SIZES = [25, 50, 100];
const MFA_VALUES = Object.keys(MFA_META) as MfaStatus[];
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

export type IdentityFilters = { search: string; source: string; connectionId: string; mfa: string; enabled: string; kind: string; serviceAccount: string; privileged: boolean; includeMissing: boolean; page: number; limit: number };
export type IdentityFilterKey = 'search' | 'source' | 'connectionId' | 'mfa' | 'enabled' | 'kind' | 'serviceAccount' | 'privileged' | 'includeMissing';
export const DEFAULT_IDENTITY_FILTERS: IdentityFilters = { search: '', source: '', connectionId: '', mfa: '', enabled: '', kind: '', serviceAccount: '', privileged: false, includeMissing: false, page: 1, limit: 25 };

/** The filters from the address (the overview links here with ?source=ENTRA&mfa=NOT_REGISTERED&enabled=true). Values the API would refuse are dropped. */
export function parseIdentityFilters(params: URLSearchParams): IdentityFilters {
  const get = (key: string) => params.get(key)?.trim() ?? '';
  const page = Number(get('page'));
  const limit = Number(get('limit'));
  return {
    search: get('search').slice(0, 120),
    source: get('source') in SOURCE_LABEL ? get('source') : '',
    connectionId: UUID.test(get('connectionId')) ? get('connectionId') : '',
    mfa: (MFA_VALUES as string[]).includes(get('mfa')) ? get('mfa') : '',
    enabled: get('enabled') === 'true' || get('enabled') === 'false' ? get('enabled') : '',
    kind: get('kind') in KIND_LABEL ? get('kind') : '',
    serviceAccount: get('serviceAccount') in SERVICE_LABEL ? get('serviceAccount') : '',
    privileged: get('privileged') === 'true',
    includeMissing: get('includeMissing') === 'true',
    page: Number.isInteger(page) && page >= 1 ? page : 1,
    limit: PAGE_SIZES.includes(limit) ? limit : 25,
  };
}

/** The address: only what differs from the default. */
export function identityFiltersQuery(f: IdentityFilters): string {
  const out = new URLSearchParams();
  for (const key of ['search', 'source', 'connectionId', 'mfa', 'enabled', 'kind', 'serviceAccount'] as const) if (f[key]) out.set(key, f[key]);
  if (f.privileged) out.set('privileged', 'true');
  if (f.includeMissing) out.set('includeMissing', 'true');
  if (f.page > 1) out.set('page', String(f.page));
  if (f.limit !== 25) out.set('limit', String(f.limit));
  const text = out.toString();
  return text ? `?${text}` : '';
}

/** The request: the API's own parameters (IdentityQuery). `privilegedOnly`: the privileged accounts page, where that filter is the page itself. */
export function identityListQuery(f: IdentityFilters, privilegedOnly = false): string {
  return new URLSearchParams({
    page: String(f.page), limit: String(f.limit),
    ...(f.privileged || privilegedOnly ? { privileged: 'true' } : {}),
    ...(f.source ? { source: f.source } : {}), ...(f.connectionId ? { connectionId: f.connectionId } : {}), ...(f.mfa ? { mfa: f.mfa } : {}),
    ...(f.enabled ? { enabled: f.enabled } : {}), ...(f.kind ? { kind: f.kind } : {}), ...(f.serviceAccount ? { serviceAccount: f.serviceAccount } : {}),
    ...(f.includeMissing ? { includeMissing: 'true' } : {}), ...(f.search ? { search: f.search } : {}),
  }).toString();
}

export const withIdentityFilter = (f: IdentityFilters, key: IdentityFilterKey, value: string | boolean): IdentityFilters => ({ ...f, [key]: value, page: 1 });
export const clearIdentityFilters = (f: IdentityFilters): IdentityFilters => ({ ...DEFAULT_IDENTITY_FILTERS, limit: f.limit });

/** Every filter in force, each with its own way out. On the privileged page, "privileged" is the page, not a filter. */
export function activeIdentityFilters(f: IdentityFilters, connectionLabel?: string | null, privilegedOnly = false): Array<{ key: IdentityFilterKey; label: string }> {
  const out: Array<{ key: IdentityFilterKey; label: string }> = [];
  if (f.search) out.push({ key: 'search', label: `Recherche : « ${f.search} »` });
  if (f.source) out.push({ key: 'source', label: `Source : ${SOURCE_LABEL[f.source]}` });
  if (f.connectionId) out.push({ key: 'connectionId', label: `Annuaire : ${connectionLabel ?? 'sélectionné'}` });
  if (f.mfa) out.push({ key: 'mfa', label: `MFA : ${MFA_META[f.mfa as MfaStatus].label}` });
  if (f.enabled) out.push({ key: 'enabled', label: f.enabled === 'true' ? 'Comptes actifs' : 'Comptes désactivés' });
  if (f.kind) out.push({ key: 'kind', label: `Type : ${KIND_LABEL[f.kind]}` });
  if (f.serviceAccount) out.push({ key: 'serviceAccount', label: SERVICE_LABEL[f.serviceAccount] });
  if (f.privileged && !privilegedOnly) out.push({ key: 'privileged', label: 'Privilégiés' });
  if (f.includeMissing) out.push({ key: 'includeMissing', label: 'Absents de la source inclus' });
  return out;
}

export const accountName = (row: Pick<IdentityRow, 'displayName' | 'accountName' | 'principalName'>) => row.displayName ?? row.accountName ?? row.principalName ?? 'Sans nom';

/** What identifies the account in its directory, as collected: the sign-in name, and for AD the sAMAccountName when it says something else. */
export function accountIdentifiers(row: Pick<IdentityRow, 'source' | 'principalName' | 'accountName'>): string[] {
  const out: string[] = [];
  if (row.principalName) out.push(row.principalName);
  if (row.accountName && row.accountName !== row.principalName && (row.source === 'AD' || !row.principalName)) out.push(row.accountName);
  return out;
}

/** The directory's own state of the account. "Actif" says it can sign in, not that it is used. */
export function accountState(row: Pick<IdentityRow, 'enabled' | 'missingSince'>): { label: string; tone: 'normal' | 'muted' | 'warning' } {
  if (row.missingSince) return { label: `Absent de la source depuis le ${shortDate(row.missingSince)}`, tone: 'warning' };
  if (row.enabled === null) return { label: 'État inconnu', tone: 'muted' };
  return row.enabled ? { label: 'Actif', tone: 'normal' } : { label: 'Désactivé', tone: 'muted' };
}

export type Activity = { text: string; title: string; known: boolean };
/**
 * The last activity as the source gives it. Three different things are never mixed: a date; a source that was read and recorded none
 * (no sign-in replicated in AD, none reported by Microsoft); and a source that never gave this information (unknown, not inactivity).
 */
export function activity(row: Pick<IdentityRow, 'source' | 'lastActivityAt' | 'lastActivitySource' | 'activityObservedAt'>): Activity {
  if (row.lastActivityAt) {
    if (row.lastActivitySource === 'AD_LAST_LOGON_TIMESTAMP') return { text: `≈ ${shortDate(row.lastActivityAt)}`, title: `lastLogonTimestamp : ${dateTime(row.lastActivityAt)}. Date approximative, répliquée jusqu’à 14 jours plus tard.`, known: true };
    return { text: shortDate(row.lastActivityAt), title: `Dernière connexion relevée par Microsoft : ${dateTime(row.lastActivityAt)}.`, known: true };
  }
  if (row.activityObservedAt) {
    return row.source === 'AD'
      ? { text: 'Aucune connexion relevée', title: `lastLogonTimestamp vide à la collecte du ${dateTime(row.activityObservedAt)} : aucune connexion répliquée pour ce compte.`, known: true }
      : { text: 'Aucune connexion relevée', title: `Microsoft ne signalait aucune connexion pour ce compte à la collecte du ${dateTime(row.activityObservedAt)}.`, known: true };
  }
  return { text: 'Non collectée', title: 'La source n’a jamais fourni l’activité de ce compte : elle est inconnue, ce qui ne veut pas dire inactif.', known: false };
}

/** Tracked privileges, the highest tier first (tier 0: control of the whole directory, as the API classifies roles and groups). */
export function privilegeSummary(row: Pick<IdentityRow, 'privileges'>) {
  const sorted = [...row.privileges].sort((a, b) => a.tier - b.tier || a.name.localeCompare(b.name, 'fr'));
  return { shown: sorted.slice(0, 2), more: Math.max(0, sorted.length - 2), tier0: sorted.filter((p) => p.tier === 0).length };
}

/** The open findings of this account in the findings list: the same count as the row (duplicates included, as the row counts them). */
export const findingsHref = (row: Pick<IdentityRow, 'id'>) => `/sentinel/findings?identityId=${row.id}`;

export type SourceState = { id: string; kind: 'ENTRA' | 'AD'; label: string; text: string; tone: 'normal' | 'warning' | 'muted' };
/** Where the inventory comes from and how fresh it is, per connected directory, from the overview's connections. */
export function sourceStates(connections: Overview['connections'] | undefined): SourceState[] {
  return (connections ?? []).map((c) => {
    if (c.syncStatus === 'RUNNING' || c.syncStatus === 'QUEUED') return { id: c.id, kind: c.kind, label: c.label, text: c.lastSuccessAt ? `collecte en cours · dernière réussie le ${dateTime(c.lastSuccessAt)}` : 'première collecte en cours', tone: 'muted' };
    if (!c.lastSuccessAt) return { id: c.id, kind: c.kind, label: c.label, text: 'jamais collecté', tone: 'warning' };
    if (c.stale) return { id: c.id, kind: c.kind, label: c.label, text: `données anciennes · dernière collecte réussie le ${dateTime(c.lastSuccessAt)}`, tone: 'warning' };
    return { id: c.id, kind: c.kind, label: c.label, text: `collecté le ${dateTime(c.lastSuccessAt)}`, tone: 'normal' };
  });
}

export type InventoryEmpty = { title: string; text: string; reset: boolean; connections: boolean };
/** Why the list is empty: filters, nothing connected, nothing collected yet, or truly nothing of this kind. */
export function inventoryEmpty(active: number, connections: Overview['connections'] | null | undefined, privilegedOnly: boolean): InventoryEmpty {
  if (active > 0) return { title: 'Aucun compte ne correspond à ces filtres', text: 'Retirez un filtre, ou cherchez par un autre nom ou identifiant.', reset: true, connections: false };
  if (connections && connections.length === 0) return { title: 'Aucun annuaire connecté', text: 'Les comptes apparaissent ici après la connexion et la première collecte de Microsoft 365 ou d’Active Directory.', reset: false, connections: true };
  if (connections && connections.every((c) => !c.lastSuccessAt)) return { title: 'Aucune collecte terminée pour l’instant', text: 'Les comptes apparaissent après la première collecte réussie d’un annuaire connecté.', reset: false, connections: true };
  if (privilegedOnly) return { title: 'Aucun compte privilégié observé', text: 'Cela ne prouve pas qu’il n’y en a pas : vérifiez que les rôles et groupes ont bien été collectés, dans la page Connexions.', reset: false, connections: true };
  return { title: 'Aucun compte collecté', text: 'Les annuaires connectés n’ont renvoyé aucun compte.', reset: false, connections: true };
}

export const plural = (n: number, one: string, many = `${one}s`) => `${n.toLocaleString('fr-FR')} ${n > 1 ? many : one}`;

/** The list a detail page goes back to, filters included. Only an inventory path of this app is ever followed. */
export const LIST_RETURN_KEY = 'sentinel.identities.return';
export function listReturn(stored: string | null | undefined): { href: string; label: string } {
  const match = stored ? /^\/sentinel\/(identities|privileged)(\?[^#]*)?$/.exec(stored) : null;
  if (!match) return { href: '/sentinel/identities', label: 'Comptes' };
  return { href: stored as string, label: match[1] === 'privileged' ? 'Comptes privilégiés' : 'Comptes' };
}
