/**
 * The arithmetic behind the course's password simulator (components/course-studio/password-simulator): turns an estimated number of guesses
 * into a time for each attack scenario, and a time into words. Pure, no I/O, and everything is computed in log10 so a passphrase worth 10^30
 * guesses never overflows. This is a teaching model, not a measurement: the speeds below are hypotheses, not the performance of any machine.
 */

export type AttackScenarioId = 'online' | 'offline-fast' | 'offline-slow';

export type AttackScenario = {
  id: AttackScenarioId;
  label: string;
  /** What the attacker does, in a sentence a non-technical learner can follow. */
  method: string;
  /** The speed assumed, shown next to the result so it is never mistaken for a universal figure. */
  hypothesis: string;
  guessesPerSecond: number;
  /** Why the result differs from the other scenarios. */
  lesson: string;
};

/**
 * The pedagogical hypotheses. The fast offline speed is the order of magnitude of public benchmarks of one high-end graphics card on an old,
 * fast hash (MD5): ~1.6 × 10^11 per second. The slow one is a well-tuned modern hash (bcrypt/Argon2 class) on the same card, the online one a
 * service that blocks or slows down after a few failures. Change the numbers here and every figure of the simulator follows: nothing else
 * hard-codes a speed.
 */
export const ATTACK_SCENARIOS: readonly AttackScenario[] = [
  {
    id: 'online',
    label: 'Attaque en ligne',
    method: 'Le pirate essaie les mots de passe un par un sur la page de connexion d’un service.',
    hypothesis: 'Hypothèse : 100 essais par heure (le service bloque ou ralentit après quelques échecs).',
    guessesPerSecond: 100 / 3600,
    lesson: 'Les services sérieux limitent les essais : même un mot de passe moyen résiste longtemps. Seuls les mots de passe les plus courants tombent vite.',
  },
  {
    id: 'offline-fast',
    label: 'Hors ligne, empreinte rapide',
    method: 'Le pirate a volé une base de mots de passe protégés par un procédé rapide et les teste sur ses propres machines, sans aucune limite.',
    hypothesis: 'Hypothèse : 160 milliards d’essais par seconde (une carte graphique haut de gamme face à un procédé ancien, type MD5).',
    guessesPerSecond: 1.6e11,
    lesson: 'Le pire cas : aucune limite et une vitesse énorme. C’est là que la longueur et l’imprévisibilité font toute la différence.',
  },
  {
    id: 'offline-slow',
    label: 'Hors ligne, empreinte lente',
    method: 'Même vol de base, mais les mots de passe sont protégés par un procédé volontairement lent, qui rend chaque essai coûteux.',
    hypothesis: 'Hypothèse : 10 000 essais par seconde (procédé moderne et bien réglé).',
    guessesPerSecond: 1e4,
    lesson: 'Un bon service ralentit le pirate de plusieurs millions de fois. Mais vous ne savez jamais comment votre mot de passe est protégé : ne comptez pas dessus.',
  },
];

export const DISCLAIMER =
  'Ces vitesses sont des hypothèses pédagogiques, pas des performances universelles. Le temps réel dépend du matériel de l’attaquant, du procédé de protection utilisé par le service et de son réglage, des limites mises en place et de la stratégie du pirate.';

const log10 = Math.log10;
const MINUTE = 60;
const HOUR = 3600;
const DAY = 86_400;
const MONTH = 30 * DAY;
const YEAR = 31_557_600;
export const SECONDS_PER_YEAR = YEAR;
/** Used as the ceiling for "unrealistic": the age of the universe, in years. */
const UNIVERSE_YEARS = 1.38e10;

/** The finite log10 of a non-negative magnitude (a missing or infinite estimate counts as astronomically large, never as zero). */
const safeLog = (value: number) => (Number.isFinite(value) ? value : 400);

/** log10 of the seconds needed to try `guessesLog10` guesses at `guessesPerSecond`. */
export function crackSecondsLog10(guessesLog10: number, guessesPerSecond: number): number {
  return safeLog(guessesLog10) - log10(guessesPerSecond);
}

export type DurationBand = 'instant' | 'seconds' | 'minutes' | 'hours' | 'days' | 'months' | 'years' | 'centuries' | 'millennia' | 'millions' | 'billions' | 'astronomical';

export type CrackDuration = {
  band: DurationBand;
  /** The headline, one of the fixed wordings. */
  label: string;
  /** An order of magnitude in plain words ("environ 14 minutes"), never a raw count of seconds. */
  detail: string;
};

const BANDS: { upTo: number; band: DurationBand; label: string }[] = [
  { upTo: 1, band: 'instant', label: 'Instantanément' },
  { upTo: MINUTE, band: 'seconds', label: 'Quelques secondes' },
  { upTo: HOUR, band: 'minutes', label: 'Quelques minutes' },
  { upTo: DAY, band: 'hours', label: 'Quelques heures' },
  { upTo: MONTH, band: 'days', label: 'Quelques jours' },
  { upTo: YEAR, band: 'months', label: 'Quelques mois' },
  { upTo: 100 * YEAR, band: 'years', label: 'Plusieurs années' },
  { upTo: 1_000 * YEAR, band: 'centuries', label: 'Des siècles' },
  { upTo: 1e6 * YEAR, band: 'millennia', label: 'Des milliers d’années' },
  { upTo: 1e9 * YEAR, band: 'millions', label: 'Des millions d’années' },
  { upTo: UNIVERSE_YEARS * YEAR, band: 'billions', label: 'Des milliards d’années' },
];

const nf = new Intl.NumberFormat('fr-FR', { maximumFractionDigits: 0 });
const nfOne = new Intl.NumberFormat('fr-FR', { maximumFractionDigits: 1 });
const plural = (n: number, one: string, many = `${one}s`) => (n < 2 ? one : many);
/** "environ 3,5 heures": one decimal below 10 (where it matters), whole numbers above. */
const amount = (n: number) => (n < 10 ? nfOne.format(n) : nf.format(n));

export function formatDuration(secondsLog10: number): CrackDuration {
  const l = safeLog(secondsLog10);
  const band = BANDS.find((b) => l < log10(b.upTo));
  if (!band) return { band: 'astronomical', label: 'Temps astronomique', detail: 'Pratiquement irréalisable dans ce scénario : bien au-delà de l’âge de l’univers.' };
  const seconds = 10 ** l;
  const approx = (value: number, unit: string, unitMany?: string) => `environ ${amount(value)} ${plural(value, unit, unitMany)}`;
  switch (band.band) {
    case 'instant': return { ...band, detail: 'Moins d’une seconde.' };
    case 'seconds': return { ...band, detail: approx(seconds, 'seconde') };
    case 'minutes': return { ...band, detail: approx(seconds / MINUTE, 'minute') };
    case 'hours': return { ...band, detail: approx(seconds / HOUR, 'heure') };
    case 'days': return { ...band, detail: approx(seconds / DAY, 'jour') };
    case 'months': return { ...band, detail: approx(seconds / MONTH, 'mois', 'mois') };
    case 'years': return { ...band, detail: approx(seconds / YEAR, 'an') };
    case 'centuries': return { ...band, detail: approx(seconds / YEAR, 'an') };
    case 'millennia': return { ...band, detail: approx(seconds / YEAR, 'an') };
    case 'millions': return { ...band, detail: approx(seconds / YEAR / 1e6, 'million d’années', 'millions d’années') };
    case 'billions': return { ...band, detail: approx(seconds / YEAR / 1e9, 'milliard d’années', 'milliards d’années') };
    default: return { ...band, detail: '' };
  }
}

export type RiskLevel = 'critical' | 'high' | 'moderate' | 'low';
export const RISK_LABEL: Record<RiskLevel, string> = { critical: 'Risque critique', high: 'Risque élevé', moderate: 'Risque modéré', low: 'Risque faible' };

/** How worrying a time is: under a day is an emergency, under a year is still short, then it takes real effort. */
export function riskOf(secondsLog10: number): RiskLevel {
  const l = safeLog(secondsLog10);
  if (l < log10(DAY)) return 'critical';
  if (l < log10(YEAR)) return 'high';
  if (l < log10(100 * YEAR)) return 'moderate';
  return 'low';
}

const SUPERSCRIPT: Record<string, string> = { '0': '⁰', '1': '¹', '2': '²', '3': '³', '4': '⁴', '5': '⁵', '6': '⁶', '7': '⁷', '8': '⁸', '9': '⁹', '-': '⁻' };
const superscript = (n: number) => String(n).replace(/[0-9-]/g, (c) => SUPERSCRIPT[c]);

/** A count given as its log10, in words a learner can read: "12 345" while small, "6,2 × 10²¹" once it is not. */
export function formatMagnitude(valueLog10: number): string {
  const l = safeLog(valueLog10);
  if (l < 6) return nf.format(Math.max(1, Math.round(10 ** l)));
  const exponent = Math.floor(l);
  const mantissa = 10 ** (l - exponent);
  return `${nfOne.format(mantissa)} × 10${superscript(exponent)}`;
}

export type ScenarioResult = { scenario: AttackScenario; secondsLog10: number; duration: CrackDuration; risk: RiskLevel };

export function scenarioResults(guessesLog10: number, scenarios: readonly AttackScenario[] = ATTACK_SCENARIOS): ScenarioResult[] {
  return scenarios.map((scenario) => {
    const secondsLog10 = crackSecondsLog10(guessesLog10, scenario.guessesPerSecond);
    return { scenario, secondsLog10, duration: formatDuration(secondsLog10), risk: riskOf(secondsLog10) };
  });
}
