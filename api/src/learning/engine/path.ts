import type { LearningPath } from './types';

export type BehaviourFact = { type: 'CLICKED' | 'VISITED' | 'FORM_SUBMITTED' | 'REPORTED'; at: Date };

/**
 * What the person did, in order. A report counts as a detection only when it came FIRST: reporting a message after having
 * clicked it or typed into its page is an excellent reflex — acknowledged on the page (`reportedAfter`) — but it is not
 * having spotted the trap, and the page must not congratulate someone for a detection they did not make.
 * Same rule as the campaign scoring (campaigns/awareness-score.ts).
 */
export function pathFromFacts(facts: BehaviourFact[]): { path: LearningPath; reportedAfter: boolean } {
  const first = (types: BehaviourFact['type'][]) => facts.filter((f) => types.includes(f.type)).reduce<number | null>((min, f) => (min === null || f.at.getTime() < min ? f.at.getTime() : min), null);
  const report = first(['REPORTED']);
  const failure = first(['CLICKED', 'VISITED', 'FORM_SUBMITTED']);
  if (report !== null && (failure === null || report < failure)) return { path: 'DETECTED', reportedAfter: false };
  const path: LearningPath = facts.some((f) => f.type === 'FORM_SUBMITTED') ? 'CREDENTIAL' : failure !== null ? 'CLICKED' : 'VIEWED';
  return { path, reportedAfter: report !== null && failure !== null };
}
