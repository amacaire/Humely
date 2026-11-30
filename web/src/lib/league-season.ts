// The reading layer of the Cyber League « Saison »: pure rules behind the season hero, the podium and the palmarès. No React.
//
// Nothing is invented: every figure comes from the hub the server returns, and the podium only shows the people who are really on it — a place nobody holds is an
// invitation, never a fake participant.
import type { EnabledHub, PalmaresSeason, SeasonRowView } from './gamification-types';

const DAY_MS = 86_400_000;

/** How far into the month the season is, from its own start and end (the organisation's zone is already in those instants). */
export function seasonProgress(season: Pick<EnabledHub['season'], 'start' | 'end' | 'closed'>, now = new Date()): { elapsedPercent: number; elapsedDays: number; totalDays: number } {
  const start = new Date(season.start).getTime();
  const end = new Date(season.end).getTime();
  const total = Math.max(1, end - start);
  if (season.closed) return { elapsedPercent: 100, elapsedDays: Math.round(total / DAY_MS), totalDays: Math.round(total / DAY_MS) };
  const elapsed = Math.min(total, Math.max(0, now.getTime() - start));
  return { elapsedPercent: Math.round((elapsed / total) * 100), elapsedDays: Math.floor(elapsed / DAY_MS), totalDays: Math.round(total / DAY_MS) };
}

/** The collective goal in people: how many are needed, how many have contributed, how many are missing. */
export function goalNumbers(collective: NonNullable<EnabledHub['collective']>): { needed: number; contributed: number; missing: number } {
  const needed = Math.ceil((collective.target / 100) * collective.population);
  return { needed, contributed: collective.participants, missing: Math.max(0, needed - collective.participants) };
}

export type PodiumKind =
  /** Nobody takes part (or scored) yet. */
  | 'empty'
  /** One person: a leader is shown as such, not as a podium of one with two empty steps. */
  | 'solo'
  /** Two people: a first and a second, and an open third place. */
  | 'duo'
  /** Three or more: the full podium. */
  | 'full';

export function podiumKind(rows: Array<Pick<SeasonRowView, 'rank'>>, outsideScope: number[] = []): PodiumKind {
  const taken = rows.length + outsideScope.length;
  return taken === 0 ? 'empty' : taken === 1 ? 'solo' : taken === 2 ? 'duo' : 'full';
}

export type TitleConditions = {
  awarded: boolean;
  /** The title is decided at the month's close: before that it can only be « on track ». */
  closed: boolean;
  participants: { have: number; need: number; met: boolean };
  /** The leader's points against the minimum; null when there is no leader yet. */
  score: { have: number; need: number; met: boolean } | null;
};

/** Why the title is, or is not, awarded: the two conditions the server states (participants and points), each with where the season stands. */
export function titleConditions(hub: EnabledHub): TitleConditions {
  const leader = hub.podium.rows.find((r) => r.rank === 1) ?? null;
  const need = hub.ruleSummary.titleMinScore;
  return {
    awarded: hub.podium.titleAwarded,
    closed: hub.season.closed,
    participants: { have: hub.participants, need: hub.podium.minParticipants, met: hub.participants >= hub.podium.minParticipants },
    score: leader ? { have: leader.score, need, met: leader.score >= need } : null,
  };
}

/** Closed seasons that had a podium, newest first. */
export function palmaresSeasons(palmares: PalmaresSeason[]): PalmaresSeason[] {
  return palmares.filter((s) => s.podium.length > 0);
}

/** The season shown in the palmarès: the one picked if it still exists, else the newest. */
export function selectedPalmares(list: PalmaresSeason[], key: string | null): PalmaresSeason | null {
  return list.find((s) => s.key === key) ?? list[0] ?? null;
}
