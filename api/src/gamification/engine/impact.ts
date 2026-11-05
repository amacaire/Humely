import { DIFFICULTY_RANK, type Difficulty } from './types';

/**
 * "Impact de la Cyber League" — the buyer's question: since the League was launched, do people report more, and faster?
 * Two windows of the SAME length on each side of the launch date, on the simulations actually sent in each, with the same
 * 7-day observation window for both (a report or a click counts only within 7 days of the sending), so neither side is
 * advantaged by having had more time. Pure and deterministic. A before/after comparison is not a proof of causality — the
 * response says so, and flags what can bias it (scenario difficulty, too few simulations).
 */
export const IMPACT_V1 = {
  observationDays: 7,
  maxWindowDays: 90,
  /** Below this, no comparison at all. */
  minWindowDays: 14,
  /** Below this the comparison is shown, flagged "provisoire". */
  stableWindowDays: 30,
  /** Simulations sent per window below which a rate means little. */
  minSentPerWindow: 20,
  /** Mean difficulty (EASY=1 … EXPERT=4) gap above which the two windows are not comparable as such. */
  comparableDifficultyGap: 0.5,
} as const;

const DAY_MS = 86_400_000;

export interface ImpactExposure {
  sentAt: Date;
  reportedAt: Date | null;
  /** First click / visit / form, if any. */
  failedAt: Date | null;
  difficulty: Difficulty;
}

export interface ImpactWindowStats {
  from: string;
  to: string;
  sent: number;
  reported: number;
  /** Share reported within the observation window, in % (one decimal); null when nothing was sent. */
  reportRate: number | null;
  /** Median time between sending and the report, in minutes; null without any report. */
  medianReportMinutes: number | null;
  clickRate: number | null;
  /** 1 (easy) to 4 (expert); null when nothing was sent. */
  meanDifficulty: number | null;
  realReports: number;
}

export type ImpactStatus = 'NO_LAUNCH_DATE' | 'TOO_EARLY' | 'NO_BEFORE_DATA' | 'INSUFFICIENT_DATA' | 'READY';

export interface LeagueImpact {
  status: ImpactStatus;
  launchAt: string | null;
  windowDays: number;
  provisional: boolean;
  /** First day a comparison becomes available (TOO_EARLY only). */
  availableOn: string | null;
  before: ImpactWindowStats | null;
  after: ImpactWindowStats | null;
  /** after − before: points of % for the rates, minutes for the delay (negative = faster). */
  delta: { reportRate: number | null; medianReportMinutes: number | null; clickRate: number | null; realReports: number | null } | null;
  comparableDifficulty: boolean | null;
  config: { observationDays: number; minSentPerWindow: number; maxWindowDays: number };
}

const round1 = (v: number) => Math.round(v * 10) / 10;

export function median(values: number[]): number | null {
  if (values.length === 0) return null;
  const sorted = [...values].sort((a, b) => a - b);
  const mid = Math.floor(sorted.length / 2);
  return sorted.length % 2 ? sorted[mid] : (sorted[mid - 1] + sorted[mid]) / 2;
}

export function windowStats(exposures: ImpactExposure[], realReports: Date[], from: Date, to: Date): ImpactWindowStats {
  const obs = IMPACT_V1.observationDays * DAY_MS;
  const inWindow = exposures.filter((e) => e.sentAt >= from && e.sentAt < to);
  const within = (at: Date | null, sent: Date) => at !== null && at.getTime() >= sent.getTime() && at.getTime() - sent.getTime() <= obs;
  const reported = inWindow.filter((e) => within(e.reportedAt, e.sentAt));
  const failed = inWindow.filter((e) => within(e.failedAt, e.sentAt));
  const sent = inWindow.length;
  const delays = reported.map((e) => (e.reportedAt!.getTime() - e.sentAt.getTime()) / 60_000);
  const med = median(delays);
  return {
    from: from.toISOString(),
    to: to.toISOString(),
    sent,
    reported: reported.length,
    reportRate: sent > 0 ? round1((reported.length / sent) * 100) : null,
    medianReportMinutes: med === null ? null : Math.round(med),
    clickRate: sent > 0 ? round1((failed.length / sent) * 100) : null,
    meanDifficulty: sent > 0 ? Math.round((inWindow.reduce((s, e) => s + DIFFICULTY_RANK[e.difficulty], 0) / sent) * 100) / 100 : null,
    realReports: realReports.filter((d) => d >= from && d < to).length,
  };
}

const diff = (a: number | null, b: number | null) => (a === null || b === null ? null : round1(a - b));

/** The two windows end where the observation of the most recent sending is complete: `now − observationDays`. */
export function computeLeagueImpact(input: { launchAt: Date | null; now: Date; exposures: ImpactExposure[]; realReports: Date[] }): LeagueImpact {
  const cfg = IMPACT_V1;
  const config = { observationDays: cfg.observationDays, minSentPerWindow: cfg.minSentPerWindow, maxWindowDays: cfg.maxWindowDays };
  const empty = { windowDays: 0, provisional: false, availableOn: null, before: null, after: null, delta: null, comparableDifficulty: null, config };
  if (!input.launchAt) return { status: 'NO_LAUNCH_DATE', launchAt: null, ...empty };
  const launch = input.launchAt;
  const observedUntil = input.now.getTime() - cfg.observationDays * DAY_MS;
  const days = Math.min(cfg.maxWindowDays, Math.floor((observedUntil - launch.getTime()) / DAY_MS));
  if (days < cfg.minWindowDays) {
    return { status: 'TOO_EARLY', launchAt: launch.toISOString(), ...empty, availableOn: new Date(launch.getTime() + (cfg.minWindowDays + cfg.observationDays) * DAY_MS).toISOString() };
  }
  const span = days * DAY_MS;
  const before = windowStats(input.exposures, input.realReports, new Date(launch.getTime() - span), launch);
  const after = windowStats(input.exposures, input.realReports, launch, new Date(launch.getTime() + span));
  const base = { launchAt: launch.toISOString(), windowDays: days, provisional: days < cfg.stableWindowDays, availableOn: null, before, after, config };
  const comparableDifficulty = before.meanDifficulty === null || after.meanDifficulty === null ? null : Math.abs(before.meanDifficulty - after.meanDifficulty) <= cfg.comparableDifficultyGap;
  const delta = {
    reportRate: diff(after.reportRate, before.reportRate),
    medianReportMinutes: before.medianReportMinutes === null || after.medianReportMinutes === null ? null : after.medianReportMinutes - before.medianReportMinutes,
    clickRate: diff(after.clickRate, before.clickRate),
    realReports: after.realReports - before.realReports,
  };
  if (before.sent === 0) return { status: 'NO_BEFORE_DATA', ...base, delta: null, comparableDifficulty: null };
  if (before.sent < cfg.minSentPerWindow || after.sent < cfg.minSentPerWindow) return { status: 'INSUFFICIENT_DATA', ...base, delta, comparableDifficulty };
  return { status: 'READY', ...base, delta, comparableDifficulty };
}
