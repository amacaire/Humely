import { decayFactor, type RiskModelConfig } from './config';
import { deriveRetests as deriveRetestsShared, type DerivedRetest } from '../../common/retest';
import type { BehavioralSignal, RecentFeatures, SimulationChannel } from './types';

export type { DerivedRetest };

const DAY_MS = 86_400_000;

export const daysBetween = (later: Date, earlier: Date): number => (later.getTime() - earlier.getTime()) / DAY_MS;

/** One simulation exposure = one campaign_recipients row and every signal attached to it. */
export interface Exposure {
  id: string;
  at: Date;
  ageDays: number;
  difficulty: number;
  campaignId?: string;
  scenarioId?: string | null;
  hasLandingPage: boolean;
  channel: SimulationChannel;
  clicked: boolean;
  credential: boolean;
  reported: boolean;
  attachment: boolean;
  social: boolean;
  /** Any failure, whatever its kind. */
  failed: boolean;
}

export interface TrainingRecord {
  id: string;
  assignedAt: Date;
  completedAt: Date | null;
  score: number | null;
}

/** Only what was knowable at `asOf` and recent enough to matter — this is what makes the engine
 * replayable at any past date (trend, momentum, backfill, intervention outcomes). */
function visible(signals: BehavioralSignal[], asOf: Date, config: RiskModelConfig): BehavioralSignal[] {
  const from = asOf.getTime() - config.loadDays * DAY_MS;
  return signals.filter((s) => s.occurredAt.getTime() <= asOf.getTime() && s.occurredAt.getTime() >= from);
}

export function buildExposures(signals: BehavioralSignal[], asOf: Date, config: RiskModelConfig): Exposure[] {
  const groups = new Map<string, BehavioralSignal[]>();
  for (const signal of visible(signals, asOf, config)) {
    if (!signal.exposureId) continue;
    const bucket = groups.get(signal.exposureId);
    if (bucket) bucket.push(signal);
    else groups.set(signal.exposureId, [signal]);
  }

  const exposures: Exposure[] = [];
  for (const [id, group] of groups) {
    const exposedSignal = group.find((s) => s.eventType === 'EXPOSED');
    const first = group.reduce((a, b) => (a.occurredAt.getTime() <= b.occurredAt.getTime() ? a : b));
    const at = (exposedSignal ?? first).occurredAt;
    const has = (type: string) => group.some((s) => s.eventType === type);
    const clicked = has('CLICKED') || has('LANDING_VISITED');
    const credential = has('CREDENTIAL_INTERACTION');
    const attachment = has('ATTACHMENT_INTERACTION');
    const social = has('QR_INTERACTION') || has('SMISHING_INTERACTION') || has('VISHING_INTERACTION');
    const ref = exposedSignal ?? first;
    exposures.push({
      id,
      at,
      ageDays: Math.max(0, daysBetween(asOf, at)),
      difficulty: ref.difficulty ?? config.difficulty.unknown,
      campaignId: ref.campaignId,
      scenarioId: ref.scenarioId,
      hasLandingPage: Boolean(ref.hasLandingPage) || credential,
      channel: ref.channel ?? 'EMAIL',
      clicked: clicked || credential,
      credential,
      reported: has('REPORTED'),
      attachment,
      social,
      failed: clicked || credential || attachment || social,
    });
  }
  return exposures.sort((a, b) => a.at.getTime() - b.at.getTime());
}

export function buildTrainings(signals: BehavioralSignal[], asOf: Date, config: RiskModelConfig): TrainingRecord[] {
  const byAssignment = new Map<string, TrainingRecord>();
  for (const signal of visible(signals, asOf, config)) {
    if (!signal.assignmentId) continue;
    const record = byAssignment.get(signal.assignmentId) ?? { id: signal.assignmentId, assignedAt: signal.occurredAt, completedAt: null, score: null };
    if (signal.eventType === 'TRAINING_ASSIGNED') record.assignedAt = signal.occurredAt;
    if (signal.eventType === 'TRAINING_COMPLETED') {
      record.completedAt = signal.occurredAt;
      const score = signal.metadata?.score;
      record.score = typeof score === 'number' ? score : null;
    }
    byAssignment.set(signal.assignmentId, record);
  }
  // A completion whose assignment row predates the load window still counts as a completion.
  return [...byAssignment.values()].filter((t) => t.assignedAt.getTime() <= asOf.getTime());
}

/** Retest = the first simulation received after finishing a training (within the retest window).
 * Derived — the product writes no dedicated retest event. Each exposure is a retest at most once. */
export function deriveRetests(exposures: Exposure[], trainings: TrainingRecord[], config: RiskModelConfig): DerivedRetest[] {
  return deriveRetestsShared(exposures, trainings, config.retest.windowDays);
}

export function exposureEvidenceWeight(exposure: Exposure, config: RiskModelConfig): number {
  const d = config.difficulty;
  return decayFactor(exposure.ageDays, config) * (d.evidenceBase + d.evidencePerLevel * exposure.difficulty);
}

/** Harder simulation ⇒ a failure says less about the person; easier ⇒ more. Capped at 1. */
export function failureSeverityMultiplier(exposure: Exposure, config: RiskModelConfig): number {
  const d = config.difficulty;
  return Math.min(1, Math.max(0, d.failureBase - d.failurePerLevel * exposure.difficulty));
}

export function computeRecentFeatures(exposures: Exposure[], trainings: TrainingRecord[], retests: DerivedRetest[], asOf: Date): RecentFeatures {
  const recent = exposures.filter((e) => e.ageDays <= 90);
  const lastExposure = exposures.length ? exposures[exposures.length - 1] : null;
  const failures = exposures.filter((e) => e.failed);
  const lastFailure = failures.length ? failures[failures.length - 1] : null;
  const completed = trainings.filter((t) => t.completedAt);
  const lastCompleted = completed.length ? completed.reduce((a, b) => (a.completedAt! >= b.completedAt! ? a : b)) : null;
  const successes = retests.filter((r) => r.success);
  const lastRetestSuccess = successes.length ? successes[successes.length - 1] : null;

  return {
    exposures90: recent.length,
    clicks90: recent.filter((e) => e.clicked).length,
    credential90: recent.filter((e) => e.credential).length,
    reported90: recent.filter((e) => e.reported).length,
    trainingAssigned: trainings.length,
    trainingCompleted: completed.length,
    pendingTrainings: trainings.filter((t) => !t.completedAt).length,
    retestSuccess: successes.length,
    retestFailure: retests.length - successes.length,
    daysSinceLastExposure: lastExposure ? Math.floor(lastExposure.ageDays) : null,
    daysSinceLastFailure: lastFailure ? Math.floor(lastFailure.ageDays) : null,
    daysSinceLastTrainingCompleted: lastCompleted ? Math.floor(daysBetween(asOf, lastCompleted.completedAt!)) : null,
    daysSinceLastRetestSuccess: lastRetestSuccess ? Math.floor(daysBetween(asOf, lastRetestSuccess.at)) : null,
  };
}
