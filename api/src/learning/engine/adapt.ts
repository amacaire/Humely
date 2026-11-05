import type { FlagType, RedFlag } from './types';

const SEVERITY_RANK = { HIGH: 0, MEDIUM: 1, LOW: 2 } as const;

/**
 * Orders red flags for teaching: flags of a type this person has met before come first (adaptive learning),
 * then by severity, then original order. The author's free-text notes always stay last.
 */
export function prioritizeFlags(flags: RedFlag[], previousDominantTypes: FlagType[] = []): RedFlag[] {
  const previous = new Set(previousDominantTypes);
  return flags
    .map((flag, index) => ({ flag, index }))
    .sort((a, b) => {
      const aAuthor = a.flag.source === 'AUTHOR' ? 1 : 0;
      const bAuthor = b.flag.source === 'AUTHOR' ? 1 : 0;
      if (aAuthor !== bAuthor) return aAuthor - bAuthor;
      const aPrev = previous.has(a.flag.type) ? 0 : 1;
      const bPrev = previous.has(b.flag.type) ? 0 : 1;
      if (aPrev !== bPrev) return aPrev - bPrev;
      const sev = SEVERITY_RANK[a.flag.severity] - SEVERITY_RANK[b.flag.severity];
      return sev !== 0 ? sev : a.index - b.index;
    })
    .map((x) => x.flag);
}

/** The single most decisive teaching point of a session (stored to drive future adaptation). */
export function dominantFlagType(prioritized: RedFlag[]): FlagType | null {
  const meaningful = prioritized.find((f) => f.source === 'ANALYSIS' && f.type !== 'CONTEXT' && f.type !== 'DESTINATION');
  return (meaningful ?? prioritized.find((f) => f.source === 'ANALYSIS'))?.type ?? null;
}

/** A type is "recurring" when it dominated at least two previous sessions. */
export function recurringTypes(history: Array<FlagType | null>): FlagType[] {
  const counts = new Map<FlagType, number>();
  for (const type of history) if (type) counts.set(type, (counts.get(type) ?? 0) + 1);
  return [...counts.entries()].filter(([, n]) => n >= 2).map(([type]) => type);
}
