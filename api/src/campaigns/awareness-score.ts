/**
 * Single source of truth for the "awareness score" shown across the dashboard and campaign
 * reports. This is a pedagogical indicator, not a scientific measurement — it exists so an
 * administrator can compare campaigns at a glance, never to assert a precise probability of
 * real-world compromise. The exact wording below (`SCORE_EXPLANATION`) is returned by the API
 * and rendered verbatim by the frontend, so the formula can never drift out of sync with its
 * own documentation.
 */

export type RecipientBehaviorFlags = {
  opened: boolean;
  clicked: boolean;
  visited: boolean;
  submitted: boolean;
  /** Reported the message, at any time (the report rate counts every report). */
  reported: boolean;
  /** The report came only after a click, a visit or a submission. */
  reportedAfterFailure?: boolean;
};

export type BehaviorBadge = 'SAFE' | 'INTERMEDIATE' | 'AT_RISK';

const POINTS = {
  REPORTED: 100,
  IGNORED: 90,
  OPENED_ONLY: 75,
  CLICKED: 40,
  SUBMITTED: 0,
} as const;

/** Reporting after a mistake: a real recovery reflex, worth points on top of the mistake — never the detection score. */
const REPORTED_AFTER_BONUS = 20;

export const SCORE_EXPLANATION =
  "Chaque destinataire ayant reçu l'e-mail reçoit un score selon son comportement le plus révélateur : " +
  'a signalé avant de cliquer = 100, aucune interaction = 90, a seulement ouvert = 75, a cliqué / visité la page = 40, ' +
  `a soumis le formulaire = 0 ; signaler après avoir cliqué ou soumis ajoute ${REPORTED_AFTER_BONUS} points. ` +
  'Les clics de robots de sécurité et les interactions après la période d’observation ne sont pas comptés. ' +
  'Le score de la campagne est la moyenne de ces scores individuels. ' +
  "C'est un indicateur pédagogique destiné à comparer des campagnes entre elles, pas une mesure scientifique absolue.";

/** Reporting first wins. Reporting after a mistake is the recovery behaviour a security programme wants to reinforce — it
 * earns a bonus on top of the mistake's score — but it is not a detection, and is never scored as one. */
export function scoreRecipient(flags: RecipientBehaviorFlags): number {
  const bonus = flags.reported && flags.reportedAfterFailure ? REPORTED_AFTER_BONUS : 0;
  if (flags.reported && !flags.reportedAfterFailure) return POINTS.REPORTED;
  if (flags.submitted) return POINTS.SUBMITTED + bonus;
  if (flags.clicked || flags.visited) return POINTS.CLICKED + bonus;
  if (flags.opened) return POINTS.OPENED_ONLY;
  return POINTS.IGNORED;
}

export function badgeForRecipient(flags: RecipientBehaviorFlags): BehaviorBadge {
  const score = scoreRecipient(flags);
  if (score >= 75) return 'SAFE';
  if (score >= 40) return 'INTERMEDIATE';
  return 'AT_RISK';
}

export function averageScore(scores: number[]): number {
  if (scores.length === 0) return 0;
  return Math.round(scores.reduce((sum, s) => sum + s, 0) / scores.length);
}
