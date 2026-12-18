import type { Recommendation, RecommendationStatus } from './sentinel';
import { plural } from './sentinel-findings';

/**
 * The recommendations page's pure model. The API gives each recommendation in its processing order (GET /sentinel/recommendations); nothing here
 * re-ranks, scores or invents: it groups by the declared status, filters, names the priority for what it is (the worst open finding's severity) and
 * says what the counts count (open findings, not accounts).
 */

export type View = 'TODO' | 'DECLARED_DONE' | 'RISK_ACCEPTED' | 'ALL';
export type RecFilters = { view: View; priority: string; source: string; search: string };
export type RecFilterKey = 'priority' | 'source' | 'search';
export const DEFAULT_REC_FILTERS: RecFilters = { view: 'TODO', priority: '', source: '', search: '' };

export const VIEWS: Array<{ value: View; label: string }> = [
  { value: 'TODO', label: 'À traiter' },
  { value: 'DECLARED_DONE', label: 'Déclarées traitées' },
  { value: 'RISK_ACCEPTED', label: 'Risque accepté' },
  { value: 'ALL', label: 'Toutes' },
];

/** priorityLabel() in api/src/sentinel/engine/recommendations.ts: the label follows the worst severity among the open findings, nothing else. */
export const PRIORITY_META: Record<string, { label: string; meaning: string }> = {
  P1: { label: 'P1', meaning: 'Au moins un constat ouvert de sévérité critique' },
  P2: { label: 'P2', meaning: 'Constat le plus grave : sévérité élevée' },
  P3: { label: 'P3', meaning: 'Constat le plus grave : sévérité moyenne' },
  P4: { label: 'P4', meaning: 'Constats de sévérité faible ou informatifs seulement' },
};
export const PRIORITIES = Object.keys(PRIORITY_META);

/** The catalogue's effort is a rough order of magnitude for a small organisation, never a duration. */
export const EFFORT_LABEL: Record<string, string> = { FAIBLE: 'Faible', MOYEN: 'Moyen', ÉLEVÉ: 'Élevé' };
export const EFFORT_HELP = 'Ordre de grandeur indicatif pour une petite organisation, pas un engagement ni une durée.';

export const SOURCE_NAME: Record<string, string> = { ENTRA: 'Microsoft 365', AD: 'Active Directory', HYBRID: 'Hybride' };

export const STATUS_HELP: Record<RecommendationStatus, string> = {
  OPEN: 'Aucune action déclarée pour l’instant.',
  IN_PROGRESS: 'Une action est engagée de votre côté.',
  DECLARED_DONE: 'Vous indiquez avoir appliqué les étapes. Les constats se fermeront quand une collecte ne verra plus le risque.',
  RISK_ACCEPTED: 'Vous choisissez de ne pas agir. Notez la raison : elle restera dans l’historique.',
};

export const ORDERING_TEXT = 'Ordre de traitement : sévérité du constat le plus grave, puis constats portant sur un compte privilégié, puis nombre de constats ouverts. C’est une règle de tri documentée, pas un score de risque validé.';

const VIEW_VALUES = new Set<View>(VIEWS.map((v) => v.value));
const SOURCE_VALUES = new Set(Object.keys(SOURCE_NAME));

export function parseRecFilters(params: URLSearchParams): RecFilters {
  const get = (key: string) => params.get(key)?.trim() ?? '';
  const view = get('view').toUpperCase() as View;
  const priority = get('priority').toUpperCase();
  const source = get('source').toUpperCase();
  return {
    view: VIEW_VALUES.has(view) ? view : 'TODO',
    priority: PRIORITIES.includes(priority) ? priority : '',
    source: SOURCE_VALUES.has(source) ? source : '',
    search: get('search').slice(0, 120),
  };
}

export function recFiltersQuery(f: RecFilters): string {
  const out = new URLSearchParams();
  if (f.view !== 'TODO') out.set('view', f.view);
  if (f.priority) out.set('priority', f.priority);
  if (f.source) out.set('source', f.source);
  if (f.search) out.set('search', f.search);
  const query = out.toString();
  return query ? `?${query}` : '';
}

export const inView = (status: RecommendationStatus, view: View) =>
  view === 'ALL' || (view === 'TODO' ? status === 'OPEN' || status === 'IN_PROGRESS' : status === view);

/** The tab a recommendation lives in, for a link that must show it whatever tab is open. */
export const viewOf = (status: RecommendationStatus): View => (status === 'OPEN' || status === 'IN_PROGRESS' ? 'TODO' : status);

export function viewCounts(items: Recommendation[]): Record<View, number> {
  const counts: Record<View, number> = { TODO: 0, DECLARED_DONE: 0, RISK_ACCEPTED: 0, ALL: items.length };
  for (const item of items) counts[viewOf(item.status)] += 1;
  return counts;
}

/**
 * The rank in the processing order, among the recommendations still to handle — the same numbering as the overview's list. A recommendation
 * declared handled or accepted has none: it is out of the queue, though its findings may still be open.
 */
export function ranks(items: Recommendation[]): Map<string, number> {
  const out = new Map<string, number>();
  for (const item of items) if (item.status === 'OPEN' || item.status === 'IN_PROGRESS') out.set(item.key, out.size + 1);
  return out;
}

/** The sources a recommendation's controls read, from the rule catalogue (GET /sentinel/rules). A control of every source ('ANY') matches every source filter. */
export function sourcesOf(item: Pick<Recommendation, 'controls'>, environments: Map<string, string> | null): string[] {
  if (!environments) return [];
  const out = new Set<string>();
  for (const control of item.controls) {
    const env = environments.get(control.id);
    if (env) out.add(env);
  }
  return [...out].sort((a, b) => Object.keys(SOURCE_NAME).indexOf(a) - Object.keys(SOURCE_NAME).indexOf(b));
}

const fold = (text: string) => text.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase();

export function matches(item: Recommendation, f: RecFilters, environments: Map<string, string> | null): boolean {
  if (!inView(item.status, f.view)) return false;
  if (f.priority && item.priority !== f.priority) return false;
  if (f.source && environments) {
    const sources = sourcesOf(item, environments);
    if (!sources.includes(f.source) && !sources.includes('ANY')) return false;
  }
  if (f.search) {
    const needle = fold(f.search);
    const hay = fold([item.title, item.risk, ...item.controls.map((c) => c.name)].join(' '));
    if (!hay.includes(needle)) return false;
  }
  return true;
}

/**
 * What the list shows. A recommendation whose status was just changed on this page stays in place (`pinned`) until the tab or a filter changes,
 * so it does not vanish under the cursor; it carries its new status.
 */
export function visible(items: Recommendation[], f: RecFilters, environments: Map<string, string> | null, pinned: ReadonlySet<string> = new Set()): Recommendation[] {
  return items.filter((item) => matches(item, f, environments) || (pinned.has(item.key) && matches(item, { ...f, view: 'ALL' }, environments)));
}

export function activeRecFilters(f: RecFilters): Array<{ key: RecFilterKey; label: string }> {
  const out: Array<{ key: RecFilterKey; label: string }> = [];
  if (f.priority) out.push({ key: 'priority', label: `Priorité ${f.priority}` });
  if (f.source) out.push({ key: 'source', label: `Source : ${SOURCE_NAME[f.source]}` });
  if (f.search) out.push({ key: 'search', label: `« ${f.search} »` });
  return out;
}

/** « 3 constats ouverts, dont 1 sur un compte privilégié »: the API counts findings (one per subject and control), which are not always accounts. */
export function findingsLine(item: Pick<Recommendation, 'affected' | 'privilegedAffected'>): string {
  const base = plural(item.affected, 'constat ouvert', 'constats ouverts');
  return item.privilegedAffected > 0 ? `${base}, dont ${item.privilegedAffected.toLocaleString('fr-FR')} sur un compte privilégié` : base;
}

export const findingsHref = (ruleId: string) => `/sentinel/findings?ruleId=${encodeURIComponent(ruleId)}`;

/** Whether the form holds something to save: another status, or the same status with another note. */
export function hasChange(item: Pick<Recommendation, 'status' | 'statusNote'>, status: RecommendationStatus, note: string): boolean {
  return status !== item.status || note.trim() !== (item.statusNote ?? '').trim();
}

export type EmptyState = { title: string; text: string; reset: boolean };

/** Why the list is empty, without ever implying that no recommendation means no risk. */
export function emptyState(f: RecFilters, counts: Record<View, number>): EmptyState {
  const filtered = Boolean(f.priority || f.source || f.search);
  if (filtered) return { title: 'Aucune recommandation ne correspond', text: 'Aucune recommandation de cet onglet ne répond à ces filtres.', reset: true };
  if (f.view === 'TODO') {
    const elsewhere = counts.DECLARED_DONE + counts.RISK_ACCEPTED;
    return {
      title: 'Rien à traiter dans cette liste',
      text: elsewhere > 0
        ? `${plural(elsewhere, 'recommandation est déclarée traitée ou en risque accepté', 'recommandations sont déclarées traitées ou en risque accepté')} : leurs constats restent ouverts tant qu’une collecte observe le risque.`
        : 'Aucune recommandation n’attend d’action.',
      reset: false,
    };
  }
  if (f.view === 'DECLARED_DONE') return { title: 'Aucune recommandation déclarée traitée', text: 'Une recommandation passe ici quand quelqu’un déclare avoir appliqué ses étapes, et en sort quand ses constats se ferment.', reset: false };
  if (f.view === 'RISK_ACCEPTED') return { title: 'Aucun risque accepté', text: 'Une recommandation passe ici quand quelqu’un choisit, en le notant, de ne pas agir.', reset: false };
  return { title: 'Aucune recommandation', text: '', reset: false };
}
