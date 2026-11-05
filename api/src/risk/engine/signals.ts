import type { RiskModelConfig } from './config';
import type { BehavioralSignal, RawSimulationEvent, RawTrainingAssignment, SignalType } from './types';

/** campaign_events.event_type → normalised signal. Anything not listed is not a behaviour
 * (QUEUED/FAILED are delivery plumbing, DELIVERED/TRAINING_STARTED are never written, quiz/training
 * events come from training_assignments instead so nothing is counted twice). */
const SIMULATION_EVENT_MAP: Record<string, SignalType> = {
  SENT: 'EXPOSED',
  OPENED: 'OPENED',
  CLICKED: 'CLICKED',
  VISITED: 'LANDING_VISITED',
  FORM_SUBMITTED: 'CREDENTIAL_INTERACTION',
  REPORTED: 'REPORTED',
};

export interface NormalizationResult {
  signals: BehavioralSignal[];
  /** Malformed rows (bad id/date) that were dropped instead of poisoning the calculation. */
  skipped: number;
}

function toDate(value: unknown): Date | null {
  if (value instanceof Date) return Number.isNaN(value.getTime()) ? null : value;
  if (typeof value === 'string' || typeof value === 'number') {
    const parsed = new Date(value);
    return Number.isNaN(parsed.getTime()) ? null : parsed;
  }
  return null;
}

/** Metadata is descriptive only: keep flat primitives, cap size, never interpret it. */
function safeMetadata(input: unknown): Record<string, unknown> | undefined {
  if (!input || typeof input !== 'object' || Array.isArray(input)) return undefined;
  const out: Record<string, unknown> = {};
  let kept = 0;
  for (const [key, value] of Object.entries(input as Record<string, unknown>)) {
    if (kept >= 10) break;
    if (typeof value === 'string' && value.length <= 200) out[key] = value;
    else if (typeof value === 'number' && Number.isFinite(value)) out[key] = value;
    else if (typeof value === 'boolean') out[key] = value;
    else continue;
    kept += 1;
  }
  return kept > 0 ? out : undefined;
}

export function difficultyScore(raw: string | null | undefined, config: RiskModelConfig): number {
  if (!raw) return config.difficulty.unknown;
  return config.difficulty.mapping[raw.toUpperCase()] ?? config.difficulty.unknown;
}

/**
 * Turns raw campaign events into signals. Anti-replay / anti-inflation by construction: repeated
 * hits (pixel reloads, double clicks, replayed webhooks) collapse into ONE signal per
 * (exposure, type) — the earliest — so raw event volume can never inflate a score.
 */
export function normalizeSimulationEvents(rows: RawSimulationEvent[], config: RiskModelConfig): NormalizationResult {
  const earliest = new Map<string, BehavioralSignal>();
  let skipped = 0;

  for (const row of rows) {
    if (!row || typeof row.eventId !== 'string' || typeof row.employeeId !== 'string' || typeof row.recipientId !== 'string' || typeof row.organizationId !== 'string') {
      skipped += 1;
      continue;
    }
    const occurredAt = toDate(row.occurredAt);
    if (!occurredAt) {
      skipped += 1;
      continue;
    }
    const signalType = SIMULATION_EVENT_MAP[row.eventType];
    if (!signalType) continue;
    const weight = config.weights[signalType];
    if (!weight?.enabled) continue;

    const key = `${row.recipientId}:${signalType}`;
    const existing = earliest.get(key);
    if (existing && existing.occurredAt.getTime() <= occurredAt.getTime()) continue;

    earliest.set(key, {
      eventId: row.eventId,
      organizationId: row.organizationId,
      employeeId: row.employeeId,
      campaignId: row.campaignId,
      exposureId: row.recipientId,
      eventType: signalType,
      category: weight.category,
      weight: weight.baseWeight,
      severity: weight.defaultSeverity,
      difficulty: difficultyScore(row.scenarioDifficulty, config),
      occurredAt,
      source: 'PHISHING_SIMULATION',
      hasLandingPage: Boolean(row.hasLandingPage),
      channel: row.channel ?? 'EMAIL',
      scenarioId: row.scenarioId ?? null,
      metadata: safeMetadata(row.metadata),
    });
  }

  return { signals: [...earliest.values()], skipped };
}

export function normalizeTrainingAssignments(rows: RawTrainingAssignment[], config: RiskModelConfig): NormalizationResult {
  const signals: BehavioralSignal[] = [];
  let skipped = 0;

  for (const row of rows) {
    if (!row || typeof row.id !== 'string' || typeof row.employeeId !== 'string' || typeof row.organizationId !== 'string') {
      skipped += 1;
      continue;
    }
    const createdAt = toDate(row.createdAt);
    if (!createdAt) {
      skipped += 1;
      continue;
    }
    const base = { organizationId: row.organizationId, employeeId: row.employeeId, campaignId: row.campaignId ?? undefined, source: 'TRAINING' } as const;
    const assigned = config.weights.TRAINING_ASSIGNED;
    signals.push({ ...base, eventId: `${row.id}:assigned`, assignmentId: row.id, eventType: 'TRAINING_ASSIGNED', category: assigned.category, weight: assigned.baseWeight, severity: assigned.defaultSeverity, occurredAt: createdAt });

    const completedAt = row.status === 'COMPLETED' ? toDate(row.completedAt) : null;
    if (completedAt) {
      const completed = config.weights.TRAINING_COMPLETED;
      const score = typeof row.score === 'number' && Number.isFinite(row.score) ? row.score : undefined;
      signals.push({
        ...base,
        eventId: `${row.id}:completed`,
        assignmentId: row.id,
        eventType: 'TRAINING_COMPLETED',
        category: completed.category,
        weight: completed.baseWeight,
        severity: completed.defaultSeverity,
        occurredAt: completedAt,
        metadata: score === undefined ? undefined : { score },
      });
    }
  }

  return { signals, skipped };
}
