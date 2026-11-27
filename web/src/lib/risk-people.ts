// Display model of the « Accompagnement individuel » page — PURE (no React, no fetch), so every filter, sentence and grouping can be tested.
//
// Nothing here classifies a person, computes an index, a level, a need of support or a reliability: the server does, and this module only READS what it sends and
// decides how to say it. In particular it never invents an overall score, never turns a missing reading into a verdict, and never re-derives a threshold.

import { RISK_LEVELS, LEVEL_META, SUPPORT_META, SUPPORT_ORDER, BEHAVIOR_LABEL, type BehaviorKey, type EmployeeRow, type SupportNeed } from './risk';

export const SORTS = ['priority', 'score', 'name', 'lastAssessment'] as const;
export type PeopleSort = (typeof SORTS)[number];
export const SORT_LABEL: Record<PeopleSort, string> = { priority: 'Par besoin d’accompagnement', score: 'Par indice de risque', name: 'Par nom', lastAssessment: 'Par dernière évaluation' };

export const SORT_SHORT: Record<PeopleSort, string> = { priority: 'besoin', score: 'indice', name: 'nom', lastAssessment: 'dernière évaluation' };

export const TRENDS = ['IMPROVING', 'STABLE', 'DETERIORATING', 'INSUFFICIENT_DATA'] as const;
export const TREND_FILTER_LABEL: Record<(typeof TRENDS)[number], string> = { IMPROVING: 'En progression', STABLE: 'Stable', DETERIORATING: 'En recul', INSUFFICIENT_DATA: 'Pas encore comparable' };
export const BEHAVIOR_KEYS: BehaviorKey[] = ['recognize', 'credentials', 'report', 'learn'];
export const PAGE_SIZES = [25, 50, 100] as const;

export type PeopleQuery = {
  support: SupportNeed | '';
  level: string;
  trend: string;
  groupId: string;
  behavior: string;
  /** « LOW »: measured people whose reading is still fragile. */
  reliability: '' | 'LOW';
  /** An Action Center finding (server-side list of the people behind it). */
  rule: string;
  search: string;
  sort: PeopleSort;
  page: number;
  limit: number;
  /** The person whose sheet is open (a link can be shared, the back button closes it). */
  person: string;
};

export const DEFAULT_QUERY: PeopleQuery = { support: '', level: '', trend: '', groupId: '', behavior: '', reliability: '', rule: '', search: '', sort: 'priority', page: 1, limit: 25, person: '' };

type ParamReader = { get(name: string): string | null };
const ID = /^[0-9a-f-]{36}$/i;

/** Reads the address bar. Anything that is not a value the page knows is ignored: a hand-edited link can never reach the server as something else. */
export function parseQuery(params: ParamReader): PeopleQuery {
  const pick = <T extends string>(name: string, allowed: readonly T[]): T | '' => { const v = params.get(name); return v && (allowed as readonly string[]).includes(v) ? (v as T) : ''; };
  const sort = pick('sort', SORTS) || DEFAULT_QUERY.sort;
  const page = Number.parseInt(params.get('page') ?? '', 10);
  const limit = Number.parseInt(params.get('limit') ?? '', 10);
  const groupId = params.get('groupId') ?? '';
  const person = params.get('person') ?? '';
  const rule = params.get('rule') ?? '';
  return {
    support: pick('support', SUPPORT_ORDER),
    level: pick('level', [...RISK_LEVELS, 'UNMEASURED'] as const),
    trend: pick('trend', TRENDS),
    groupId: ID.test(groupId) ? groupId : '',
    behavior: pick('behavior', BEHAVIOR_KEYS),
    reliability: pick('reliability', ['LOW'] as const),
    rule: /^[A-Z_]{3,60}$/.test(rule) ? rule : '',
    search: (params.get('search') ?? '').trim().slice(0, 100),
    sort: sort as PeopleSort,
    page: Number.isFinite(page) && page > 1 ? page : 1,
    limit: (PAGE_SIZES as readonly number[]).includes(limit) ? limit : DEFAULT_QUERY.limit,
    person: ID.test(person) ? person : '',
  };
}

/** What goes into the address bar: only what differs from the defaults, so a clean page has a clean URL. */
export function toSearchParams(query: PeopleQuery): URLSearchParams {
  const out = new URLSearchParams();
  for (const key of ['support', 'level', 'trend', 'groupId', 'behavior', 'reliability', 'rule', 'search', 'person'] as const) if (query[key]) out.set(key, query[key]);
  if (query.sort !== DEFAULT_QUERY.sort) out.set('sort', query.sort);
  if (query.page > 1) out.set('page', String(query.page));
  if (query.limit !== DEFAULT_QUERY.limit) out.set('limit', String(query.limit));
  return out;
}

/** What goes to the API: the list criteria only. The open sheet is not a criterion (and each request for the list is recorded in the audit log). */
export function toApiParams(query: PeopleQuery): URLSearchParams {
  const out = toSearchParams({ ...query, person: '' });
  out.set('page', String(query.page));
  out.set('limit', String(query.limit));
  out.set('sort', query.sort);
  return out;
}

export type ActiveFilter = { key: keyof PeopleQuery; label: string };

export function activeFilters(query: PeopleQuery, groups: Array<{ groupId: string; name: string }>): ActiveFilter[] {
  const out: ActiveFilter[] = [];
  if (query.support) out.push({ key: 'support', label: `Accompagnement : ${SUPPORT_META[query.support].label.replace(/^Accompagnement /, '').toLowerCase()}` });
  if (query.level) out.push({ key: 'level', label: query.level === 'UNMEASURED' ? 'Non mesurés' : `Risque ${LEVEL_META[query.level as keyof typeof LEVEL_META]?.label.toLowerCase() ?? query.level}` });
  if (query.trend) out.push({ key: 'trend', label: `Évolution : ${TREND_FILTER_LABEL[query.trend as keyof typeof TREND_FILTER_LABEL]?.toLowerCase() ?? query.trend}` });
  if (query.groupId) out.push({ key: 'groupId', label: `Groupe : ${groups.find((g) => g.groupId === query.groupId)?.name ?? 'inconnu'}` });
  if (query.behavior) out.push({ key: 'behavior', label: `À renforcer : ${BEHAVIOR_LABEL[query.behavior as BehaviorKey] ?? query.behavior}` });
  if (query.reliability) out.push({ key: 'reliability', label: 'Évaluation à confirmer' });
  if (query.rule) out.push({ key: 'rule', label: 'Concernées par une action prioritaire' });
  if (query.search) out.push({ key: 'search', label: `Recherche : « ${query.search} »` });
  return out;
}

/** Removing one criterion (or all of them) always brings the list back to its first page. */
export function withoutFilter(query: PeopleQuery, key: keyof PeopleQuery | 'all'): PeopleQuery {
  if (key === 'all') return { ...DEFAULT_QUERY, sort: query.sort, limit: query.limit, person: query.person };
  return { ...query, [key]: DEFAULT_QUERY[key], page: 1 };
}

export const hasFilters = (query: PeopleQuery) => activeFilters(query, []).length > 0;

// ---------------------------------------------------------------------------------------------
// The overview
// ---------------------------------------------------------------------------------------------

export type PeopleSummary = Record<SupportNeed, number> & {
  total: number;
  evolution?: { IMPROVING: number; STEADY: number; DECLINING: number; INSUFFICIENT_DATA: number };
  fragile?: { total: number } & Record<Exclude<SupportNeed, 'NOT_MEASURED'>, number>;
};

export const MEASURED_NEEDS: Array<Exclude<SupportNeed, 'NOT_MEASURED'>> = ['PRIORITY', 'ADVISED', 'FOLLOW', 'ON_TRACK'];

export const measuredCount = (summary: Pick<PeopleSummary, 'total' | 'NOT_MEASURED'>) => summary.total - summary.NOT_MEASURED;

const plural = (n: number, one: string, many: string) => (n > 1 ? many : one);

/** The two sentences under the bar: who is evaluated and how they spread, and what the people without an evaluation are NOT (a safe group). */
export function overviewSentences(summary: PeopleSummary): { evaluated: string; waiting: string | null; fragile: string | null } {
  const measured = measuredCount(summary);
  const evaluated = measured === 0
    ? 'Personne n’est encore évalué : aucune simulation ni formation n’a produit de lecture.'
    : `${measured} ${plural(measured, 'personne évaluée', 'personnes évaluées')} sur ${summary.total} : ${summary.PRIORITY} ${plural(summary.PRIORITY, 'en accompagnement prioritaire', 'en accompagnement prioritaire')}, ${summary.ADVISED} ${plural(summary.ADVISED, 'en accompagnement conseillé', 'en accompagnement conseillé')}, ${summary.FOLLOW} à suivre, ${summary.ON_TRACK} sur la bonne voie.`;
  const waiting = summary.NOT_MEASURED > 0
    ? `${summary.NOT_MEASURED} ${plural(summary.NOT_MEASURED, 'personne attend', 'personnes attendent')} une première évaluation. L’absence de données n’est pas une preuve de sécurité : ${plural(summary.NOT_MEASURED, 'elle n’est', 'elles ne sont')} ni à risque ni hors de risque, simplement pas encore ${plural(summary.NOT_MEASURED, 'mesurée', 'mesurées')}.`
    : null;
  const fragile = summary.fragile && summary.fragile.total > 0
    ? `${summary.fragile.total} ${plural(summary.fragile.total, 'évaluation reste fragile', 'évaluations restent fragiles')} (peu de simulations) : à interpréter avec prudence, quel que soit le niveau affiché.`
    : null;
  return { evaluated, waiting, fragile };
}

// ---------------------------------------------------------------------------------------------
// One person
// ---------------------------------------------------------------------------------------------

export const initialsOf = (name: string): string => {
  const parts = name.trim().split(/\s+/).filter(Boolean);
  if (parts.length === 0) return '?';
  return ((parts[0][0] ?? '') + (parts.length > 1 ? parts[parts.length - 1][0] ?? '' : '')).toUpperCase();
};

export const isMeasured = (person: Pick<EmployeeRow, 'score'>) => person.score !== null;
export const isFragile = (person: Pick<EmployeeRow, 'reliability' | 'score'>) => person.score !== null && person.reliability === 'LOW';

const MINUS = '−';
const signed = (n: number) => (n > 0 ? `+${n}` : n < 0 ? `${MINUS}${Math.abs(n)}` : '0');

export type EvolutionReading = { label: string; detail: string | null; tone: 'good' | 'bad' | 'neutral'; comparable: boolean; symbol: string };

/** The index falls when things improve (lower is better): the sentence says « indice −8 » next to « En progression » so the sign never has to be guessed. */
export function evolutionReading(person: Pick<EmployeeRow, 'score' | 'evolution' | 'trendChange' | 'trendWindowDays'>): EvolutionReading {
  if (person.score === null) return { label: 'Pas encore évalué', detail: null, tone: 'neutral', comparable: false, symbol: '' };
  const detail = person.trendChange !== null && person.trendWindowDays !== null ? `Indice ${signed(person.trendChange)} en ${person.trendWindowDays} jours` : null;
  switch (person.evolution) {
    case 'IMPROVING': return { label: 'En progression', detail, tone: 'good', comparable: true, symbol: '↗' };
    case 'DECLINING': return { label: 'En recul', detail, tone: 'bad', comparable: true, symbol: '↘' };
    case 'STEADY': return { label: 'Stable', detail, tone: 'neutral', comparable: true, symbol: '→' };
    default: return { label: 'Pas encore comparable', detail: 'Il faut deux évaluations fiables', tone: 'neutral', comparable: false, symbol: '' };
  }
}

export const assessedText = (iso: string | null | undefined, now: number = Date.now()): string => {
  if (!iso) return 'Pas encore évaluée';
  const days = Math.floor((now - new Date(iso).getTime()) / 86_400_000);
  if (days <= 0) return 'Évaluée aujourd’hui';
  if (days === 1) return 'Évaluée hier';
  if (days < 30) return `Évaluée il y a ${days} jours`;
  const months = Math.floor(days / 30);
  return `Évaluée il y a ${months} mois`;
};

/** What the reliability means for the READER, in a few words — the number alone is not enough to know whether to lean on a figure. */
export function reliabilityWords(person: Pick<EmployeeRow, 'reliability' | 'confidence' | 'score'>): string {
  if (person.score === null) return 'Aucune mesure';
  if (person.reliability === 'LOW') return `Fiabilité ${person.confidence} % : à confirmer`;
  if (person.reliability === 'HIGH') return `Fiabilité ${person.confidence} % : solide`;
  return `Fiabilité ${person.confidence} %`;
}

export type NeedMeaning = { headline: string; detail: string };

/** One calm sentence per need of support: what it asks of the manager, never what it says about the person. A fragile reading is said so, whatever the need. */
export function needMeaning(need: SupportNeed, fragile: boolean): NeedMeaning {
  const base: Record<SupportNeed, NeedMeaning> = {
    PRIORITY: { headline: 'Un accompagnement rapide est recommandé', detail: 'Les comportements observés en simulation justifient d’agir en premier.' },
    ADVISED: { headline: 'Un accompagnement est conseillé', detail: 'Quelques comportements observés méritent d’être travaillés, sans urgence particulière.' },
    FOLLOW: { headline: 'À suivre', detail: 'Rien d’urgent : à garder à l’œil lors des prochaines simulations.' },
    ON_TRACK: { headline: 'Sur la bonne voie', detail: 'Les comportements observés vont dans le bon sens.' },
    NOT_MEASURED: { headline: 'Pas encore évalué', detail: 'Aucune simulation reçue sur la période : aucune conclusion n’est possible, ni dans un sens ni dans l’autre.' },
  };
  const meaning = base[need];
  return fragile && need !== 'NOT_MEASURED' ? { headline: meaning.headline, detail: `${meaning.detail} L’évaluation repose sur peu de simulations : à confirmer avec les prochaines.` } : meaning;
}

// ---------------------------------------------------------------------------------------------
// The list, with its sections
// ---------------------------------------------------------------------------------------------

export type ListEntry = { kind: 'header'; need: SupportNeed } | { kind: 'person'; person: EmployeeRow };

/**
 * When the list is ordered by need of support (the default), a header opens each group — and the people WITHOUT an evaluation form their own, last group, never
 * mixed in with the ones whose data already shows a need. Any other order is a plain list: a header would lie about it.
 */
export function listEntries(items: EmployeeRow[], sort: PeopleSort): ListEntry[] {
  if (sort !== 'priority') return items.map((person) => ({ kind: 'person' as const, person }));
  const out: ListEntry[] = [];
  let current: SupportNeed | null = null;
  for (const person of items) {
    if (person.support.need !== current) { current = person.support.need; out.push({ kind: 'header', need: current }); }
    out.push({ kind: 'person', person });
  }
  return out;
}

export const NEED_CAPTION: Record<SupportNeed, string> = {
  PRIORITY: 'À accompagner en premier',
  ADVISED: 'Un accompagnement est conseillé',
  FOLLOW: 'À garder à l’œil, sans urgence',
  ON_TRACK: 'Les comportements vont dans le bon sens',
  NOT_MEASURED: 'En attente d’une première évaluation : pas de données, donc aucune conclusion',
};

// ---------------------------------------------------------------------------------------------
// Pedagogy
// ---------------------------------------------------------------------------------------------

/**
 * General reading material about each behaviour — NOT an observation about the person (those come from the evaluation) and never a claim about intent or
 * ability. The reflex to strengthen is the behaviour's own definition, sent by the server with each evaluation.
 */
export const BEHAVIOR_TEACHING: Record<BehaviorKey, { why: string; ideas: string[] }> = {
  recognize: {
    why: 'Un lien ou une pièce jointe ouverts par réflexe sont la porte d’entrée de la plupart des attaques par e-mail.',
    ideas: ['Proposer une formation sur l’identification des e-mails frauduleux.', 'Revoir ensemble les signes d’un message suspect (adresse réelle de l’expéditeur, lien, urgence).', 'Organiser une nouvelle simulation pédagogique.'],
  },
  credentials: {
    why: 'Des identifiants saisis sur une fausse page donnent un accès direct aux comptes de l’organisation.',
    ideas: ['Rappeler qu’un lien reçu par e-mail ne doit pas être considéré comme fiable.', 'Expliquer comment accéder à un service par un canal officiel (favori, adresse connue).', 'Renforcer les bons réflexes avant toute saisie d’identifiants.'],
  },
  report: {
    why: 'Un message suspect signalé permet d’alerter les collègues avant qu’une attaque réelle n’aboutisse.',
    ideas: ['Rappeler la procédure interne de signalement.', 'Montrer concrètement comment signaler un e-mail suspect.', 'Encourager le signalement dès qu’un doute apparaît.'],
  },
  learn: {
    why: 'Terminer une formation après une interaction est ce qui transforme un exercice en progrès.',
    ideas: ['Rappeler les formations en attente et leur durée.', 'Proposer un créneau court pour terminer une formation.', 'Revoir ensemble ce qui a été retenu.'],
  },
};
