// The reading layer of « Résultats de simulation »: pure functions that turn the report overview into what the page shows. No React and no
// translated text — the components own the wording; this file owns the rules (what may be judged, compared or highlighted, and what may not).
//
// Nothing is invented here: the vigilance cutoffs, the sample policy and the score-change cutoff come from the server (`overview.constants`), the verdict,
// findings and actions from its rules engine (`overview.analysis`). What this file adds is only presentation logic, each rule written next to its code.
import { buildGroupViews, buildReactionRows, positiveFacts, reliabilityOf, splitFindings, wilsonInterval, type Finding, type GroupView, type PositiveFact, type ReactionRow, type ReportAction, type Reliability, type SamplePolicy, type Thresholds, type Tone } from '../components/campaign-report/report-model';
import type { PendingCampaign, ReportOverview } from './report-overview';

export type { Reliability, Tone };

// ---- the four indicators --------------------------------------------------------------------------------------------------------------------------

export type CardKey = 'score' | 'click' | 'submission' | 'report';

/**
 * - `unmeasured`: no campaign of the scope had a page to type on, so credentials cannot exist: « non mesurée », never 0 %.
 * - `none`: measured, nothing observed (a real 0 %).
 * - `within` / `beyond`: on the right / wrong side of the server's vigilance cutoff (for reports the cutoff is a minimum).
 * - `unjudged`: shown, not judged — sample too small, or the cutoffs are not available.
 */
export type CardState = 'unmeasured' | 'none' | 'within' | 'beyond' | 'unjudged';

/** Why a figure carries no evolution — the reader is told, instead of seeing an invented « stable ». */
export type DeltaMissing = 'no-previous' | 'selection' | 'sample' | 'base';

export type Delta = {
  /** Signed, in points (a rate's points of percentage, or score points). */
  points: number;
  direction: 'up' | 'down' | 'flat';
  /** `better` / `worse` only when the gap is significant; otherwise the page says « écart non significatif ». */
  verdict: 'better' | 'worse' | 'neutral';
  significant: boolean;
};

export type Card = {
  key: CardKey;
  /** Score: 0–100. Rates: [0, 1]. Null when unmeasured. */
  value: number | null;
  /** People-sends concerned and the base they are a share of (rates only). */
  count: number | null;
  base: number | null;
  state: CardState;
  tone: Tone;
  threshold: number | null;
  /** 'max': above the cutoff is worse (clicks, credentials) · 'min': below it is worse (reports) · null: the score has no cutoff. */
  direction: 'max' | 'min' | null;
  reliability: Reliability;
  interval: { low: number; high: number } | null;
  delta: Delta | null;
  /** The previous period's value when an evolution is drawn (same unit as `value`), else null. */
  previous: number | null;
  deltaMissing: DeltaMissing | null;
};

/** Which polarity makes a move « better »: fewer clicks and entries, more reports, a higher score. */
const HIGHER_IS_BETTER: Record<CardKey, boolean> = { score: true, click: false, submission: false, report: true };

type Comparable = { value: number; previous: number | null; delta: number | null };

function deltaOf(key: CardKey, kpi: Comparable, counts: { current: number; base: number } | null, previous: { sent: number | null }, thresholds: Thresholds | null, policy: SamplePolicy | null): { delta: Delta | null; missing: DeltaMissing | null } {
  if (kpi.previous === null || kpi.delta === null) return { delta: null, missing: 'no-previous' };
  // No judgement of a move on a sample that cannot be read: the figure moves by 10 points or more with a single reaction.
  if (!policy || previous.sent === null || reliabilityOf(previous.sent, policy) === 'insufficient') return { delta: null, missing: 'sample' };
  let points: number;
  let significant: boolean;
  if (key === 'score') {
    points = Math.round(kpi.delta);
    // The score-change cutoff is the server's (the one the campaign report uses against the previous campaign).
    significant = thresholds ? Math.abs(kpi.delta) >= thresholds.SCORE_CHANGE : false;
  } else {
    if (!counts) return { delta: null, missing: 'base' };
    points = Math.round(kpi.delta * 100);
    // A gap between two rates is significant when their 95 % intervals (Wilson) do not overlap: a stated, standard rule, no cutoff invented.
    const now = wilsonInterval(counts.current, counts.base);
    const before = wilsonInterval(Math.round(kpi.previous * previous.sent), previous.sent);
    significant = Boolean(now && before && (now.low > before.high || now.high < before.low));
  }
  const direction = points === 0 ? 'flat' : points > 0 ? 'up' : 'down';
  const verdict = !significant || direction === 'flat' ? 'neutral' : (direction === 'up') === HIGHER_IS_BETTER[key] ? 'better' : 'worse';
  return { delta: { points, direction, verdict, significant }, missing: null };
}

/**
 * Credentials typed, as a share of the sends that could produce them (campaigns with a page to type on). Null base = every send could.
 * With a smaller base the previous period is not comparable (its rate is over all its sends): no evolution is drawn.
 */
export function submissionBaseOf(overview: Pick<ReportOverview, 'counts' | 'submissionMeasurable'>): { base: number; narrowed: boolean } {
  const sent = overview.counts?.sent ?? 0;
  const base = overview.submissionMeasurable;
  if (base === null || base === undefined) return { base: sent, narrowed: false };
  return { base, narrowed: base < sent };
}

export function buildCards(overview: ReportOverview): Card[] {
  const thresholds = overview.constants?.thresholds ?? null;
  const policy = overview.constants?.samplePolicy ?? null;
  const counts = overview.counts ?? null;
  const sent = counts?.sent ?? overview.kpis.sent.value;
  const comparisonOn = overview.comparison?.available !== false;
  const previous = { sent: overview.kpis.sent.previous };
  const reliability: Reliability = policy ? reliabilityOf(sent, policy) : 'reliable';
  const judgeable = Boolean(thresholds && policy) && reliability !== 'insufficient';
  const missingFor = (): DeltaMissing => (overview.comparison?.reason === 'CAMPAIGN_SELECTION' ? 'selection' : 'no-previous');

  const withDelta = (key: CardKey, kpi: Comparable, c: { current: number; base: number } | null) => {
    if (!comparisonOn) return { delta: null, previous: null, deltaMissing: missingFor() };
    const r = deltaOf(key, kpi, c, previous, thresholds, policy);
    return { delta: r.delta, previous: r.delta ? kpi.previous : null, deltaMissing: r.missing };
  };

  const score: Card = {
    key: 'score', value: overview.kpis.awarenessScore.value, count: null, base: null, state: 'unjudged', tone: 'neutral', threshold: null, direction: null, reliability, interval: null,
    ...withDelta('score', overview.kpis.awarenessScore, null),
  };

  const rate = (key: 'click' | 'submission' | 'report', count: number, base: number, value: number, tone: (beyond: boolean, none: boolean) => Tone): Card => {
    const T = thresholds ? { click: thresholds.HIGH_CLICK_RATE, submission: thresholds.HIGH_SUBMISSION_RATE, report: thresholds.LOW_REPORT_RATE }[key] : null;
    const direction = key === 'report' ? 'min' : 'max';
    const beyond = judgeable && T !== null && (direction === 'max' ? value > T : value < T);
    const none = count === 0;
    const state: CardState = !judgeable ? 'unjudged' : beyond ? 'beyond' : none ? 'none' : 'within';
    const sameBase = key !== 'submission' || !submissionBaseOf(overview).narrowed;
    const compared = sameBase ? withDelta(key, overview.kpis[`${key}Rate` as const], { current: count, base }) : { delta: null, previous: null, deltaMissing: (comparisonOn ? 'base' : missingFor()) as DeltaMissing };
    return { key, value, count, base, state, tone: judgeable ? tone(beyond, none) : 'neutral', threshold: T, direction, reliability, interval: wilsonInterval(count, base), ...compared };
  };

  const click = rate('click', counts?.clicked ?? Math.round(overview.kpis.clickRate.value * sent), sent, overview.kpis.clickRate.value, (beyond) => (beyond ? 'watch' : 'good'));
  const reported = rate('report', counts?.reported ?? Math.round(overview.kpis.reportRate.value * sent), sent, overview.kpis.reportRate.value, (beyond) => (beyond ? 'watch' : 'good'));

  const { base, narrowed } = submissionBaseOf(overview);
  const submitted = counts?.submitted ?? Math.round(overview.kpis.submissionRate.value * sent);
  const measurable = overview.submissionMeasurable === undefined || overview.submissionMeasurable === null ? true : overview.submissionMeasurable > 0;
  const submission: Card = !measurable
    ? { key: 'submission', value: null, count: null, base: 0, state: 'unmeasured', tone: 'neutral', threshold: thresholds?.HIGH_SUBMISSION_RATE ?? null, direction: 'max', reliability, interval: null, delta: null, previous: null, deltaMissing: null }
    : rate('submission', submitted, base, narrowed ? submitted / base : overview.kpis.submissionRate.value,
      // Any credential typed deserves attention, even under the cutoff; over it, it is the one genuinely worrying signal of a simulation.
      (beyond, none) => (none ? 'good' : beyond ? 'alert' : 'watch'));

  return [score, click, submission, reported];
}

/** The detected opens: secondary and under-measured (image blocking, mail proxies). Never judged, never in a verdict. */
export function opensOf(overview: ReportOverview): { rate: number; detected: number | null } {
  return { rate: overview.kpis.openRate.value, detected: overview.counts?.openedDetected ?? null };
}

// ---- the headline ---------------------------------------------------------------------------------------------------------------------------------

export type Hero = { kind: 'good' | 'watch' | 'alert' | 'indicative'; tone: Tone; points: number };

/**
 * Follows the engine's verdict (the one the PDF carries). Red only when the most serious signal of a simulation — credentials typed above the
 * cutoff — is present, so red keeps its meaning. Without analysis (a scope with no usable send) the reading is « indicative ».
 */
export function heroOf(analysis: ReportOverview['analysis'], cards: Card[]): Hero {
  if (!analysis || analysis.verdict.reliability === 'insufficient') return { kind: 'indicative', tone: 'neutral', points: analysis ? keyAttention(analysis.findings).length : 0 };
  const points = keyAttention(analysis.findings).length;
  if (analysis.verdict.tone === 'positive') return { kind: 'good', tone: 'good', points };
  const credentialsOver = cards.find((c) => c.key === 'submission')?.state === 'beyond';
  return credentialsOver ? { kind: 'alert', tone: 'alert', points } : { kind: 'watch', tone: 'watch', points };
}

const keyAttention = (findings: Finding[]) => findings.filter((f) => f.tone === 'attention' && f.key);

export type TakeAways = { vigilance: Finding[]; strengths: Finding[]; facts: PositiveFact[] };

/**
 * « Ce qu'il faut retenir »: at most three points of vigilance (the engine's own key findings, heaviest first — none is added to fill a quota) and what
 * works. The sample-size finding is a caveat shown elsewhere, not a vigilance point.
 */
export function takeAways(overview: ReportOverview, max = 3): TakeAways {
  const analysis = overview.analysis;
  if (!analysis) return { vigilance: [], strengths: [], facts: [] };
  const { positives, vigilance } = splitFindings(analysis.findings.filter((f) => f.id !== 'sample'));
  const keyFirst = [...vigilance].sort((a, b) => Number(b.key) - Number(a.key) || b.weight - a.weight);
  const policy = overview.constants?.samplePolicy;
  const facts = policy && overview.counts
    ? positiveFacts({ kpis: { sent: overview.counts.sent, submittedUnique: overview.counts.submitted }, submissionMeasurable: overview.submissionMeasurable }, analysis.reactions, policy)
    : [];
  return { vigilance: keyFirst.slice(0, max), strengths: positives.slice(0, 2), facts: facts.slice(0, 2) };
}

// ---- behaviours -----------------------------------------------------------------------------------------------------------------------------------

/** The four readable groups of the engine's exclusive partition (every send counted once, the most advanced reaction). Null without it. */
export function behaviourRows(overview: ReportOverview): ReactionRow[] | null {
  const partition = overview.analysis?.reactions;
  return partition && partition.total > 0 ? buildReactionRows(partition) : null;
}

// ---- time evolution -------------------------------------------------------------------------------------------------------------------------------

export type TrendPoint = { date: string; sent: number | null; click: number; submission: number; report: number; thin: boolean };

/** One point per send day. A day with fewer sends than the sample policy's floor is « thin »: drawn, hollow, and never read as a trend. */
export function trendPoints(trend: ReportOverview['trend'], policy: SamplePolicy | null): TrendPoint[] {
  return trend.map((d) => ({
    date: d.date, sent: d.sent ?? null, click: d.clickRate, submission: d.submissionRate, report: d.reportRate,
    thin: policy !== null && d.sent !== undefined && d.sent < policy.insufficientBelow,
  }));
}

/** A fixed scale from zero up to the next round figure above the data (never a truncated axis): 8 % → 10 %, 31 % → 40 %. */
export function niceMax(values: number[]): number {
  const top = Math.max(0, ...values);
  const steps = [0.05, 0.1, 0.2, 0.25, 0.4, 0.5, 0.75, 1];
  return steps.find((s) => s >= top) ?? 1;
}

export type TrendReading = { kind: 'empty' } | { kind: 'single'; point: TrendPoint } | { kind: 'series'; points: TrendPoint[]; thinDays: number; readable: boolean };

/** Fewer than two send days draws nothing; a series whose days are all thin is drawn but flagged as not readable as a trend. */
export function trendReading(points: TrendPoint[]): TrendReading {
  if (points.length === 0) return { kind: 'empty' };
  if (points.length === 1) return { kind: 'single', point: points[0] };
  const thinDays = points.filter((p) => p.thin).length;
  return { kind: 'series', points, thinDays, readable: points.length - thinDays >= 2 };
}

// ---- campaigns ------------------------------------------------------------------------------------------------------------------------------------

export type CampaignRow = {
  id: string; name: string; status: string; date: string | null;
  score: number; sent: number; clickRate: number; submissionRate: number | null; reportRate: number;
  reliability: Reliability; difficulty: string | null; scenario: string | null;
  /** Still inside its observation window (or still sending): its figures can move. */
  provisional: boolean;
  flag: 'best' | 'worst' | null;
};

/**
 * One row per campaign of the scope. Best / worst are highlighted only among campaigns that can be compared — a readable sample, final results — and
 * only when there are at least three of them and their scores differ by at least the server's score-change cutoff: otherwise there is nothing to rank.
 */
export function campaignRows(overview: ReportOverview): CampaignRow[] {
  const policy = overview.constants?.samplePolicy ?? null;
  const cutoff = overview.constants?.thresholds.SCORE_CHANGE ?? null;
  const provisional = new Set((overview.measurement?.provisional ?? []).map((p) => p.campaignId));
  const rows: CampaignRow[] = overview.campaigns.map((c) => {
    const sent = c.kpis.sent ?? c.kpis.targeted;
    return {
      id: c.campaignId, name: c.name, status: c.status, date: c.completedAt ?? c.startedAt ?? null,
      score: c.kpis.awarenessScore, sent, clickRate: c.kpis.clickRate,
      submissionRate: c.hasLandingPage === false ? null : c.kpis.submissionRate, reportRate: c.kpis.reportRate,
      reliability: policy ? reliabilityOf(sent, policy) : 'reliable',
      difficulty: c.scenario?.difficulty ?? null, scenario: c.scenario?.name ?? null,
      provisional: provisional.has(c.campaignId), flag: null,
    };
  });
  const comparable = rows.filter((r) => r.sent > 0 && r.reliability !== 'insufficient' && !r.provisional);
  if (comparable.length >= 3 && cutoff !== null) {
    const best = comparable.reduce((a, b) => (b.score > a.score ? b : a));
    const worst = comparable.reduce((a, b) => (b.score < a.score ? b : a));
    if (best.score - worst.score >= cutoff) { best.flag = 'best'; worst.flag = 'worst'; }
  }
  return rows;
}

export type CampaignSort = 'attention' | 'recent' | 'clicks';

/** `attention`: lowest score first (what to look at first); `recent`: latest first; `clicks`: highest click rate first. Stable on the name. */
export function sortCampaigns(rows: CampaignRow[], mode: CampaignSort): CampaignRow[] {
  const byName = (a: CampaignRow, b: CampaignRow) => a.name.localeCompare(b.name);
  const sorted = [...rows];
  if (mode === 'attention') sorted.sort((a, b) => a.score - b.score || byName(a, b));
  else if (mode === 'clicks') sorted.sort((a, b) => b.clickRate - a.clickRate || byName(a, b));
  else sorted.sort((a, b) => (b.date ?? '').localeCompare(a.date ?? '') || byName(a, b));
  return sorted;
}

// ---- population -----------------------------------------------------------------------------------------------------------------------------------

export type PopulationReading =
  | { kind: 'blanked' }
  | { kind: 'group-filter'; groupName: string | null }
  | { kind: 'none'; minGroupSize: number }
  | { kind: 'groups'; rows: GroupView[]; minGroupSize: number; clickRate: number };

/**
 * Groups appear only when the server returned them (it applies the confidentiality threshold: smaller groups are never sent). With a group filter the
 * whole report already is that group; blanked scopes show nothing.
 */
export function populationReading(overview: ReportOverview): PopulationReading {
  if (overview.privacy?.suppressedGroup) return { kind: 'blanked' };
  if (overview.filters?.groupId) return { kind: 'group-filter', groupName: overview.groupName ?? null };
  const minGroupSize = overview.privacy?.minGroupSize ?? 5;
  if (overview.population.length === 0) return { kind: 'none', minGroupSize };
  const thresholds = overview.constants?.thresholds;
  const policy = overview.constants?.samplePolicy;
  const rows = thresholds && policy
    ? buildGroupViews(overview.population.map((g) => ({ ...g, people: g.people ?? g.sent })), overview.kpis.clickRate.value, thresholds, policy)
    : overview.population.map((g) => ({ ...g, people: g.people ?? g.sent, deltaPoints: Math.round((g.clickRate - overview.kpis.clickRate.value) * 100), notable: false, reliability: 'reliable' as Reliability })).sort((a, b) => b.clickRate - a.clickRate);
  return { kind: 'groups', rows, minGroupSize, clickRate: overview.kpis.clickRate.value };
}

// ---- recommendations ------------------------------------------------------------------------------------------------------------------------------

export type Urgency = 'urgent' | 'important' | 'preventive';

/**
 * How pressing an action is, by what triggers it — a presentation of the engine's ids, not a new score:
 * credentials typed → urgent (the most serious signal) · clicks, weak groups, missing training → important · low reporting, late training → preventive.
 */
export const URGENCY: Record<string, Urgency> = { credentials: 'urgent', click: 'important', groups: 'important', 'training-assign': 'important', report: 'preventive', 'training-complete': 'preventive' };
const URGENCY_ORDER: Record<Urgency, number> = { urgent: 0, important: 1, preventive: 2 };

/** The existing page an action leads to (null: nothing to open). The page checks the member's rights before showing the link. */
export const ACTION_DESTINATION: Record<string, { href: string; label: 'people' | 'groups' | 'training' | 'training-follow-up' | 'report-button' } | null> = {
  credentials: { href: '/risk/employees', label: 'people' },
  click: { href: '/risk/employees', label: 'people' },
  groups: { href: '/risk/groups', label: 'groups' },
  'training-assign': { href: '/formations', label: 'training' },
  'training-complete': { href: '/formations/reports', label: 'training-follow-up' },
  report: { href: '/settings/report-button', label: 'report-button' },
};

export type ActionView = ReportAction & { urgency: Urgency; destination: (typeof ACTION_DESTINATION)[string] };

export function actionViews(analysis: ReportOverview['analysis']): ActionView[] {
  if (!analysis) return [];
  return analysis.actions
    .map((a) => ({ ...a, urgency: URGENCY[a.id] ?? 'important', destination: ACTION_DESTINATION[a.id] ?? null }))
    .sort((a, b) => URGENCY_ORDER[a.urgency] - URGENCY_ORDER[b.urgency] || a.priority - b.priority);
}

// ---- measurement ----------------------------------------------------------------------------------------------------------------------------------

export type MeasuredCampaign = PendingCampaign & { stage: 'sending' | 'observing' };

export type MeasurementReading = {
  mode: 'final' | 'all';
  observationDays: number;
  /** `final` mode: campaigns kept OUT of every figure until their results are final. */
  pending: MeasuredCampaign[];
  /** `all` mode: campaigns INSIDE the figures whose results can still move. */
  provisional: MeasuredCampaign[];
};

const stageOf = (p: PendingCampaign): MeasuredCampaign['stage'] => (p.measuredAt ? 'observing' : 'sending');

export function measurementReading(overview: ReportOverview): MeasurementReading | null {
  const m = overview.measurement;
  if (!m) return null;
  return { mode: m.mode, observationDays: m.observationDays, pending: m.pending.map((p) => ({ ...p, stage: stageOf(p) })), provisional: (m.provisional ?? []).map((p) => ({ ...p, stage: stageOf(p) })) };
}

// ---- active filters -------------------------------------------------------------------------------------------------------------------------------

export type ActiveFilter = { id: 'status' | 'group' | 'campaign'; value: string };

/** The filters that narrow the report beyond its period, in the order they are shown as removable chips. */
export function activeFilters(f: { status: string; groupId: string; campaignId: string }): ActiveFilter[] {
  const out: ActiveFilter[] = [];
  if (f.campaignId) out.push({ id: 'campaign', value: f.campaignId });
  if (f.status) out.push({ id: 'status', value: f.status });
  if (f.groupId) out.push({ id: 'group', value: f.groupId });
  return out;
}

/** A filter on a campaign or a status asks about those campaigns as they stand: the server then counts the ones still being measured. */
export const countsProvisional = (f: { status: string; campaignId: string }) => Boolean(f.status || f.campaignId);
