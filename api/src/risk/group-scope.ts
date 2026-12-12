/**
 * What a group's page may say about its own behaviours and events — PURE, so the confidentiality rules can be tested alone (Jest cannot load the Nest service).
 *
 *  - A recommendation that quotes a behaviour (« maîtrise 20/100 », « taux de signalement 0 % ») is the behaviour's figure in a sentence: when that behaviour is
 *    measured on fewer people than the threshold, its figure is hidden everywhere, so the recommendation is too. Recommendations that do not quote a behaviour's
 *    score (pending trainings, stale data, progress) are untouched.
 *  - An event marker on a group's curve says « this happened to the group ». A campaign counts for a group only when at least `min` of its members received it
 *    (fewer would point at those people), and measured interventions are summed by day only when at least `min` people stand behind the day's figure — on the
 *    organisation's curve too (groupInterventionMarkers is applied to both since the audit of 2026-12-10).
 */

import type { BehaviorKey } from './engine/behaviors';

/** The recommendation rules whose reason quotes the score or the rate of one behaviour. */
export const RULE_BEHAVIOR: Readonly<Record<string, BehaviorKey>> = {
  HIGH_CREDENTIAL_RISK: 'credentials',
  LOW_REPORTING_RATE: 'report',
  REPEATED_PHISHING_FAILURE: 'recognize',
};

export function withoutHiddenBehaviors<T extends { ruleCode: string }>(recommendations: T[], measuredBy: Readonly<Record<BehaviorKey, number>>, minGroupSize: number): T[] {
  return recommendations.filter((r) => {
    const behavior = RULE_BEHAVIOR[r.ruleCode];
    return behavior === undefined || (measuredBy[behavior] ?? 0) >= minGroupSize;
  });
}

export type CampaignParticipation = { name: string; at: Date | null; members: number };

/** The completed campaigns that count for the group, as chart markers (a campaign received by fewer than `min` members is not one of the group's). */
export function groupCampaignMarkers(rows: CampaignParticipation[], minGroupSize: number): Array<{ name: string; at: Date }> {
  return rows.filter((r): r is { name: string; at: Date; members: number } => r.at !== null && r.members >= minGroupSize).map((r) => ({ name: r.name, at: r.at }));
}

export type InterventionDay = { date: string; people: number; totalReduction: number };

/** A day of measured interventions is a marker (of a group, or of the organisation) only when `min` people or more stand behind its average. */
export function groupInterventionMarkers(days: InterventionDay[], minGroupSize: number): Array<{ date: string; people: number; totalReduction: number }> {
  return days.filter((d) => d.people >= minGroupSize);
}
