// Pure domain rule shared by risk/engine and gamification/engine (framework-free: no Nest/DB imports, same rule as
// the engines that consume it). A retest is the first simulation exposure a person receives after completing a
// training, within a fixed window — each exposure counts as a retest at most once. Both engines derive it from the
// SAME facts differently shaped (risk/engine's Exposure carries interaction detail, gamification's carries category),
// so this only depends on the three fields the rule actually needs.

export interface RetestExposure {
  id: string;
  at: Date;
  failed: boolean;
}

export interface RetestTraining {
  id: string;
  completedAt: Date | null;
}

export interface DerivedRetest {
  exposureId: string;
  trainingId: string;
  at: Date;
  success: boolean;
}

const DAY_MS = 86_400_000;
const daysBetween = (later: Date, earlier: Date): number => (later.getTime() - earlier.getTime()) / DAY_MS;

export function deriveRetests<E extends RetestExposure, T extends RetestTraining>(exposures: E[], trainings: T[], windowDays: number): DerivedRetest[] {
  const used = new Set<string>();
  const out: DerivedRetest[] = [];
  const sortedExposures = [...exposures].sort((a, b) => a.at.getTime() - b.at.getTime());
  const completed = trainings
    .filter((t): t is T & { completedAt: Date } => t.completedAt !== null)
    .sort((a, b) => a.completedAt.getTime() - b.completedAt.getTime());
  for (const training of completed) {
    const next = sortedExposures.find((e) => !used.has(e.id) && e.at.getTime() > training.completedAt.getTime() && daysBetween(e.at, training.completedAt) <= windowDays);
    if (!next) continue;
    used.add(next.id);
    out.push({ exposureId: next.id, trainingId: training.id, at: next.at, success: !next.failed });
  }
  return out;
}
