// Model of the findings list: filters <-> address, what the list says when it is empty, and where a finding stands since the last analysis.
// Nothing here decides a state: states, trends and dates come from the API. This module only puts them into words, and says no more than they do.

import { DATASET_LABEL, dateTime, EVENT_LABEL, FINDING_STATE_META, SCOPE_LABEL, SEVERITIES, SEVERITY_META, type ControlStatus, type Finding, type FindingState, type Severity } from './sentinel';
import { LIMIT_META, limitReason } from './sentinel-overview';

export const STATES: FindingState[] = ['OPEN', 'NOT_VERIFIABLE', 'RESOLVED'];
/** What each state means, as the analysis applies it (api/src/sentinel/engine/lifecycle.ts). */
export const STATE_TAB: Record<FindingState, { label: string; help: string }> = {
  OPEN: { label: 'Ouverts', help: 'Présents dans la dernière collecte qui permettait de conclure. Une collecte en échec ou partielle les laisse ouverts : seule une collecte complète peut les résoudre.' },
  NOT_VERIFIABLE: { label: 'Non vérifiables', help: 'Observés auparavant, mais les données actuelles ne permettent plus de dire s’ils sont toujours présents (permission, licence, source manquante). Ni résolus ni confirmés.' },
  RESOLVED: { label: 'Résolus', help: 'Une analyse sur des données complètes et récentes ne les a plus observés. S’ils réapparaissent, ils sont rouverts avec leur historique.' },
};

export const CATEGORY_LABEL: Record<string, string> = { MFA: 'MFA', PRIVILEGE: 'Privilèges', HYGIENE: 'Hygiène', HYBRID: 'Hybride', COLLECTION: 'Collecte' };
const SCOPES = ['CLOUD', 'LOCAL', 'HYBRID'];
export const PAGE_SIZES = [25, 50, 100];
/** The export's own ceiling (api EXPORT_LIMIT). */
export const EXPORT_LIMIT = 20_000;

export type Filters = { state: FindingState; severity: string; category: string; scope: string; ruleId: string; identityId: string; search: string; page: number; limit: number };
export type FilterKey = 'severity' | 'category' | 'scope' | 'ruleId' | 'identityId' | 'search';
export const DEFAULT_FILTERS: Filters = { state: 'OPEN', severity: '', category: '', scope: '', ruleId: '', identityId: '', search: '', page: 1, limit: 25 };

const RULE_ID = /^[A-Z0-9_]{1,80}$/;
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

/** Reads the filters from the address. A value the API would refuse is not kept: the list shows what its controls say. */
export function parseFilters(params: URLSearchParams): Filters {
  const get = (key: string) => params.get(key)?.trim() ?? '';
  const state = get('state') as FindingState;
  const severity = get('severity');
  const page = Number(get('page'));
  const limit = Number(get('limit'));
  return {
    state: STATES.includes(state) ? state : 'OPEN',
    severity: (SEVERITIES as readonly string[]).includes(severity) ? severity : '',
    category: get('category') in CATEGORY_LABEL ? get('category') : '',
    scope: SCOPES.includes(get('scope')) ? get('scope') : '',
    ruleId: RULE_ID.test(get('ruleId')) ? get('ruleId') : '',
    identityId: UUID.test(get('identityId')) ? get('identityId') : '',
    search: get('search').slice(0, 120),
    page: Number.isInteger(page) && page >= 1 ? page : 1,
    limit: PAGE_SIZES.includes(limit) ? limit : 25,
  };
}

/** The address of a set of filters: only what differs from the default, so a plain link stays plain. */
export function filtersQuery(f: Filters, finding?: string | null): string {
  const out = new URLSearchParams();
  if (f.state !== 'OPEN') out.set('state', f.state);
  for (const key of ['severity', 'category', 'scope', 'ruleId', 'identityId', 'search'] as const) if (f[key]) out.set(key, f[key]);
  if (f.page > 1) out.set('page', String(f.page));
  if (f.limit !== 25) out.set('limit', String(f.limit));
  if (finding) out.set('finding', finding);
  const text = out.toString();
  return text ? `?${text}` : '';
}

/**
 * The filters as the API reads them, shared by the list and the export (same findingConditions server-side). One control opened from elsewhere lists its
 * findings in every directory, the same person seen twice included, so the list matches the count that led here. One account opened from the
 * inventory lists all its open findings the same way, as its row counts them.
 */
export function apiFilters(f: Filters): Record<string, string> {
  return {
    state: f.state,
    ...(f.ruleId ? { ruleId: f.ruleId } : {}),
    ...(f.identityId ? { identityId: f.identityId } : {}),
    ...(f.ruleId || f.identityId ? { includeDuplicates: 'true' } : {}),
    ...(f.severity ? { severity: f.severity } : {}),
    ...(f.category ? { category: f.category } : {}),
    ...(f.scope ? { scope: f.scope } : {}),
    ...(f.search ? { search: f.search } : {}),
  };
}

export const listQuery = (f: Filters) => new URLSearchParams({ page: String(f.page), limit: String(f.limit), ...apiFilters(f) }).toString();
export const exportQuery = (f: Filters) => new URLSearchParams(apiFilters(f)).toString();

/** Changing a filter goes back to the first page; the state and the page size are kept. */
export const withFilter = (f: Filters, key: FilterKey | 'state', value: string): Filters => ({ ...f, [key]: value, page: 1 });
export const clearFilters = (f: Filters): Filters => ({ ...DEFAULT_FILTERS, state: f.state, limit: f.limit });

/** The filters in force besides the state, each with its own way out. */
export function activeFilters(f: Filters, ruleName?: string | null, accountName?: string | null): Array<{ key: FilterKey; label: string }> {
  const out: Array<{ key: FilterKey; label: string }> = [];
  if (f.identityId) out.push({ key: 'identityId', label: `Compte : ${accountName ?? 'sélectionné'}` });
  if (f.ruleId) out.push({ key: 'ruleId', label: `Contrôle : ${ruleName ?? f.ruleId}` });
  if (f.severity) out.push({ key: 'severity', label: `Sévérité : ${SEVERITY_META[f.severity as Severity].label}` });
  if (f.category) out.push({ key: 'category', label: `Catégorie : ${CATEGORY_LABEL[f.category]}` });
  if (f.scope) out.push({ key: 'scope', label: `Périmètre : ${SCOPE_LABEL[f.scope]}` });
  if (f.search) out.push({ key: 'search', label: `Recherche : « ${f.search} »` });
  return out;
}

export const plural = (n: number, one: string, many = `${one}s`) => `${n.toLocaleString('fr-FR')} ${n > 1 ? many : one}`;

export type EmptyState = { title: string; text: string; reset: boolean; overview: boolean };
/**
 * Why the list is empty. `analysed` says whether any analysis exists (null: unknown). An empty list never says "no risk": with no analysis it says so,
 * and with filters it says the filters are the cause.
 */
export function emptyState(f: Filters, analysed: boolean | null): EmptyState {
  const where = STATE_TAB[f.state].label.toLowerCase();
  if (activeFilters(f).length > 0) {
    return { title: f.search && activeFilters(f).length === 1 ? `Aucun compte ni contrôle ne contient « ${f.search} »` : 'Aucun constat ne correspond à ces filtres', text: `La recherche porte sur les constats ${where}. Retirez un filtre ou regardez un autre état.`, reset: true, overview: false };
  }
  if (analysed === false) return { title: 'Aucune analyse pour l’instant', text: 'Les constats apparaissent après la première collecte d’un annuaire connecté.', reset: false, overview: true };
  if (f.state === 'OPEN') return { title: 'Aucun constat ouvert', text: 'Aucun contrôle n’observe de cas dans les dernières données qui permettaient de conclure. Ce n’est pas une preuve d’absence de risque : les contrôles qui n’ont pas pu conclure sont listés sur la vue d’ensemble.', reset: false, overview: true };
  if (f.state === 'NOT_VERIFIABLE') return { title: 'Aucun constat non vérifiable', text: 'Aucun constat n’a perdu les données qui permettaient de le vérifier.', reset: false, overview: false };
  return { title: 'Aucun constat résolu', text: 'Un constat n’est résolu que lorsqu’une analyse sur des données complètes ne l’observe plus.', reset: false, overview: false };
}

/** A control's result in the last analysis, as GET /sentinel/controls returns it. */
export type ControlResultRow = { ruleId: string; scopeKey: string; status: ControlStatus; detail: string | null; evaluatedAt: string };

/** The result of the control that produced this finding, for its own directory (or the hybrid scope). Null when the list could not be read. */
export function controlFor(finding: Pick<Finding, 'ruleId' | 'connectionId'>, controls: ControlResultRow[] | null | undefined): ControlResultRow | null | undefined {
  if (!controls) return null;
  return controls.find((c) => c.ruleId === finding.ruleId && c.scopeKey === (finding.connectionId ?? 'HYBRID'));
}

const CONCLUSIVE: ControlStatus[] = ['RISK', 'PASS'];
const withSeconds = (iso: string) => new Date(iso).toLocaleString('fr-FR', { dateStyle: 'short', timeStyle: 'medium' });
/** Two dates said together: to the second when they share a minute, so they never read as the same moment. */
function pair(a: string, b: string): [string, string] {
  const [x, y] = [dateTime(a), dateTime(b)];
  return x === y && new Date(a).getTime() !== new Date(b).getTime() ? [withSeconds(a), withSeconds(b)] : [x, y];
}

export type Standing = { tone: 'neutral' | 'warning' | 'success'; title: string; text: string };
/**
 * Where a finding stands since the last analysis, from its state, its dates and the last result of its control — never a new state. `control`: the
 * row found, `undefined` when the analysis has none for this scope, `null` when the results could not be read (then nothing is said about them).
 */
export function standing(f: Pick<Finding, 'state' | 'lastObservedAt' | 'resolvedAt' | 'connectionId'>, control: ControlResultRow | null | undefined, events: Array<{ event: string; at: string }> = []): Standing {
  const seen = dateTime(f.lastObservedAt);
  if (f.state === 'RESOLVED') {
    return { tone: 'success', title: `Résolu le ${dateTime(f.resolvedAt)}`, text: `Dernière observation le ${seen}. L’analyse suivante, sur des données complètes et récentes, ne l’a plus vu. S’il réapparaît, il sera rouvert avec son historique.` };
  }
  if (f.state === 'NOT_VERIFIABLE') {
    const since = events.find((e) => e.event === 'NOT_VERIFIABLE')?.at;
    const title = since ? `Non vérifiable depuis le ${dateTime(since)}` : 'Non vérifiable';
    const tail = `Dernière observation le ${seen}. Il n’est ni résolu ni confirmé.`;
    if (control === null) return { tone: 'neutral', title, text: `Les données actuelles ne permettent plus de dire s’il est toujours présent. ${tail}` };
    if (control === undefined) return { tone: 'neutral', title, text: `${f.connectionId === null ? 'Ce contrôle croise un annuaire local et Microsoft Entra ID : il ne s’exécute plus tant que les deux ne sont pas analysés.' : 'La dernière analyse ne contient aucun résultat de ce contrôle pour cet environnement.'} ${tail}` };
    if (CONCLUSIVE.includes(control.status)) return { tone: 'neutral', title, text: `La dernière analyse de ce contrôle (${dateTime(control.evaluatedAt)}) n’a pas pu se prononcer sur ce sujet. ${tail}` };
    const meta = LIMIT_META[limitReason(control.status, control.detail)];
    return { tone: 'neutral', title, text: `${meta.title}. ${meta.text} ${tail}` };
  }
  // OPEN
  if (control === null) return { tone: 'neutral', title: `Dernière observation le ${seen}`, text: 'Le résultat de la dernière analyse n’a pas pu être lu.' };
  if (control && new Date(control.evaluatedAt).getTime() === new Date(f.lastObservedAt).getTime()) {
    return { tone: 'neutral', title: `Observé par la dernière analyse, le ${seen}`, text: 'Le cas est présent dans les dernières données collectées.' };
  }
  if (control === undefined) {
    return { tone: 'warning', title: `Pas revérifié depuis le ${seen}`, text: 'La dernière analyse ne contient aucun résultat de ce contrôle pour cet environnement. Le constat reste ouvert tel qu’il a été observé : l’absence de résultat ne le résout pas.' };
  }
  // The control ran but did not see it again, and the finding is still open: by the lifecycle, the run could not conclude (an open finding is either
  // seen again, resolved by a conclusive run, or turned not verifiable). The control can still say RISK or PASS from the subjects it could read.
  const [observed, analysed] = pair(f.lastObservedAt, control.evaluatedAt);
  const tail = 'Le constat reste ouvert tel qu’il a été observé. Une collecte en échec ou partielle ne résout jamais un constat.';
  if (!CONCLUSIVE.includes(control.status)) {
    const meta = LIMIT_META[limitReason(control.status, control.detail)];
    return { tone: 'warning', title: `Pas revérifié depuis le ${observed}`, text: `La dernière analyse (${analysed}) n’a pas pu conclure : ${meta.title.charAt(0).toLowerCase()}${meta.title.slice(1)}. ${tail}` };
  }
  const partial = control.detail && DATASET_LABEL[control.detail] ? ` (lecture partielle : ${DATASET_LABEL[control.detail]})` : '';
  return { tone: 'warning', title: `Pas revérifié depuis le ${observed}`, text: `La dernière analyse (${analysed}) ne l’a pas revu, mais ses données ne permettaient pas de conclure à son absence${partial}. ${tail}` };
}

const EVENT_TONE: Record<string, string> = { DETECTED: 'bg-orange-500', REOPENED: 'bg-rose-500', RESOLVED: 'bg-emerald-500', NOT_VERIFIABLE: 'bg-slate-400', VERIFIABLE_AGAIN: 'bg-orange-500', SEVERITY_CHANGED: 'bg-violet-500' };
/** The lifecycle as recorded, newest first. An event this screen does not know is shown by its code, never dropped. */
export function timeline(events: Array<{ event: string; at: string }>) {
  return events.map((e) => ({ key: `${e.event}-${e.at}`, label: EVENT_LABEL[e.event] ?? e.event, at: dateTime(e.at), dot: EVENT_TONE[e.event] ?? 'bg-slate-300' }));
}

/** The date a row leads with: when it was last seen, or when it was resolved. */
export function rowDate(f: Pick<Finding, 'state' | 'lastObservedAt' | 'resolvedAt'>): { label: string; iso: string } {
  return f.state === 'RESOLVED' && f.resolvedAt ? { label: 'Résolu le', iso: f.resolvedAt } : { label: 'Vu le', iso: f.lastObservedAt };
}

export const stateLabel = (state: FindingState) => FINDING_STATE_META[state].label;
