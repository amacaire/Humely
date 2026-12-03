import { ALERT_KINDS, type AlertKind, type AlertRule, type OpenAlert } from './portfolio-advanced';

/**
 * What the "Alertes" page says about the rules and the alerts, kept out of the components so that it can be tested: how a rule reads as a sentence, what the
 * alerts mean when there are none, and how many alerts are still waiting to be told. Nothing here reads or writes anything.
 */

export type Severity = OpenAlert['severity'];

/**
 * The severity of an alert is fixed by the KIND of rule that raises it, never by the figure (mirror of `KIND_SPECS` in the API: a late payment is critical whatever
 * the amount). It is shown on the form so that nobody believes a higher threshold makes a more severe alert.
 */
export const KIND_SEVERITY: Record<AlertKind, Severity> = {
  RISK_ABOVE: 'critical', RISK_RISE: 'warning', CLICK_RATE_ABOVE: 'warning', TRAINING_BELOW: 'info',
  PAYMENT_LATE: 'critical', TRIAL_ENDING: 'warning', CAMPAIGN_FAILED: 'warning', DORMANT: 'info',
};

type Phrase = {
  /** Short name in the list of choices. */
  choice: string;
  /** The condition, after "M’alerter lorsque". With a threshold it stops right before the figure. */
  lead: string;
  /** What follows the figure ("points en 30 jours", "%"). Empty for the rules that have no threshold. */
  trail: string;
  /** Said under the threshold: what the figure is about. */
  hint: string;
};

/** The wording follows what the server really tests: "au moins" where it compares with `>=`, "sous" where it compares with `<`. */
export const PHRASES: Record<AlertKind, Phrase> = {
  RISK_ABOVE: { choice: 'Score de risque élevé', lead: 'le score de risque d’un client atteint ou dépasse', trail: '/\u00a0100', hint: 'Score de risque humain du client, de 0 (le plus sûr) à 100.' },
  RISK_RISE: { choice: 'Risque en hausse', lead: 'le risque d’un client augmente d’au moins', trail: 'points en 30 jours', hint: 'Hausse du score de risque du client sur les 30 derniers jours.' },
  CLICK_RATE_ABOVE: { choice: 'Taux de clic élevé', lead: 'le taux de clic d’un client (90 jours) atteint ou dépasse', trail: '%', hint: 'Part des collaborateurs qui ont cliqué lors des simulations des 90 derniers jours.' },
  TRAINING_BELOW: { choice: 'Formations en retard', lead: 'la part de formations terminées d’un client passe sous', trail: '%', hint: 'Part des formations assignées qui sont terminées.' },
  PAYMENT_LATE: { choice: 'Paiement en retard', lead: 'le paiement d’un client est en retard', trail: '', hint: '' },
  TRIAL_ENDING: { choice: 'Essai bientôt terminé', lead: 'l’essai d’un client est bientôt terminé ou terminé', trail: '', hint: '' },
  CAMPAIGN_FAILED: { choice: 'Campagne en échec', lead: 'une campagne d’un client est en échec', trail: '', hint: '' },
  DORMANT: { choice: 'Client sans activité', lead: 'un client est sans activité depuis longtemps', trail: '', hint: '' },
};

/** The two families of the list of choices: what the figures say, and what is going on with the client. */
export const KIND_GROUPS: Array<{ label: string; kinds: AlertKind[] }> = [
  { label: 'Mesures de risque', kinds: ['RISK_ABOVE', 'RISK_RISE', 'CLICK_RATE_ABOVE', 'TRAINING_BELOW'] },
  { label: 'Situation du client', kinds: ['PAYMENT_LATE', 'TRIAL_ENDING', 'CAMPAIGN_FAILED', 'DORMANT'] },
];

export const kindSpec = (kind: AlertKind) => ALERT_KINDS.find((k) => k.kind === kind)!;
export const hasThreshold = (kind: AlertKind): boolean => kindSpec(kind).unit !== null;

/** « le score de risque d’un client atteint ou dépasse 70 / 100 » — the condition alone. */
export function ruleCondition(rule: { kind: AlertKind; threshold: number | null }, figure?: string): string {
  const p = PHRASES[rule.kind];
  const shown = figure ?? (rule.threshold !== null ? String(rule.threshold) : '');
  // The figure and its unit never part at a line break ("70" alone at the end of a line, "/ 100" on the next).
  const figureWithUnit = [hasThreshold(rule.kind) ? shown : '', p.trail].filter(Boolean).join('\u00a0');
  return [p.lead, figureWithUnit].filter(Boolean).join(' ');
}

/** « M’alerter lorsque le score de risque d’un client atteint ou dépasse 70 / 100 » — a rule as the person reads it. */
export const ruleStatement = (rule: { kind: AlertKind; threshold: number | null }, figure?: string): string => `M’alerter lorsque ${ruleCondition(rule, figure)}`;

/** Which clients a rule looks at, in words. */
export const ruleScopeLabel = (tag: string | null): string => (tag ? `Clients étiquetés « ${tag} »` : 'Tous vos clients');

/** A rule that already says the same thing (the server accepts doubles; the form refuses them, they only add noise). Tags compare as the server does: without accents or case. */
const fold = (v: string | null) => (v ?? '').normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase();
export function sameRule(a: Pick<AlertRule, 'kind' | 'threshold' | 'tag'>, b: Pick<AlertRule, 'kind' | 'threshold' | 'tag'>): boolean {
  return a.kind === b.kind && (a.threshold ?? null) === (b.threshold ?? null) && fold(a.tag) === fold(b.tag);
}

/** Where the portfolio stands, by what is configured first and what is raised second — "nothing raised" only means something when something is watched. */
export type AlertsPosture = 'no-rules' | 'all-paused' | 'quiet' | 'raised';
export function alertsPosture(rules: Array<Pick<AlertRule, 'enabled'>>, open: unknown[]): AlertsPosture {
  if (rules.length === 0) return 'no-rules';
  if (!rules.some((r) => r.enabled)) return 'all-paused';
  return open.length > 0 ? 'raised' : 'quiet';
}

/** Alerts the person has not yet been told about by e-mail: what "send me the new alerts now" would carry (the server applies the same rule). */
export const untoldCount = (open: Array<Pick<OpenAlert, 'told'>>): number => open.filter((a) => !a.told).length;

const SEVERITY_ORDER: Record<Severity, number> = { critical: 0, warning: 1, info: 2 };
/** Most severe first, then the newest, then by name — the server already sorts this way; kept here so that a re-order in the browser never reshuffles. */
export function sortAlerts<T extends Pick<OpenAlert, 'severity' | 'since' | 'name'>>(alerts: T[]): T[] {
  return [...alerts].sort((a, b) => SEVERITY_ORDER[a.severity] - SEVERITY_ORDER[b.severity] || b.since.localeCompare(a.since) || a.name.localeCompare(b.name, 'fr'));
}

export const countBySeverity = (alerts: Array<Pick<OpenAlert, 'severity'>>): Record<Severity, number> => ({
  critical: alerts.filter((a) => a.severity === 'critical').length,
  warning: alerts.filter((a) => a.severity === 'warning').length,
  info: alerts.filter((a) => a.severity === 'info').length,
});

export const plural = (n: number, one: string, many: string): string => `${n} ${n > 1 ? many : one}`;

/** « 2 critiques, 1 à surveiller » — the severities that are present, most severe first. */
export function severitySummary(counts: Record<Severity, number>): string {
  const parts: string[] = [];
  if (counts.critical) parts.push(plural(counts.critical, 'critique', 'critiques'));
  if (counts.warning) parts.push(`${counts.warning} à surveiller`);
  if (counts.info) parts.push(plural(counts.info, 'information', 'informations'));
  return parts.join(' · ');
}
