// Display model of the « Actions prioritaires » page — PURE (no React, no fetch), so every sentence and every button the page shows can be tested.
//
// Nothing here ranks, detects or resolves anything: the server decides which actions exist, their priority, their order, who is concerned and when a finding
// resolves. This module only READS an action and decides how to say it: which part is the observation and which the reason (the server's two texts overlap for
// the combinations), how the verification splits into « what to look at » and « when it is resolved », and which button is THE button.

import { BEHAVIOR_LABEL, PRIORITY_BANDS, type ActionCenterData, type ActionItem, type PriorityBand } from './risk';

const DAY_MS = 86_400_000;

// ---------------------------------------------------------------------------------------------
// Synthesis
// ---------------------------------------------------------------------------------------------

export type Distribution = { total: number; segments: Array<{ band: PriorityBand; count: number; share: number }> };

/** The four levels, always all four (« 0 critique » is information), with each one's share of the total — never a percentage drawn from nothing. */
export function priorityDistribution(bands: ActionCenterData['bands']): Distribution {
  const total = PRIORITY_BANDS.reduce((sum, band) => sum + (bands[band] ?? 0), 0);
  return { total, segments: PRIORITY_BANDS.map((band) => ({ band, count: bands[band] ?? 0, share: total === 0 ? 0 : (bands[band] ?? 0) / total })) };
}

const plural = (n: number, one: string, many: string) => (n > 1 ? many : one);

/** What the numbers mean, in one sentence: where the urgent ones are, and how many are good news rather than something to fix. */
export function synthesisSentence(bands: ActionCenterData['bands'], items: ActionItem[]): string {
  const { total } = priorityDistribution(bands);
  if (total === 0) return 'Rien ne justifie d’agir pour le moment.';
  const urgent = (bands.CRITICAL ?? 0) + (bands.HIGH ?? 0);
  const positive = items.filter((i) => i.nature === 'POSITIVE').length;
  const toDo = total - positive;
  const head = urgent === 0 ? 'Aucune action critique ou élevée' : `${urgent} ${plural(urgent, 'action critique ou élevée', 'actions critiques ou élevées')}`;
  const tail = positive > 0 ? `${toDo} à traiter, ${positive} ${plural(positive, 'bonne nouvelle à consolider', 'bonnes nouvelles à consolider')}.` : `${toDo} à traiter.`;
  return `${head} : ${tail}`;
}

export type SplitItems = { toDo: ActionItem[]; consolidate: ActionItem[] };

/** Good news is kept apart: it is not a problem, and it must not weigh like one. The server's order is kept inside each part. */
export function splitItems(items: ActionItem[]): SplitItems {
  return { toDo: items.filter((i) => i.nature !== 'POSITIVE'), consolidate: items.filter((i) => i.nature === 'POSITIVE') };
}

// ---------------------------------------------------------------------------------------------
// One action
// ---------------------------------------------------------------------------------------------

/** « Détectée il y a 2 mois » — from the date the recommendation was first raised, when the server has one. */
export function detectedText(iso: string | null | undefined, now: number = Date.now()): string | null {
  if (!iso) return null;
  const days = Math.floor((now - new Date(iso).getTime()) / DAY_MS);
  if (days < 1) return 'Détectée aujourd’hui';
  if (days === 1) return 'Détectée hier';
  if (days < 30) return `Détectée il y a ${days} jours`;
  const months = Math.floor(days / 30);
  return months < 12 ? `Détectée il y a ${months} mois` : `Détectée il y a ${Math.floor(months / 12)} an${months >= 24 ? 's' : ''}`;
}

/** « 17 sur 24 », « 1 sur 24 », or the honest absence of a figure when it would point at somebody. */
export function peopleText(item: Pick<ActionItem, 'affected' | 'affectedHidden' | 'population'>, minGroupSize: number): { short: string; long: string } | null {
  if (item.affectedHidden) return { short: `< ${minGroupSize}`, long: `Moins de ${minGroupSize} personnes` };
  if (item.affected === null) return null;
  const long = `${item.affected} personne${item.affected > 1 ? 's' : ''}${item.population > 0 ? ` sur ${item.population}` : ''}`;
  return { short: item.population > 0 ? `${item.affected} sur ${item.population}` : String(item.affected), long };
}

/**
 * The server states, for the three combinations, « N personne(s) concernée(s). » followed by the written justification — which is ALSO the reason it sends
 * separately. So the observation is rebuilt from what the rule actually tests (the thresholds documented in api/src/risk/engine/insights.ts), and the justification
 * is shown once, as the reason. Anything else is kept exactly as the server wrote it.
 */
const COMBINATION_OBSERVED: Record<string, (who: string, many: boolean) => string> = {
  REPEATED_CREDENTIAL_EXPOSURE: (who, many) => `${who} ${many ? 'ont saisi leurs' : 'a saisi ses'} identifiants sur une fausse page de connexion et ${many ? 'ont' : 'a'} interagi au moins 2 fois avec des simulations sur 90 jours.`,
  INTERACTION_WITHOUT_REPORTING: (who, many) => `${who} ${many ? 'interagissent' : 'interagit'} avec des leurres (au moins 3 simulations reçues sur 90 jours) et ${many ? 'en signalent' : 'en signale'} très peu.`,
  NO_REMEDIATION_AFTER_FAILURE: (who, many) => `${who} ${many ? 'ont' : 'a'} interagi avec une simulation sur 90 jours sans avoir terminé de formation depuis.`,
};

export function observationAndReason(item: Pick<ActionItem, 'source' | 'code' | 'reason' | 'why' | 'affected' | 'affectedHidden'>, minGroupSize: number): { observed: string; why: string } {
  const why = item.why.trim();
  const build = item.source === 'COMBINATION' ? COMBINATION_OBSERVED[item.code] : undefined;
  if (build && why && item.reason.includes(why)) {
    const who = item.affectedHidden || item.affected === null ? `Moins de ${minGroupSize} personnes` : `${item.affected} personne${item.affected > 1 ? 's' : ''}`;
    return { observed: build(who, item.affectedHidden || (item.affected ?? 2) > 1), why };
  }
  // Never say the same sentence twice, whatever the source.
  const observed = why && item.reason.endsWith(why) ? item.reason.slice(0, item.reason.length - why.length).trim() : item.reason.trim();
  return { observed: observed || item.reason, why: why === item.reason.trim() ? '' : why };
}

export type Verification = { indicator: string; resolution: string | null };

/**
 * The server writes, in one string, what to look at and when the finding resolves (« Au prochain test : moins de clics. Le constat se résout quand… »).
 * Split at that sentence; when the text does not follow the pattern it is kept whole as the indicator — nothing is dropped or rephrased.
 */
export function splitVerification(text: string): Verification {
  const clean = text.trim();
  const at = clean.search(/(?<=[.!?]\s)Le constat (?:se résout|disparaît)/i);
  if (at > 0) return { indicator: clean.slice(0, at).trim(), resolution: clean.slice(at) };
  const positive = clean.match(/^(Constat positif)\s*:\s*(il disparaît.*)$/i);
  if (positive) return { indicator: 'Constat positif.', resolution: positive[2].charAt(0).toUpperCase() + positive[2].slice(1) };
  return { indicator: clean, resolution: null };
}

export type Cta = { label: string; href: string; hint?: string };

export type Actions = {
  /** THE button: the one step that moves the finding forward. */
  primary: Cta;
  /** A second route to the same goal, when there is one (a ready-made programme AND the training library). */
  secondary: Cta | null;
  /** Looks, not steps: who is concerned. Only for people allowed to see individuals (the server leaves `reviewHref` empty for the others). */
  review: Cta | null;
  /** Whether the primary opens the programme creation already filled for the behaviour (the existing preset flow). */
  prefilled: boolean;
};

/**
 * Hierarchy of the buttons. When a training is the answer and the server carries a ready-made programme for the behaviour, THAT is the primary action (the
 * prefilled form of the existing programme creation) and the library the secondary one; otherwise the server's own action is primary. Duplicate destinations
 * collapse into one button.
 */
export function actionsOf(item: Pick<ActionItem, 'action' | 'programHref' | 'reviewHref' | 'behavior'>): Actions {
  const prefilled = Boolean(item.programHref);
  const primary: Cta = prefilled
    ? { label: 'Créer un programme de formation', href: item.programHref as string, hint: item.behavior ? `Le formulaire s’ouvre prérempli pour « ${BEHAVIOR_LABEL[item.behavior]} ».` : undefined }
    : { label: item.action.label, href: item.action.href };
  const secondary: Cta | null = prefilled && item.action.href !== primary.href ? { label: item.action.label, href: item.action.href } : null;
  const taken = new Set([primary.href, secondary?.href]);
  const review: Cta | null = item.reviewHref && !taken.has(item.reviewHref) ? { label: 'Voir les personnes concernées', href: item.reviewHref } : null;
  return { primary, secondary, review, prefilled };
}

/** Two findings about the same behaviour with different triggers are NOT the same finding: said on both, in one line, so nobody reads them as a duplicate. */
const SIBLINGS: Record<string, { with: string; note: string }> = {
  LOW_REPORTING_RATE: { with: 'INTERACTION_WITHOUT_REPORTING', note: 'Se distingue de « Interactions sans signalement » : ici, c’est le taux de signalement lui-même qui est bas, que les personnes aient interagi ou non avec des leurres.' },
  INTERACTION_WITHOUT_REPORTING: { with: 'LOW_REPORTING_RATE', note: 'Se distingue de « Encourager le signalement » : ici, les personnes interagissent aussi avec des leurres, donc une vraie attaque passerait inaperçue.' },
};

export function siblingNote(item: Pick<ActionItem, 'code'>, all: Array<Pick<ActionItem, 'code'>>): string | null {
  const sibling = SIBLINGS[item.code];
  return sibling && all.some((other) => other.code === sibling.with) ? sibling.note : null;
}

// ---------------------------------------------------------------------------------------------
// Time
// ---------------------------------------------------------------------------------------------

const dayMonth = (iso: string) => new Date(iso).toLocaleDateString('fr-FR', { day: 'numeric', month: 'long' });
export const formatLongDay = dayMonth;

export function resolvedWhen(iso: string, now: number = Date.now()): string {
  const days = Math.floor((now - new Date(iso).getTime()) / DAY_MS);
  return days < 1 ? 'Aujourd’hui' : days === 1 ? 'Hier' : `Le ${dayMonth(iso)}`;
}

// ---------------------------------------------------------------------------------------------
// Learning indicators
// ---------------------------------------------------------------------------------------------

/**
 * The learning duration is the gap between the start and the end of a path, PAUSES INCLUDED: it can be days. It is never written as a working time — only as a
 * gap between two moments, in the unit that fits.
 */
export function gapBetweenStartAndEnd(seconds: number | null): string {
  if (seconds === null) return '—';
  if (seconds < 90) return `≈ ${seconds} s`;
  const minutes = Math.round(seconds / 60);
  if (minutes < 90) return `≈ ${minutes} min`;
  const hours = Math.round(minutes / 60);
  if (hours < 48) return `≈ ${hours} h`;
  return `≈ ${Math.round(hours / 24)} jours`;
}

