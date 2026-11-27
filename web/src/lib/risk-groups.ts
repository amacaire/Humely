// Display model of the « Groupes » page — PURE (no React, no fetch), so every sentence, sort and grouping can be tested.
//
// Nothing here computes a maturity, a band, an evolution, a coverage or a confidentiality verdict: the server does, and this module only READS the rows it sends and
// decides how to say them. A hidden group (too few measured people, or deducible by difference) arrives WITHOUT any figure and is never given one here: this module
// does not even look at its size.

import { BAND_META, MATURITY_THRESHOLDS, type BehaviorCard, type BehaviorKey, type Evolution, type GroupRow, type MasteryBand } from './risk';

export type GroupSortKey = 'maturity' | 'coverage' | 'reporting' | 'name';

export const GROUP_SORTS: Array<{ key: GroupSortKey; label: string }> = [
  { key: 'maturity', label: 'Maturité (la plus basse d’abord)' },
  { key: 'coverage', label: 'Couverture (la plus faible d’abord)' },
  { key: 'reporting', label: 'Signalements (le plus bas d’abord)' },
  { key: 'name', label: 'Nom (A → Z)' },
];

/** A group the page can compare: the server sent a maturity for it. */
export type ComparableGroup = GroupRow & { maturity: number; band: MasteryBand };

export const isComparable = (g: GroupRow): g is ComparableGroup => !g.suppressed && g.maturity !== null && g.band !== null;

/** Comparable groups on one side, withheld ones on the other. A visible group without a maturity (should not happen) is withheld rather than shown empty. */
export function splitGroups(groups: GroupRow[]): { comparable: ComparableGroup[]; withheld: GroupRow[] } {
  return { comparable: groups.filter(isComparable), withheld: groups.filter((g) => !isComparable(g)) };
}

const byName = (a: GroupRow, b: GroupRow) => a.name.localeCompare(b.name, 'fr');

/** A missing figure always sorts last, whatever the key: « no data » is never the lowest value. */
export function sortComparable(groups: ComparableGroup[], key: GroupSortKey): ComparableGroup[] {
  const value = (g: ComparableGroup): number | null => (key === 'maturity' ? g.maturity : key === 'coverage' ? g.coverage : key === 'reporting' ? g.reportingRate : null);
  return [...groups].sort((a, b) => {
    if (key === 'name') return byName(a, b);
    const x = value(a);
    const y = value(b);
    if (x === null && y === null) return byName(a, b);
    if (x === null) return 1;
    if (y === null) return -1;
    return x - y || a.maturity - b.maturity || byName(a, b);
  });
}

// ---- Many groups: search, filters, pages --------------------------------------------------------------------------------------------------------------------

/** From this many comparable groups the page offers to search and filter; below, a filter would only hide half a screen. */
export const FILTER_MIN_GROUPS = 9;
/** Rows shown at first, and added by each « Afficher plus ». */
export const PAGE_SIZE = 10;

export type GroupBand = Exclude<MasteryBand, 'NOT_MEASURED'>;
export type GroupsQuery = { q: string; band: GroupBand | ''; evolution: Evolution | ''; behavior: BehaviorKey | ''; sort: GroupSortKey };
export const DEFAULT_GROUPS_QUERY: GroupsQuery = { q: '', band: '', evolution: '', behavior: '', sort: 'maturity' };

const BANDS: readonly GroupBand[] = ['REINFORCE', 'PRACTICE', 'SOLID'];
const EVOLUTIONS: readonly Evolution[] = ['IMPROVING', 'STEADY', 'DECLINING', 'INSUFFICIENT_DATA'];
const BEHAVIOR_KEYS_LIST: readonly BehaviorKey[] = ['recognize', 'credentials', 'report', 'learn'];

/** Reads the address bar. Whatever is not a value the page knows is ignored: a hand-edited link can only ever show the page's own views. */
export function parseGroupsQuery(params: { get(name: string): string | null }): GroupsQuery {
  const pick = <T extends string>(name: string, allowed: readonly T[]): T | '' => { const v = params.get(name); return v && (allowed as readonly string[]).includes(v) ? (v as T) : ''; };
  const sort = pick('tri', GROUP_SORTS.map((s) => s.key));
  return { q: (params.get('q') ?? '').trim().slice(0, 80), band: pick('niveau', BANDS), evolution: pick('evolution', EVOLUTIONS), behavior: pick('comportement', BEHAVIOR_KEYS_LIST), sort: sort || DEFAULT_GROUPS_QUERY.sort };
}

/** The address for a view: only what differs from the default, so the plain page keeps its plain address. */
export function groupsQueryToSearch(query: GroupsQuery): string {
  const params = new URLSearchParams();
  if (query.q) params.set('q', query.q);
  if (query.band) params.set('niveau', query.band);
  if (query.evolution) params.set('evolution', query.evolution);
  if (query.behavior) params.set('comportement', query.behavior);
  if (query.sort !== DEFAULT_GROUPS_QUERY.sort) params.set('tri', query.sort);
  return params.toString();
}

export const hasActiveFilters = (query: GroupsQuery) => Boolean(query.q || query.band || query.evolution || query.behavior);

const fold = (text: string) => text.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase();

export function filterGroups(groups: ComparableGroup[], query: GroupsQuery): ComparableGroup[] {
  const needle = fold(query.q);
  return groups.filter((g) => (!needle || fold(g.name).includes(needle)) && (!query.band || g.band === query.band) && (!query.evolution || g.evolution === query.evolution) && (!query.behavior || (g.workOn?.key === query.behavior && g.workOn.band !== 'SOLID')));
}

/** The choices a filter really has: only the values that exist among the groups, so no option leads to an empty list. */
export function filterChoices(groups: ComparableGroup[]): { bands: GroupBand[]; evolutions: Evolution[]; behaviors: Array<{ key: BehaviorKey; label: string }> } {
  const behaviors = new Map<BehaviorKey, string>();
  for (const g of groups) if (g.workOn && g.workOn.band !== 'SOLID') behaviors.set(g.workOn.key, g.workOn.label);
  return {
    bands: BANDS.filter((b) => groups.some((g) => g.band === b)),
    evolutions: EVOLUTIONS.filter((e) => groups.some((g) => g.evolution === e)),
    behaviors: [...behaviors].map(([key, label]) => ({ key, label })).sort((a, b) => a.label.localeCompare(b.label, 'fr')),
  };
}

/** How many rows to show first. Hiding two rows behind a button would only cost a click: a list a little over a page is shown whole. */
export const initialRows = (total: number) => (total <= PAGE_SIZE + 2 ? total : PAGE_SIZE);
export const moreRows = (shown: number, total: number) => Math.min(total, shown + PAGE_SIZE);

// ---- The overview ---------------------------------------------------------------------------------------------------------------------------------------

export type Extreme = { names: string[]; value: number; band: MasteryBand };

export type GroupsSummary = {
  comparable: number;
  withheld: number;
  /** Only when at least two groups are compared AND they do not all sit on the same figure: otherwise there is no « lowest » nor « highest ». */
  lowest: Extreme | null;
  highest: Extreme | null;
  /** Points between the lowest and the highest comparable group (null with fewer than two groups). */
  spread: number | null;
  bands: Record<Exclude<MasteryBand, 'NOT_MEASURED'>, number>;
  evolution: Record<Evolution, number>;
};

const extremeOf = (groups: ComparableGroup[], value: number): Extreme => {
  const same = groups.filter((g) => g.maturity === value);
  return { names: same.map((g) => g.name).sort((a, b) => a.localeCompare(b, 'fr')), value, band: same[0].band };
};

export function summarize(groups: GroupRow[]): GroupsSummary {
  const { comparable, withheld } = splitGroups(groups);
  const evolution: Record<Evolution, number> = { IMPROVING: 0, STEADY: 0, DECLINING: 0, INSUFFICIENT_DATA: 0 };
  const bands = { SOLID: 0, PRACTICE: 0, REINFORCE: 0 };
  for (const g of comparable) {
    evolution[g.evolution] += 1;
    if (g.band !== 'NOT_MEASURED') bands[g.band] += 1;
  }
  const values = comparable.map((g) => g.maturity);
  const min = values.length ? Math.min(...values) : null;
  const max = values.length ? Math.max(...values) : null;
  const ranked = comparable.length >= 2 && min !== null && max !== null && min !== max;
  return {
    comparable: comparable.length,
    withheld: withheld.length,
    lowest: ranked ? extremeOf(comparable, min as number) : null,
    highest: ranked ? extremeOf(comparable, max as number) : null,
    spread: comparable.length >= 2 && min !== null && max !== null ? max - min : null,
    bands,
    evolution,
  };
}

export const namesText = (names: string[]) => (names.length <= 1 ? (names[0] ?? '') : names.length === 2 ? `${names[0]} et ${names[1]}` : `${names.slice(0, -1).join(', ')} et ${names[names.length - 1]}`);

const BAND_PLURAL: Record<Exclude<MasteryBand, 'NOT_MEASURED'>, { one: string; many: string }> = {
  REINFORCE: { one: 'à renforcer', many: 'à renforcer' },
  PRACTICE: { one: 'à pratiquer', many: 'à pratiquer' },
  SOLID: { one: 'solide', many: 'solides' },
};

/** The one sentence a manager reads first. Facts only — what is compared, how the levels spread, how far apart the extremes are. */
export function headline(summary: GroupsSummary): string {
  const n = summary.comparable;
  if (n === 0) return 'Aucun groupe n’a encore assez de personnes mesurées pour être comparé.';
  if (n === 1) return 'Un seul groupe peut être comparé pour l’instant.';
  const present = (['REINFORCE', 'PRACTICE', 'SOLID'] as const).filter((b) => summary.bands[b] > 0);
  const levels = present.length === 1
    ? `Les ${n} groupes comparés sont tous ${BAND_PLURAL[present[0]].many}`
    : `Parmi les ${n} groupes comparés, ${present.map((b) => `${summary.bands[b]} ${summary.bands[b] > 1 ? BAND_PLURAL[b].many : BAND_PLURAL[b].one}`).join(', ')}`;
  const spread = summary.spread === null ? '' : summary.spread === 0 ? ' ; ils ont exactement la même maturité' : ` ; ${summary.spread} point${summary.spread > 1 ? 's' : ''} séparent le plus bas du plus haut`;
  return `${levels}${spread}.`;
}

/** « 2 en progression, 2 stables, 1 en recul » — only the evolutions that exist, the plural agreed. */
export function evolutionSentence(summary: Pick<GroupsSummary, 'evolution'>): string {
  const e = summary.evolution;
  const parts: Array<[number, string, string]> = [[e.IMPROVING, 'en progression', 'en progression'], [e.STEADY, 'stable', 'stables'], [e.DECLINING, 'en recul', 'en recul'], [e.INSUFFICIENT_DATA, 'pas encore comparable', 'pas encore comparables']];
  return parts.filter(([n]) => n > 0).map(([n, one, many]) => `${n} ${n > 1 ? many : one}`).join(', ');
}

// ---- One group ------------------------------------------------------------------------------------------------------------------------------------------

/** What a group has to work on. The server gives the WEAKEST measured behaviour, which can still be a solid one: then there is nothing to reinforce. */
export type GroupFocus = { kind: 'reinforce' | 'practice' | 'solid' | 'none'; label: string | null; key: BehaviorKey | null };

export function focusOf(g: GroupRow): GroupFocus {
  if (!g.workOn) return { kind: 'none', label: null, key: null };
  const kind = g.workOn.band === 'SOLID' ? 'solid' : g.workOn.band === 'PRACTICE' ? 'practice' : 'reinforce';
  return { kind, label: g.workOn.label, key: g.workOn.key };
}

export type ReportingReading = { kind: 'none' | 'zero' | 'value'; text: string; caption: string };

/** 0 % is a finding (nobody reported); a missing figure is not 0 % (no simulation received), and says so. */
export function reportingReading(rate: number | null): ReportingReading {
  if (rate === null) return { kind: 'none', text: '—', caption: 'Aucune simulation reçue' };
  if (rate === 0) return { kind: 'zero', text: '0 %', caption: 'Aucune signalée' };
  return { kind: 'value', text: `${rate} %`, caption: 'des simulations reçues' };
}

export function coverageReading(g: Pick<GroupRow, 'coverage' | 'measured' | 'users'>): { percent: number | null; text: string; caption: string } {
  const measured = g.measured;
  const caption = measured === null ? 'Non communiqué' : `${measured} sur ${g.users} mesuré${measured > 1 ? 's' : ''}`;
  return { percent: g.coverage, text: g.coverage === null ? '—' : `${g.coverage} %`, caption };
}

export function evolutionLabel(e: Evolution): string {
  return e === 'IMPROVING' ? 'En progression' : e === 'DECLINING' ? 'En recul' : e === 'STEADY' ? 'Stable' : 'Pas encore comparable';
}

/** Lowest / highest of the comparison, only when the page can rank (see `summarize`). Used for the small caption under a group name. */
export function extremeOfGroup(g: ComparableGroup, summary: GroupsSummary): 'lowest' | 'highest' | null {
  if (summary.lowest && g.maturity === summary.lowest.value) return 'lowest';
  if (summary.highest && g.maturity === summary.highest.value) return 'highest';
  return null;
}

/** Position of a value on the 0–100 maturity scale, as a percentage. */
export const scalePercent = (value: number) => Math.min(100, Math.max(0, value));

export const SCALE_TICKS = [MATURITY_THRESHOLDS.practice, MATURITY_THRESHOLDS.solid] as const;

export const gaugeLabel = (g: Pick<GroupRow, 'name' | 'maturity' | 'band'>, organization: number | null) =>
  g.maturity === null || !g.band ? `${g.name} : maturité non affichée` : `${g.name} : maturité ${g.maturity} sur 100, niveau ${BAND_META[g.band].label}${organization !== null ? ` ; organisation : ${organization}` : ''}`;

// ---- The behaviours to reinforce ------------------------------------------------------------------------------------------------------------------------

export type BehaviorFocusEntry = {
  key: BehaviorKey;
  label: string;
  groups: string[];
  /** The ids of those groups, in the same order — for the action that targets them. */
  groupIds: string[];
  /** Comparable groups for which the page could name a behaviour — the denominator of « 4 groupes sur 5 ». */
  outOf: number;
  /** The organisation-wide card of the same behaviour, when the server sent it (definition, mastery, finding, action). */
  card: BehaviorCard | null;
};

/** Groups gathered by the behaviour they have to work on, the most shared first. A group whose weakest behaviour is solid is left out: nothing to reinforce there. */
export function behaviorFocus(groups: ComparableGroup[], behaviors: BehaviorCard[] | null | undefined): BehaviorFocusEntry[] {
  const relevant = groups.filter((g) => g.workOn && g.workOn.band !== 'SOLID');
  const entries = new Map<BehaviorKey, BehaviorFocusEntry>();
  for (const g of relevant) {
    const key = g.workOn!.key;
    const entry = entries.get(key) ?? { key, label: g.workOn!.label, groups: [], groupIds: [], outOf: groups.length, card: behaviors?.find((b) => b.key === key) ?? null };
    entry.groups.push(g.name);
    entry.groupIds.push(g.groupId);
    entries.set(key, entry);
  }
  return [...entries.values()]
    .map((e) => {
      const order = e.groups.map((name, i) => ({ name, id: e.groupIds[i] })).sort((a, b) => a.name.localeCompare(b.name, 'fr'));
      return { ...e, groups: order.map((o) => o.name), groupIds: order.map((o) => o.id) };
    })
    .sort((a, b) => b.groups.length - a.groups.length || a.label.localeCompare(b.label, 'fr'));
}

/** More than this many groups in one link is a link nobody can read: past it, the action stays general and the person chooses the audience. */
export const MAX_ACTION_GROUPS = 50;

/**
 * The action of a behaviour, aimed at the groups that have it to work on. Only a link that creates a programme from a preset understands `group=` (it opens the
 * dialog with those groups as the audience, still to be reviewed and saved); any other link is left exactly as the server gave it — never a filter that does nothing.
 */
export function scopedAction(action: { label: string; href: string }, groupIds: string[]): { label: string; href: string; scoped: boolean } {
  const creates = action.href.startsWith('/programs?create=1') && action.href.includes('preset=');
  if (!creates || groupIds.length === 0 || groupIds.length > MAX_ACTION_GROUPS) return { ...action, scoped: false };
  const href = `${action.href}${groupIds.map((id) => `&group=${encodeURIComponent(id)}`).join('')}`;
  const target = groupIds.length === 1 ? 'ce groupe' : `ces ${groupIds.length} groupes`;
  return { label: `${action.label} pour ${target}`, href, scoped: true };
}

export function sharedText(entry: BehaviorFocusEntry): string {
  const n = entry.groups.length;
  if (n === entry.outOf) return entry.outOf === 1 ? 'Le groupe comparé' : `Les ${n} groupes comparés`;
  return `${n} groupe${n > 1 ? 's' : ''} sur ${entry.outOf}`;
}

// ---- Withheld groups ------------------------------------------------------------------------------------------------------------------------------------

/** Why a group has no figure. No size, no count, no hint about who is in it: the reason is all a reader gets. */
export function withheldReason(g: Pick<GroupRow, 'suppressedReason'>, minGroupSize: number): string {
  return g.suppressedReason === 'COMPLEMENT'
    ? 'Non affiché : avec les autres chiffres visibles, ses résultats permettraient de retrouver ceux d’un petit nombre de personnes.'
    : `Au moins ${minGroupSize} personnes mesurées sont nécessaires pour afficher une analyse.`;
}

// ---- Words ----------------------------------------------------------------------------------------------------------------------------------------------

export const GLOSSARY = {
  maturity: { term: 'Maturité cyber humaine', text: `Mesure la maîtrise des comportements attendus en cybersécurité, de 0 à 100. Plus le score est élevé, meilleure est la maturité. Solide dès ${MATURITY_THRESHOLDS.solid}, À pratiquer dès ${MATURITY_THRESHOLDS.practice}, À renforcer en dessous.` },
  evolution: { term: 'Évolution', text: 'Compare les mesures disponibles dans le temps. Elle n’est affichée que lorsque les données permettent une comparaison pertinente : « Pas encore comparable » ne veut pas dire « Stable ».' },
  focus: { term: 'À travailler', text: 'Le comportement le moins maîtrisé du groupe, parmi ceux qui ont été mesurés. C’est une piste pour organiser la sensibilisation, pas un jugement sur les personnes.' },
  reporting: { term: 'Signalements', text: 'Part des simulations reçues qui ont été signalées, sur 90 jours. 0 % signifie qu’aucune n’a été signalée ; un tiret signifie qu’aucune simulation n’a été reçue : ce n’est pas 0 %.' },
  coverage: { term: 'Couverture', text: 'Part des membres du groupe pour lesquels on dispose de données suffisantes pour être pris en compte dans la mesure. Plus elle est élevée, plus le résultat représente tout le groupe.' },
  measured: { term: 'Personnes mesurées', text: 'Les membres du groupe pour lesquels un résultat a pu être établi à partir de leurs simulations et formations. Les autres font partie du groupe mais ne comptent pas encore dans le score.' },
} as const;
export type GlossaryKey = keyof typeof GLOSSARY;
