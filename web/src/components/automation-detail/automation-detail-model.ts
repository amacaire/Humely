// What the automation detail page says, as pure functions: which state a figure is in, whether two campaigns may be compared, how a decision of the engine reads in words,
// what a history line shows. No React here — and nothing is computed that the data does not contain: a rate comes from a campaign, a decision from the engine's own reason code.

export type Level = 'EASY' | 'MEDIUM' | 'HARD' | 'EXPERT';
export const LEVELS: Level[] = ['EASY', 'MEDIUM', 'HARD', 'EXPERT'];
export const LEVEL_LABEL: Record<Level, string> = { EASY: 'Facile', MEDIUM: 'Moyenne', HARD: 'Difficile', EXPERT: 'Expert' };
export const isLevel = (value: string | null | undefined): value is Level => LEVELS.includes(value as Level);
export const levelLabel = (value: string | null | undefined) => (isLevel(value) ? LEVEL_LABEL[value] : value ?? '—');

/**
 * The adjustment rules, as the engine applies them (api/src/awareness-programs/program-decision.service.ts and api/src/reports/thresholds.ts). Mirrored here only to word them:
 * the page never decides anything with these numbers, it reads the engine's own `reasonCode`. If the engine changes, the wording changes with it (test below pins the numbers).
 */
export const ENGINE = { minSample: 5, highClick: 0.25, veryHighClick: 0.4, lowReport: 0.15, improvementWindow: 3, improvementMinDrop: 0.05 } as const;
/** Below this many recipients a rate is shown with a warning, and two campaigns are not compared (the reports' own sample policy, api/src/reports/reliability.ts). */
export const READABLE_FROM = 10;

/** "21 %" with a non-breaking space: a figure never wraps away from its sign. */
export const pct = (rate: number) => `${Math.round(rate * 100)}\u00a0%`;
export const plural = (n: number, one: string, many: string) => `${n} ${n > 1 ? many : one}`;

// ---- campaigns ------------------------------------------------------------------------------------------------------------------------------------

/** One campaign of the automation, as GET /awareness-programs/:id/analytics returns it (the fields this page reads). */
export type CampaignPoint = {
  campaignId: string;
  name: string;
  status: string;
  startedAt: string | null;
  completedAt: string | null;
  scenario?: { name: string; category: string; difficulty: string } | null;
  kpis: { sent: number; clickRate: number; reportRate: number; clickedUnique?: number; reportedUnique?: number };
};

/** The finished campaigns, oldest first — the only ones whose figures are final. */
export function finishedCampaigns(points: CampaignPoint[]): CampaignPoint[] {
  return points
    .filter((c) => c.status === 'COMPLETED')
    .sort((a, b) => new Date(a.completedAt ?? 0).getTime() - new Date(b.completedAt ?? 0).getTime());
}

/** A campaign is named by the day it was sent — the day its line shows in the history — not the day its observation window closed. */
export const sentOn = (c: Pick<CampaignPoint, 'startedAt' | 'completedAt'>): string => c.startedAt ?? c.completedAt ?? '';

export const IN_FLIGHT_CAMPAIGN = ['SCHEDULED', 'QUEUED', 'RUNNING', 'PAUSED'];

export type FigureKind = 'click' | 'report';

/**
 * What one indicator of one campaign can honestly say:
 * - `none`: no finished campaign to read from;
 * - `unmeasured`: the campaign finished but no e-mail was delivered, so there is nothing to divide (a rate of "0 %" would be a lie);
 * - `value`: a measure — a real 0 % included (nobody clicked among `sent` people), with `small` when too few people received it to conclude.
 */
export type Figure =
  | { state: 'none' }
  | { state: 'unmeasured' }
  | { state: 'value'; rate: number; people: number; sent: number; small: boolean };

export function figureOf(campaign: CampaignPoint | undefined, kind: FigureKind): Figure {
  if (!campaign) return { state: 'none' };
  const { sent } = campaign.kpis;
  if (!Number.isFinite(sent) || sent <= 0) return { state: 'unmeasured' };
  const rate = kind === 'click' ? campaign.kpis.clickRate : campaign.kpis.reportRate;
  const counted = kind === 'click' ? campaign.kpis.clickedUnique : campaign.kpis.reportedUnique;
  return { state: 'value', rate, sent, people: typeof counted === 'number' ? counted : Math.round(rate * sent), small: sent < READABLE_FROM };
}

export type Comparison =
  | { kind: 'first' }
  | { kind: 'too-small' }
  | { kind: 'same'; previousRate: number }
  | { kind: 'up' | 'down'; points: number; previousRate: number };

/**
 * Latest against the campaign before it — only when both rest on enough people. "Points" are the difference of the two rounded figures shown on the page, so what is
 * written always adds up with what is displayed. Nothing is said about a direction being good or bad here: that is the reader's (see `toneOfChange`).
 */
export function compareWithPrevious(latest: CampaignPoint | undefined, previous: CampaignPoint | undefined, kind: FigureKind): Comparison | null {
  if (!latest) return null;
  if (!previous) return { kind: 'first' };
  const a = figureOf(latest, kind);
  const b = figureOf(previous, kind);
  if (a.state !== 'value' || b.state !== 'value' || a.small || b.small) return { kind: 'too-small' };
  const points = Math.round(a.rate * 100) - Math.round(b.rate * 100);
  if (points === 0) return { kind: 'same', previousRate: b.rate };
  return { kind: points > 0 ? 'up' : 'down', points: Math.abs(points), previousRate: b.rate };
}

/** A fall in clicks is good news, a rise in reports is good news — and the other way round. */
export const toneOfChange = (kind: FigureKind, direction: 'up' | 'down'): 'good' | 'watch' => ((kind === 'click') === (direction === 'down') ? 'good' : 'watch');

// ---- progression ----------------------------------------------------------------------------------------------------------------------------------

/** The curve only exists from this many measured campaigns: two points are a comparison, not a trend. */
export const CHART_FROM = 3;

export type Progress =
  | { kind: 'empty' }
  | { kind: 'few'; campaigns: CampaignPoint[] }
  | { kind: 'chart'; campaigns: CampaignPoint[]; smallCount: number; clickChange: { from: number; to: number } | null; reportChange: { from: number; to: number } | null };

/** Campaigns that were actually measured (someone received them) decide what the progression can show. */
export function progressOf(finished: CampaignPoint[]): Progress {
  const measured = finished.filter((c) => c.kpis.sent > 0);
  if (measured.length === 0) return { kind: 'empty' };
  if (measured.length < CHART_FROM) return { kind: 'few', campaigns: measured };
  const first = measured[0];
  const last = measured[measured.length - 1];
  const solid = first.kpis.sent >= READABLE_FROM && last.kpis.sent >= READABLE_FROM;
  return {
    kind: 'chart',
    campaigns: measured,
    smallCount: measured.filter((c) => c.kpis.sent < READABLE_FROM).length,
    clickChange: solid ? { from: first.kpis.clickRate, to: last.kpis.clickRate } : null,
    reportChange: solid ? { from: first.kpis.reportRate, to: last.kpis.reportRate } : null,
  };
}

// ---- decisions ------------------------------------------------------------------------------------------------------------------------------------

export type DecisionMove = 'start' | 'raise' | 'lower' | 'keep';

export function moveOf(current: string | null | undefined, next: string | null | undefined, reasonCode?: string): DecisionMove {
  if (reasonCode === 'INITIAL_CALIBRATION') return 'start';
  if (!isLevel(current) || !isLevel(next)) return 'keep';
  const delta = LEVELS.indexOf(next) - LEVELS.indexOf(current);
  return delta > 0 ? 'raise' : delta < 0 ? 'lower' : 'keep';
}

export type Explanation = { observed: string; decision: string; why: string };

/**
 * A decision of the engine in three sentences: what it saw, what it decided, why. The words follow the engine's real `reasonCode`; the figures come from the last finished
 * campaign. An unknown code returns null — the caller then shows the engine's own sentence as it is, rather than a guess.
 * `automatic` only changes the verb: in manual mode the engine proposes, the person decides to send.
 */
export function explainDecision(input: { reasonCode: string | null | undefined; current: string | null | undefined; next: string | null | undefined; latest: CampaignPoint | undefined; automatic: boolean }): Explanation | null {
  const { reasonCode, latest } = input;
  if (!reasonCode) return null;
  const move = moveOf(input.current, input.next, reasonCode);
  const nextLabel = levelLabel(input.next);
  const sent = latest?.kpis.sent ?? 0;
  const click = latest ? pct(latest.kpis.clickRate) : null;
  const report = latest ? pct(latest.kpis.reportRate) : null;
  const decide = (done: string) => (input.automatic ? done : `Humely proposera : ${done.charAt(0).toLowerCase()}${done.slice(1)}`);
  const level =
    move === 'raise' ? `Niveau relevé à « ${nextLabel} ».`
    : move === 'lower' ? `Niveau abaissé à « ${nextLabel} ».`
    : move === 'start' ? `Démarrage au niveau « ${nextLabel} ».`
    : `Niveau « ${nextLabel} » maintenu.`;
  // A "lower" decision at the lowest level changes nothing: say so inside the sentence.
  const levelOrLowest = move === 'keep' && input.next === 'EASY' ? 'Niveau « Facile » maintenu (c’est déjà le niveau le plus accessible).' : level;

  switch (reasonCode) {
    case 'INITIAL_CALIBRATION':
      return { observed: 'Aucune campagne mesurée pour l’instant.', decision: decide(level), why: 'Il faut une première mesure avant d’ajuster quoi que ce soit : l’automatisation démarre au niveau le plus accessible.' };
    case 'INSUFFICIENT_SAMPLE':
      return {
        observed: sent > 0 ? `La dernière campagne n’a touché que ${plural(sent, 'destinataire', 'destinataires')}.` : 'La dernière campagne a touché trop peu de destinataires.',
        decision: decide(level),
        why: `En dessous de ${ENGINE.minSample} destinataires, un taux de clic ne dit rien de fiable : Humely n’ajuste pas la difficulté sur un échantillon aussi faible.`,
      };
    case 'VERY_HIGH_CLICK_RATE':
      return { observed: click ? `${click} des destinataires ont cliqué à la dernière campagne : c’est très élevé (à partir de ${pct(ENGINE.veryHighClick)}).` : 'Le taux de clic de la dernière campagne est très élevé.', decision: decide(levelOrLowest), why: 'Une simulation plus accessible, une formation renforcée et un scénario différent pour le retest aident d’abord à progresser.' };
    case 'HIGH_CLICK_RATE':
      return { observed: click ? `${click} de clics à la dernière campagne, au-dessus de l’objectif de ${pct(ENGINE.highClick)}.` : `Le taux de clic reste au-dessus de l’objectif de ${pct(ENGINE.highClick)}.`, decision: decide(level), why: 'Tant que l’objectif n’est pas atteint, on ne durcit pas : une formation ciblée est recommandée, puis un retest.' };
    case 'TRAINING_NOT_COMPLETED':
      return { observed: click ? `${click} de clics à la dernière campagne, et moins de la moitié des personnes concernées ont terminé la formation associée.` : 'Moins de la moitié des personnes concernées ont terminé la formation associée.', decision: decide(levelOrLowest), why: 'Avant de conclure sur la difficulté, il faut que la formation proposée soit suivie : c’est la priorité.' };
    case 'PERSISTENT_DIFFICULTY_DESPITE_TRAINING':
      return { observed: 'Le taux de clic reste élevé sur les deux dernières campagnes, alors que la formation a bien été suivie.', decision: decide(levelOrLowest), why: 'Répéter la même formation aurait peu d’effet : Humely recommande un autre angle, avec un retest pour vérifier.' };
    case 'STRONG_IMPROVEMENT':
      return { observed: `Le taux de clic baisse de campagne en campagne depuis ${ENGINE.improvementWindow} campagnes.`, decision: decide(level), why: 'Les résultats progressent : une simulation un peu plus difficile entretient cette progression.' };
    case 'LOW_REPORT_RATE':
      return { observed: report ? `Seulement ${report} des destinataires ont signalé le message (objectif : au moins ${pct(ENGINE.lowReport)}).` : 'Le taux de signalement reste faible.', decision: decide(level), why: 'Le réflexe de signalement est à renforcer avant de durcir : un rappel est intégré à la formation associée.' };
    case 'STABLE_PERFORMANCE':
      return { observed: 'Les résultats sont stables et dans les objectifs.', decision: decide(level), why: 'Rien à corriger : la cadence et la difficulté actuelles sont reconduites.' };
    default:
      return null;
  }
}

// ---- history --------------------------------------------------------------------------------------------------------------------------------------

export type RunLike = {
  id: string;
  status: 'PENDING' | 'PLANNED' | 'RUNNING' | 'COMPLETED' | 'SKIPPED' | 'FAILED' | 'CANCELLED';
  scheduledAt: string;
  campaignId: string | null;
  targetCount: number;
  decisionContext: { difficulty?: string; reason?: string; scenarioName?: string };
  errorMessage: string | null;
  resultSummary?: { repeats?: number } | null;
};

/** The words and the tone of a history line — a state of the run, refined by the state of its campaign. Only states the system really has. */
export type RunState = 'finished' | 'running' | 'proposal' | 'failed' | 'skipped' | 'cancelled' | 'empty';

export type RunLine = {
  state: RunState;
  label: string;
  scenario: string | null;
  difficulty: string | null;
  /** The measure to show: only for a finished campaign. */
  result: { clickRate: number; sent: number; small: boolean } | null;
  /** A short sentence under the line: why it did not run, what failed, what the result lacks. */
  note: string | null;
  campaignId: string | null;
};

export function runLine(run: RunLike, campaign: CampaignPoint | undefined): RunLine {
  const scenario = campaign?.scenario?.name ?? run.decisionContext.scenarioName ?? null;
  const difficulty = campaign?.scenario?.difficulty ?? run.decisionContext.difficulty ?? null;
  const base = { scenario, difficulty, result: null, note: null, campaignId: run.campaignId };
  const repeats = run.resultSummary?.repeats ?? 1;

  if (run.status === 'PLANNED') return { ...base, state: 'proposal', label: 'Proposition en attente', note: 'Rien n’est envoyé tant que vous ne l’avez pas approuvée.' };
  if (run.status === 'FAILED') return { ...base, state: 'failed', label: 'Échec', note: run.errorMessage ?? 'L’exécution a échoué.' };
  if (run.status === 'SKIPPED') return { ...base, state: 'skipped', label: 'Ignorée', note: run.decisionContext.reason ? `${run.decisionContext.reason}${repeats > 1 ? ` (constaté ${repeats} fois)` : ''}` : null };
  if (run.status === 'CANCELLED') return { ...base, state: 'cancelled', label: 'Annulée', note: run.decisionContext.reason ?? null };
  if (run.status === 'PENDING' || run.status === 'RUNNING') return { ...base, state: 'running', label: 'En préparation', note: null };

  // COMPLETED: the run went through — what the campaign it started says is the campaign's own state.
  if (!campaign) return { ...base, state: 'empty', label: 'Terminée', note: 'Les résultats de cette campagne ne sont plus disponibles.' };
  if (IN_FLIGHT_CAMPAIGN.includes(campaign.status)) return { ...base, state: 'running', label: 'Campagne en cours', note: 'Les résultats seront comptés à la clôture de la campagne.' };
  if (campaign.status === 'FAILED') return { ...base, state: 'failed', label: 'Échec', note: 'La campagne n’a pas pu aboutir.' };
  if (campaign.status === 'CANCELLED') return { ...base, state: 'cancelled', label: 'Annulée', note: null };
  if (campaign.status !== 'COMPLETED') return { ...base, state: 'empty', label: 'Brouillon', note: null };
  if (campaign.kpis.sent <= 0) return { ...base, state: 'finished', label: 'Terminée', note: 'Aucun e-mail n’a été remis : rien n’a pu être mesuré.' };
  return { ...base, state: 'finished', label: 'Terminée', result: { clickRate: campaign.kpis.clickRate, sent: campaign.kpis.sent, small: campaign.kpis.sent < READABLE_FROM } };
}

// ---- dates ----------------------------------------------------------------------------------------------------------------------------------------

/** A date in the zone the automation sends in, in the pieces the page lays out (the reader's own zone would move the day). */
export function dateParts(iso: string, timeZone: string, locale = 'fr-FR') {
  const d = new Date(iso);
  const part = (options: Intl.DateTimeFormatOptions) => new Intl.DateTimeFormat(locale, { timeZone, ...options }).format(d);
  return {
    weekday: part({ weekday: 'long' }),
    day: part({ day: 'numeric' }),
    month: part({ month: 'short' }).replace('.', ''),
    year: part({ year: 'numeric' }),
    time: part({ hour: '2-digit', minute: '2-digit' }),
    short: part({ day: 'numeric', month: 'short', year: 'numeric' }),
    long: part({ weekday: 'long', day: 'numeric', month: 'long', year: 'numeric' }),
  };
}
