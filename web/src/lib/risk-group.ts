// Display model of the « Maturité du groupe » page — PURE (no React, no fetch), so every sentence and every split can be tested.
// Nothing here calculates a score, a threshold or a privacy rule: the server decides what a group may show, this only says it.

import { BAND_META, type BehaviorCard, type BehaviorKey, type MaturityBlock, type Overview, type Recommendation } from './risk';
import { scopedAction } from './risk-groups';
import { formatDay } from './risk-dashboard';

/** MEASURED = a figure is shown. HIDDEN = measured, but on too few people to show it. UNMEASURED = nobody is measured on it yet. Never the same thing, never a zero. */
export type BehaviorState = 'MEASURED' | 'HIDDEN' | 'UNMEASURED';

export const behaviorState = (behavior: BehaviorCard): BehaviorState => (behavior.coverage.belowThreshold ? 'HIDDEN' : behavior.mastery === null ? 'UNMEASURED' : 'MEASURED');

export type BehaviorSplit = {
  /** In the model's own order (never sorted by score): a reading grid. */
  measured: BehaviorCard[];
  hidden: BehaviorCard[];
  unmeasured: BehaviorCard[];
  /** The least mastered of the measured behaviours — only when it is not solid (nothing to reinforce otherwise). */
  priority: BehaviorCard | null;
  /** The most mastered one, only when there are at least two measured and they do not all stand at the same level. */
  strongest: BehaviorCard | null;
  /** Points between the most and the least mastered measured behaviours. */
  gap: number | null;
};

export function splitBehaviors(behaviors: BehaviorCard[] | null | undefined): BehaviorSplit {
  const list = behaviors ?? [];
  const measured = list.filter((b) => behaviorState(b) === 'MEASURED');
  const hidden = list.filter((b) => behaviorState(b) === 'HIDDEN');
  const unmeasured = list.filter((b) => behaviorState(b) === 'UNMEASURED');
  if (measured.length === 0) return { measured, hidden, unmeasured, priority: null, strongest: null, gap: null };
  const lowest = measured.reduce((a, b) => ((b.mastery as number) < (a.mastery as number) ? b : a));
  const highest = measured.reduce((a, b) => ((b.mastery as number) > (a.mastery as number) ? b : a));
  const spread = measured.length > 1 && (highest.mastery as number) > (lowest.mastery as number);
  return {
    measured,
    hidden,
    unmeasured,
    priority: lowest.band !== 'SOLID' ? lowest : null,
    strongest: spread ? highest : null,
    gap: spread ? (highest.mastery as number) - (lowest.mastery as number) : null,
  };
}

const plural = (n: number, one: string, many: string) => (n > 1 ? many : one);

export type GroupDiagnosis = {
  /** The reading of the situation, in one or two sentences. */
  lead: string;
  /** A word of caution about the measure itself, when it is fragile. Not a verdict on the group. */
  caution: string | null;
  /** What cannot be shown (yet), in one sentence. */
  withheld: string | null;
};

/** The situation of a group told in a few sentences, built only from what the page shows: its band, its weakest and strongest behaviours, how far to trust it. */
export function groupDiagnosis(input: { maturity: MaturityBlock; behaviors: BehaviorCard[] | null | undefined; minGroupSize: number }): GroupDiagnosis {
  const { maturity, minGroupSize } = input;
  const split = splitBehaviors(input.behaviors);
  const parts: string[] = [`Le niveau de maturité du groupe est « ${BAND_META[maturity.band].label} ».`];
  if (split.priority) parts.push(`${split.priority.label} est le comportement à renforcer en priorité (${split.priority.mastery}/100).${split.strongest ? ` Le plus avancé : ${split.strongest.label} (${split.strongest.mastery}/100).` : ''}`);
  else if (split.measured.length > 0) parts.push('Tous les comportements mesurés sont solides.');
  else parts.push('Aucun comportement n’est encore assez mesuré pour être détaillé.');

  const level = maturity.reliability.level;
  const caution = level === 'LOW' || level === 'NONE'
    ? 'La fiabilité de la mesure est faible : lisez ce diagnostic comme une orientation, pas comme un verdict.'
    : level === 'MEDIUM' ? 'La mesure est exploitable mais encore à consolider.' : null;

  const notShown = split.hidden.length + split.unmeasured.length;
  const withheld = notShown === 0 ? null
    : split.hidden.length > 0 && split.unmeasured.length === 0 ? `${split.hidden.length} ${plural(split.hidden.length, 'comportement n’est pas affiché', 'comportements ne sont pas affichés')} : moins de ${minGroupSize} personnes mesurées.`
      : `${notShown} ${plural(notShown, 'comportement ne peut pas', 'comportements ne peuvent pas')} encore être affiché${notShown > 1 ? 's' : ''} (pas assez de personnes mesurées, ou rien à mesurer).`;
  return { lead: parts.join(' '), caution, withheld };
}

export type SeriesFacts = { count: number; from: string; to: string; first: number; last: number; min: number; max: number };

/** What the curve says in numbers, from the measures themselves: how many, between which dates, from where to where, within which range. Null when nothing was measured. */
export function seriesFacts(series: Overview['series'] | null | undefined): SeriesFacts | null {
  const points = (series ?? []).filter((p): p is typeof p & { maturity: number } => p.maturity !== null).sort((a, b) => a.date.localeCompare(b.date));
  if (points.length === 0) return null;
  const values = points.map((p) => p.maturity);
  return { count: points.length, from: points[0].date, to: points[points.length - 1].date, first: values[0], last: values[values.length - 1], min: Math.min(...values), max: Math.max(...values) };
}

/** The range to zoom on: the measures' own range with a margin, on round values (multiples of 5), never less than 10 points tall, inside 0–100. Null when there is nothing to zoom on (no measure, or a range that already fills the scale). */
export function zoomDomain(facts: SeriesFacts | null): [number, number] | null {
  if (!facts) return null;
  let lo = Math.max(0, Math.floor((facts.min - 3) / 5) * 5);
  let hi = Math.min(100, Math.ceil((facts.max + 3) / 5) * 5);
  if (hi - lo < 10) { lo = Math.max(0, Math.min(lo, hi - 10)); hi = Math.min(100, lo + 10); }
  return hi - lo >= 60 ? null : [lo, hi];
}

/** « 22 mesures du 25 oct. au 26 nov. — de 58 à 59, entre 56 et 59 » — each part only when it says something. */
export function seriesFactsText(facts: SeriesFacts): string {
  const measures = `${facts.count} mesure${facts.count > 1 ? 's' : ''}`;
  if (facts.count === 1) return `${measures} le ${formatDay(facts.from)}`;
  const range = facts.max > facts.min ? `, entre ${facts.min} et ${facts.max}` : '';
  const move = facts.first === facts.last ? `à ${facts.last}` : `de ${facts.first} à ${facts.last}`;
  return `${measures} du ${formatDay(facts.from)} au ${formatDay(facts.to)} · ${move}${range}`;
}

// ─── The action plan of a group ───────────────────────────────────────────────────────────────────────────────────────────────────────

export type Cta = { label: string; href: string };

export type GroupActionStep = {
  key: string;
  rank: number;
  /** The first step: where to begin. */
  first: boolean;
  /** « fix » answers a weakness; « sustain » keeps a gain (never presented as urgent). */
  kind: 'fix' | 'sustain';
  title: string;
  /** The finding that triggers it, with its figures, as the engine wrote it. */
  reason: string;
  /** What it aims at — never a promise. */
  expected: string;
  behavior: BehaviorKey | null;
  primary: Cta;
  secondary: Cta | null;
  review: Cta | null;
};

const RULE_BEHAVIOR: Record<string, BehaviorKey> = { HIGH_CREDENTIAL_RISK: 'credentials', LOW_REPORTING_RATE: 'report', REPEATED_PHISHING_FAILURE: 'recognize' };
const SUSTAIN = new Set(['GOOD_PROGRESS', 'SUCCESSFUL_RETEST']);

/**
 * The server's recommendations for the group, as steps. When a training answers a behaviour, the first button opens the EXISTING programme creation, prefilled with
 * this group as the audience (nothing is created until the person saves); the server's own link stays as a second route. Any other link is the server's, unchanged.
 */
export function groupActionPlan(recommendations: Recommendation[], groupId: string, individualAccess: boolean): GroupActionStep[] {
  return recommendations.map((rec, index) => {
    const behavior = RULE_BEHAVIOR[rec.ruleCode] ?? null;
    const server: Cta = { label: rec.action.label, href: rec.action.href };
    const program = behavior && rec.action.type === 'CREATE_TRAINING' ? scopedAction({ label: 'Créer un programme de formation', href: `/programs?create=1&preset=${behavior}` }, [groupId]) : null;
    const primary: Cta = program ? { label: 'Créer un programme pour ce groupe', href: program.href } : server;
    const secondary = program && server.href !== primary.href ? server : null;
    return {
      key: rec.ruleCode,
      rank: index + 1,
      first: index === 0,
      kind: SUSTAIN.has(rec.ruleCode) ? 'sustain' : 'fix',
      title: rec.title,
      reason: rec.reason,
      expected: rec.expectedOutcome,
      behavior,
      primary,
      secondary,
      review: individualAccess && !SUSTAIN.has(rec.ruleCode) ? { label: 'Voir les personnes du groupe', href: `/risk/employees?groupId=${encodeURIComponent(groupId)}` } : null,
    };
  });
}

/** What would make a hidden behaviour appear, in words — and nothing about who is concerned. */
export function hiddenBehaviorReason(behavior: BehaviorCard, minGroupSize: number): string {
  return behaviorState(behavior) === 'HIDDEN'
    ? `Moins de ${minGroupSize} personnes mesurées : le résultat n’est pas affiché.`
    : behavior.finding;
}

export type TrustFactor = { key: 'simulations' | 'behaviors' | 'coverage'; /** « ok » says nothing holds the measure back; « limit » says what does. Never a verdict on the group. */ status: 'ok' | 'limit'; text: string };

/** The three things the reliability rests on, said in one line each, from what the page already knows: simulations per person, behaviours that can be shown, people measured. */
export function trustFactors(input: { reliability: MaturityBlock['reliability']['level']; behaviors: BehaviorCard[] | null | undefined; coverage: { total: number; measured: number | null; percent: number | null }; minGroupSize: number }): TrustFactor[] {
  const { reliability, coverage, minGroupSize } = input;
  const split = splitBehaviors(input.behaviors);
  const simulations: TrustFactor = reliability === 'HIGH'
    ? { key: 'simulations', status: 'ok', text: 'Assez de simulations par personne, variées et récentes.' }
    : reliability === 'MEDIUM' ? { key: 'simulations', status: 'limit', text: 'Des simulations par personne à consolider : plus de campagnes différentes et de recul.' }
      : { key: 'simulations', status: 'limit', text: 'Trop peu de simulations par personne, de campagnes différentes ou de recul dans le temps.' };
  const behaviors: TrustFactor = split.hidden.length > 0
    ? { key: 'behaviors', status: 'limit', text: `${split.hidden.length} ${plural(split.hidden.length, 'comportement repose', 'comportements reposent')} sur moins de ${minGroupSize} personnes : ${plural(split.hidden.length, 'il n’est pas affiché', 'ils ne sont pas affichés')}.` }
    : split.unmeasured.length > 0
      ? { key: 'behaviors', status: 'limit', text: `${split.unmeasured.length} ${plural(split.unmeasured.length, 'comportement n’est pas encore mesuré', 'comportements ne sont pas encore mesurés')} : rien à observer pour l’instant.` }
      : { key: 'behaviors', status: 'ok', text: 'Les quatre comportements peuvent être affichés.' };
  const people: TrustFactor = coverage.measured === null
    ? { key: 'coverage', status: 'limit', text: `Moins de ${minGroupSize} personnes mesurées : la couverture n’est pas affichée.` }
    : coverage.percent !== null && coverage.percent < 60
      ? { key: 'coverage', status: 'limit', text: `${coverage.measured} ${plural(coverage.measured, 'personne mesurée', 'personnes mesurées')} sur ${coverage.total} (${coverage.percent} %) : encore peu représentatif.` }
      : { key: 'coverage', status: 'ok', text: `${coverage.measured} ${plural(coverage.measured, 'personne mesurée', 'personnes mesurées')} sur ${coverage.total}${coverage.percent !== null ? ` (${coverage.percent} %)` : ''} : une base représentative du groupe.` };
  return [simulations, behaviors, people];
}
