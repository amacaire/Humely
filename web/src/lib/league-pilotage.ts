// The reading layer of the Cyber League « Pilotage de l'engagement ». Pure: no React, no translated text beyond the French the page shows.
//
// Principles written into the code:
//  - A move is called better or worse only by the NATURE of the figure (more participation is good; more clicks are not) and only when it is statistically readable
//    (non-overlapping 95 % intervals) — never by an automatic green or red arrow.
//  - « This month so far » is compared with « last month at the same point » (the server's aligned window), never with a whole month.
//  - Teams are compared, never ranked against each other with a « last place »: the page names each team's strongest and best-to-develop lever, in neutral words.
//  - A before/after comparison is an observation: it carries its windows, its volumes and its caveats, and never says the Cyber League caused the change.
import { wilsonInterval } from '../components/campaign-report/report-model';
import type { ImpactWindow, LeagueImpact, Overview, Period, TeamRow } from './gamification-types';

type On = Extract<Overview, { enabled: true }>;

// ---- the period ---------------------------------------------------------------------------------------------------------------------------------

export const PERIOD_OPTIONS: Array<{ id: Period; label: string; long: string }> = [
  { id: 'week', label: 'Semaine', long: 'Cette semaine' },
  { id: 'month', label: 'Mois', long: 'Ce mois-ci' },
  { id: 'quarter', label: 'Trimestre', long: 'Ce trimestre' },
  { id: 'all-time', label: 'Depuis le début', long: 'Depuis le lancement' },
];

const day = (iso: string, timeZone?: string) => new Date(iso).toLocaleDateString('fr-FR', { day: 'numeric', month: 'short', ...(timeZone ? { timeZone } : {}) });

/** « Du 1 nov. à aujourd'hui » — what the figures cover, in words. */
export function windowText(o: Pick<On, 'period' | 'window'>): string {
  if (o.period === 'all-time' || !o.window?.from) return 'Depuis le lancement de la Cyber League';
  return `Du ${day(o.window.from)} à aujourd’hui`;
}

/** What the comparison is made with, in words (« le 1 oct. – 28 oct. »), or why there is none. */
export function comparisonText(o: Pick<On, 'comparison' | 'period'>): string {
  if (o.period === 'all-time') return 'Pas de comparaison depuis le lancement : il n’y a pas de période précédente.';
  if (!o.comparison) return 'Pas de période précédente à comparer.';
  const to = new Date(new Date(o.comparison.to).getTime() - 1).toISOString();
  return `Comparé au même moment de la période précédente (du ${day(o.comparison.from)} au ${day(to)}).`;
}

// ---- the indicators -----------------------------------------------------------------------------------------------------------------------------

export type IndicatorKey = 'participation' | 'training' | 'reports' | 'xp';
export type Move = {
  points: number;
  direction: 'up' | 'down' | 'flat';
  /** `better` / `worse` only when the gap is readable; otherwise `neutral` (« écart non significatif »). */
  verdict: 'better' | 'worse' | 'neutral';
  significant: boolean;
  unit: 'pts' | '%';
  /** The previous figure, for the sentence under it. */
  previous: number | null;
};
export type Indicator = {
  key: IndicatorKey;
  /** The figure itself: a percentage, or the XP total. */
  value: number | null;
  /** « 1 collaborateur sur 23 a… »: what the figure counts, with its denominator. */
  context: string;
  count: number | null;
  base: number | null;
  move: Move | null;
  /** Why there is no move (period since the launch, previous period empty, too small a base). */
  moveMissing: string | null;
};

const rate = (count: number, base: number) => (base > 0 ? count / base : null);

/** A move in points between two proportions, readable when the 95 % intervals of the two do not overlap. Higher is better for every engagement indicator. */
export function proportionMove(now: { count: number; base: number }, before: { count: number; base: number }): Move | null {
  const a = rate(now.count, now.base);
  const b = rate(before.count, before.base);
  if (a === null || b === null) return null;
  const points = Math.round((a - b) * 100);
  const ia = wilsonInterval(now.count, now.base);
  const ib = wilsonInterval(before.count, before.base);
  const significant = Boolean(ia && ib && (ia.low > ib.high || ia.high < ib.low));
  const direction = points === 0 ? 'flat' : points > 0 ? 'up' : 'down';
  return { points, direction, significant, verdict: !significant || direction === 'flat' ? 'neutral' : direction === 'up' ? 'better' : 'worse', unit: 'pts', previous: Math.round(b * 100) };
}

export function indicatorsOf(o: On): Indicator[] {
  const { participation, trainingCompletion, reportRate, xp } = o.kpis;
  const c = o.comparison ?? null;
  const missing = o.period === 'all-time' ? 'Depuis le lancement, il n’y a pas de période précédente.' : 'La période précédente n’a pas de données comparables.';
  const plural = (n: number, one: string, many: string) => `${n} ${n > 1 ? many : one}`;

  const participationMove = c && c.participation.population > 0 && c.participation.participants + participation.participants > 0
    ? proportionMove({ count: participation.participants, base: participation.population }, { count: c.participation.participants, base: c.participation.population }) : null;
  const trainingMove = c && trainingCompletion.assigned > 0 && c.trainingCompletion.assigned > 0
    ? proportionMove({ count: trainingCompletion.completed, base: trainingCompletion.assigned }, { count: c.trainingCompletion.completed, base: c.trainingCompletion.assigned }) : null;
  const reportsMove = c && reportRate.exposed && reportRate.exposed > 0 && c.reportRate.exposed > 0
    ? proportionMove({ count: Math.min(reportRate.reports ?? 0, reportRate.exposed), base: reportRate.exposed }, { count: Math.min(c.reportRate.reports, c.reportRate.exposed), base: c.reportRate.exposed }) : null;
  // XP is an amount: the server's aligned growth is shown only where its base is large enough to mean something.
  const xpMove: Move | null = c && c.xp.growthPercent !== null
    ? { points: c.xp.growthPercent, direction: c.xp.growthPercent === 0 ? 'flat' : c.xp.growthPercent > 0 ? 'up' : 'down', verdict: c.xp.growthPercent === 0 ? 'neutral' : c.xp.growthPercent > 0 ? 'better' : 'worse', significant: true, unit: '%', previous: c.xp.total }
    : null;

  return [
    {
      key: 'participation', value: participation.value, count: participation.participants, base: participation.population,
      context: participation.population === 0 ? 'Aucun collaborateur actif dans ce périmètre.' : `${plural(participation.participants, 'collaborateur sur', 'collaborateurs sur')} ${participation.population} ${participation.participants > 1 ? 'ont' : 'a'} réalisé au moins une action valorisée (signalement, cours ou quiz) sur la période.`,
      move: participationMove, moveMissing: participationMove ? null : c ? missing : missing,
    },
    {
      key: 'training', value: trainingCompletion.value, count: trainingCompletion.completed, base: trainingCompletion.assigned,
      context: trainingCompletion.assigned === 0 ? 'Aucune formation assignée sur la période.' : `${trainingCompletion.completed} sur ${plural(trainingCompletion.assigned, 'formation assignée', 'formations assignées')} sur la période ${trainingCompletion.completed > 1 ? 'sont terminées' : 'est terminée'}.`,
      move: trainingMove, moveMissing: trainingMove ? null : missing,
    },
    {
      key: 'reports', value: reportRate.value, count: reportRate.reports ?? null, base: reportRate.exposed ?? null,
      context: reportRate.value === null ? 'Aucune simulation envoyée sur la période.' : reportRate.exposed ? `${Math.min(reportRate.reports ?? 0, reportRate.exposed)} signalement${(reportRate.reports ?? 0) > 1 ? 's' : ''} pour ${plural(reportRate.exposed, 'simulation reçue', 'simulations reçues')} sur la période.` : 'Signalements rapportés aux simulations envoyées.',
      move: reportsMove, moveMissing: reportsMove ? null : missing,
    },
    {
      key: 'xp', value: xp.total, count: null, base: null,
      context: o.period === 'all-time' ? 'Points d’expérience gagnés depuis le lancement.' : 'Points d’expérience gagnés sur la période : ils mesurent l’engagement, pas un risque.',
      move: xpMove, moveMissing: xpMove ? null : c && c.xp.total === 0 ? 'Aucun XP sur la période précédente : pas de pourcentage à calculer.' : 'Trop peu d’XP sur la période précédente pour un pourcentage qui ait un sens.',
    },
  ];
}

// ---- levels -------------------------------------------------------------------------------------------------------------------------------------

export type LadderStep = { level: number; name: string; count: number; share: number };
export type Ladder = { total: number; steps: LadderStep[]; modal: LadderStep | null; /** Share of the profiles above the first level. */ beyondFirst: number };

/** The level distribution as a ladder: counts and shares, the most frequent step, and how many profiles have gone beyond the first level. */
export function ladderOf(levels: Array<{ level: number; name: string; count: number }>): Ladder {
  const total = levels.reduce((s, l) => s + l.count, 0);
  const steps = levels.map((l) => ({ ...l, share: total > 0 ? Math.round((l.count / total) * 100) : 0 }));
  const modal = total > 0 ? steps.reduce((a, b) => (b.count > a.count ? b : a)) : null;
  const beyond = steps.filter((s) => s.level > (steps[0]?.level ?? 1)).reduce((s, l) => s + l.count, 0);
  return { total, steps, modal, beyondFirst: total > 0 ? Math.round((beyond / total) * 100) : 0 };
}

/** « < 1 min », « 12 min », « 2 h 05 », « 1,5 j » — a delay in the unit a person reads. */
export function formatDelay(minutes: number | null): string {
  if (minutes === null) return '—';
  if (minutes < 1) return '< 1 min';
  if (minutes < 60) return `${Math.round(minutes)} min`;
  if (minutes < 1440) {
    const h = Math.floor(minutes / 60);
    const m = Math.round(minutes % 60);
    return m ? `${h} h ${String(m).padStart(2, '0')}` : `${h} h`;
  }
  return `${String(Math.round((minutes / 1440) * 10) / 10).replace('.', ',')} j`;
}

// ---- impact -------------------------------------------------------------------------------------------------------------------------------------

export type ImpactMetric = { key: 'reportRate' | 'clickRate' | 'delay' | 'real'; label: string; help: string; unit: 'percent' | 'minutes' | 'count'; before: number | null; after: number | null; delta: number | null; better: 'up' | 'down'; verdict: 'better' | 'worse' | 'neutral' };

/** Improving or worsening by the NATURE of each figure: a rise in reports is good, a rise in clicks or in the delay is not. */
export function impactMetrics(before: ImpactWindow, after: ImpactWindow, delta: NonNullable<LeagueImpact['delta']>): ImpactMetric[] {
  const verdict = (d: number | null, better: 'up' | 'down'): ImpactMetric['verdict'] => (d === null || d === 0 ? 'neutral' : (d > 0) === (better === 'up') ? 'better' : 'worse');
  return [
    { key: 'reportRate', label: 'Taux de signalement', help: 'Simulations signalées dans les 7 jours, sur simulations envoyées.', unit: 'percent', before: before.reportRate, after: after.reportRate, delta: delta.reportRate, better: 'up', verdict: verdict(delta.reportRate, 'up') },
    { key: 'delay', label: 'Délai médian de signalement', help: 'Temps entre l’envoi et le signalement, pour la moitié des signalements.', unit: 'minutes', before: before.medianReportMinutes, after: after.medianReportMinutes, delta: delta.medianReportMinutes, better: 'down', verdict: verdict(delta.medianReportMinutes, 'down') },
    { key: 'clickRate', label: 'Taux de clic', help: 'Clic, visite ou saisie dans les 7 jours, sur simulations envoyées.', unit: 'percent', before: before.clickRate, after: after.clickRate, delta: delta.clickRate, better: 'down', verdict: verdict(delta.clickRate, 'down') },
    { key: 'real', label: 'Vrais e-mails signalés', help: 'E-mails réels signalés avec le bouton « Signaler » (hors simulations).', unit: 'count', before: before.realReports, after: after.realReports, delta: delta.realReports, better: 'up', verdict: verdict(delta.realReports, 'up') },
  ];
}

export type ImpactCaveat = 'insufficient' | 'provisional' | 'difficulty' | 'not-causal';
export function impactCaveats(i: Pick<LeagueImpact, 'status' | 'provisional' | 'comparableDifficulty'>): ImpactCaveat[] {
  const out: ImpactCaveat[] = [];
  if (i.status === 'INSUFFICIENT_DATA') out.push('insufficient');
  if (i.provisional) out.push('provisional');
  if (i.comparableDifficulty === false) out.push('difficulty');
  out.push('not-causal');
  return out;
}

// ---- teams --------------------------------------------------------------------------------------------------------------------------------------

export type TeamSort = 'score' | 'participation' | 'reports' | 'training' | 'name';

const SORT_VALUE: Record<Exclude<TeamSort, 'name'>, (t: TeamRow) => number> = { score: (t) => t.score, participation: (t) => t.participation, reports: (t) => t.reportRate ?? -1, training: (t) => t.completion ?? -1 };

/** Alphabetical by default would hide nothing but say nothing; by a chosen figure it answers a question. No rank is ever attached to a team. */
export function sortTeams(rows: TeamRow[], sort: TeamSort): TeamRow[] {
  const copy = [...rows];
  if (sort === 'name') return copy.sort((a, b) => a.name.localeCompare(b.name));
  return copy.sort((a, b) => SORT_VALUE[sort](b) - SORT_VALUE[sort](a) || a.name.localeCompare(b.name));
}

export type Lever = 'participation' | 'reports' | 'training';
const LEVER_LABEL: Record<Lever, string> = { participation: 'la participation', reports: 'les signalements', training: 'les formations terminées' };
export const leverLabel = (l: Lever) => LEVER_LABEL[l];

/** The team's strongest and its most open lever among the ratios it has: constructive, and absent when there is only one figure to compare. */
export function teamLevers(team: TeamRow): { strongest: Lever; open: Lever } | null {
  const figures: Array<[Lever, number]> = [['participation', team.participation]];
  if (team.reportRate !== null) figures.push(['reports', team.reportRate]);
  if (team.completion !== null) figures.push(['training', team.completion]);
  if (figures.length < 2) return null;
  const sorted = [...figures].sort((a, b) => b[1] - a[1]);
  if (sorted[0][1] === sorted[sorted.length - 1][1]) return null;
  return { strongest: sorted[0][0], open: sorted[sorted.length - 1][0] };
}

// ---- challenges ---------------------------------------------------------------------------------------------------------------------------------

/** Of the people who started a challenge, the share who completed it; null before anyone started. */
export function challengeCompletion(c: { started: number; completed: number }): number | null {
  return c.started > 0 ? Math.round((Math.min(c.completed, c.started) / c.started) * 100) : null;
}

export const TEAM_METRICS = [
  { id: 'REPORT_RATE', short: 'Signalements', phrase: 'de signalements', help: 'Simulations signalées sur simulations reçues ce mois-ci.' },
  { id: 'PARTICIPATION', short: 'Participation', phrase: 'de participation', help: 'Part des membres qui ont signalé un message ou suivi une formation ce mois-ci (ne pas cliquer ne suffit pas).' },
  { id: 'TRAINING_COMPLETION', short: 'Formations', phrase: 'de formations terminées', help: 'Formations terminées sur formations assignées ce mois-ci.' },
] as const;

/** The sentence the server will give the challenge (api/engine/team-challenges.ts), shown before it is created. */
export function challengePreview(groupName: string | null, metric: (typeof TEAM_METRICS)[number]['id'], target: number, currentMonth: boolean): string | null {
  if (!groupName) return null;
  const phrase = TEAM_METRICS.find((m) => m.id === metric)?.phrase ?? '';
  return `${groupName} : ${target} % ${phrase} ${currentMonth ? 'ce mois-ci' : 'sur le mois'}`;
}

// ---- suggestions --------------------------------------------------------------------------------------------------------------------------------

export type Suggestion = { id: 'join-ranking' | 'training' | 'team-challenge' | 'recap' | 'reports'; title: string; why: string; href: string | null; hrefLabel: string | null };

/**
 * A few deterministic suggestions, each with the figure that triggers it — no hidden scoring, nothing that points at a person.
 * Participation below the season's collective goal is the strongest signal; the others only appear when the data supports them.
 */
export function engagementSuggestions(input: {
  overview: On;
  goalPercent: number | null;
  individualRanking: boolean;
  hasTeamChallenge: boolean;
  eligibleTeams: number;
  recapSentOnce: boolean | null;
}): Suggestion[] {
  const { overview: o } = input;
  const out: Suggestion[] = [];
  const p = o.kpis.participation;
  if (p.value !== null && input.goalPercent !== null && p.value < input.goalPercent && o.period !== 'week') {
    out.push({ id: 'recap', title: 'Rappeler la Cyber League à vos équipes', why: `${p.participants} collaborateur${p.participants > 1 ? 's' : ''} sur ${p.population} (${p.value} %) ont agi sur la période, pour un objectif collectif de ${input.goalPercent} %. Le récap mensuel invite chacun à reprendre le jeu.`, href: '/gamification/recap', hrefLabel: 'Ouvrir le récap mensuel' });
  }
  const t = o.kpis.trainingCompletion;
  if (t.assigned >= 5 && t.value !== null && t.value < 50) {
    out.push({ id: 'training', title: 'Relancer les formations assignées', why: `${t.completed} formation${t.completed > 1 ? 's' : ''} terminée${t.completed > 1 ? 's' : ''} sur ${t.assigned} assignées sur la période (${t.value} %). Chaque cours terminé rapporte des points.`, href: '/formations/reports', hrefLabel: 'Voir le rapport de formation' });
  }
  if (!input.hasTeamChallenge && input.eligibleTeams > 0 && o.settings.leaderboardTeams) {
    out.push({ id: 'team-challenge', title: 'Lancer un défi d’équipe', why: `${input.eligibleTeams} équipe${input.eligibleTeams > 1 ? 's' : ''} ${input.eligibleTeams > 1 ? 'ont' : 'a'} la taille requise et aucun défi n’est en cours ce mois-ci. Un objectif commun rassemble sans classer personne.`, href: '#defis-equipe', hrefLabel: 'Créer un défi d’équipe' });
  }
  if (!o.settings.leaderboardIndividual && o.settings.recognition) {
    out.push({ id: 'join-ranking', title: 'Rappeler que la participation au classement est volontaire', why: 'Le classement individuel est désactivé : seul le podium des volontaires est affiché. Chaque collaborateur choisit lui-même de participer depuis sa page Cyber League.', href: null, hrefLabel: null });
  }
  if (input.recapSentOnce === false) {
    out.push({ id: 'recap', title: 'Envoyer un premier récap mensuel', why: 'Aucun récap n’a encore été envoyé : c’est le rendez-vous qui ramène chacun vers sa saison.', href: '/gamification/recap', hrefLabel: 'Ouvrir le récap mensuel' });
  }
  return out.filter((s, i, all) => all.findIndex((x) => x.id === s.id) === i).slice(0, 3);
}
