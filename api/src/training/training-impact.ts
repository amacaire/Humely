// Pure, zero-dependency logic for "did training actually reduce the risk" — the one view this
// product didn't have: campaign comparison, the risk score, and training completion each already
// existed as their own separate report, but nothing joined them into "this person clicked, was
// trained, and the next time didn't click." Kept framework-free (no DB, no Nest) so Jest can test it
// directly — the same reason campaigns/campaign-funnel.ts and awareness-score.ts exist as they do;
// training-impact.service.ts owns every query and calls this with rows it already fetched.

/** One completed campaign a given employee was actually sent, reduced to exactly what this needs:
 * when it finished, and whether THIS person clicked or submitted in it. One row per
 * (employee, campaign) pair, for every campaign that employee was sent — not just the ones they
 * reacted to, since a later "safe" campaign needs to be comparable to an earlier risky one. */
export type CampaignOutcomeRow = {
  employeeId: string;
  campaignId: string;
  completedAt: Date;
  clickedOrSubmitted: boolean;
};

/** One completed training attempt, reduced to who and when — never which course, since more than
 * one relevant course could complete in the same window and "was ANY remediation taken" is the
 * question this answers, not "was the right one taken" (that's program-decision.ts's job). */
export type TrainingCompletionRow = {
  employeeId: string;
  completedAt: Date;
};

export type RiskRetestOutcome = {
  employeeId: string;
  /** The campaign where this person clicked or submitted — the "before" half of the pair. */
  triggerCampaignId: string;
  triggerCompletedAt: Date;
  /** Whether any training completed strictly between the trigger and the retest. */
  trainedBeforeRetest: boolean;
  /** The next campaign this same person was sent, chronologically — the "after" half. Null if none
   * exists yet (nothing to compare against), in which case this row is excluded from the rates. */
  retestCampaignId: string | null;
  retestCompletedAt: Date | null;
  retestClickedOrSubmitted: boolean | null;
};

export type TrainingImpactSummary = {
  /** Every trigger (a click/submission) that already has a later campaign to compare against —
   * pending ones (nothing sent to that person since) are tracked separately, never silently dropped
   * or counted as a false "safe." */
  rows: RiskRetestOutcome[];
  pendingRetestCount: number;
  trainedCount: number;
  trainedSafeCount: number;
  untrainedCount: number;
  untrainedSafeCount: number;
  /** Null, never 0, when there is no trained row at all yet — "no data" must never render as "0% safe." */
  trainedSafeRate: number | null;
  untrainedSafeRate: number | null;
};

/** For each employee, walks their campaigns in chronological order and, for every one they clicked
 * or submitted in, looks at the NEXT one they were sent: were they trained in between, and did they
 * click/submit again? Two consecutive clicks by the same person on DIFFERENT campaigns are each
 * their own trigger — a person who keeps clicking contributes more "untrained → clicked again" (or
 * "trained → clicked again") evidence, which is correct: each is a real, independent data point
 * about whether training worked that time. */
export function computeTrainingImpact(campaignOutcomes: CampaignOutcomeRow[], trainingCompletions: TrainingCompletionRow[]): TrainingImpactSummary {
  const byEmployee = new Map<string, CampaignOutcomeRow[]>();
  for (const row of campaignOutcomes) {
    const bucket = byEmployee.get(row.employeeId) ?? [];
    bucket.push(row);
    byEmployee.set(row.employeeId, bucket);
  }
  const completionsByEmployee = new Map<string, Date[]>();
  for (const row of trainingCompletions) {
    const bucket = completionsByEmployee.get(row.employeeId) ?? [];
    bucket.push(row.completedAt);
    completionsByEmployee.set(row.employeeId, bucket);
  }

  const rows: RiskRetestOutcome[] = [];
  let pendingRetestCount = 0;

  for (const [employeeId, campaigns] of byEmployee) {
    const sorted = [...campaigns].sort((a, b) => a.completedAt.getTime() - b.completedAt.getTime());
    const completions = completionsByEmployee.get(employeeId) ?? [];

    for (let i = 0; i < sorted.length; i += 1) {
      const trigger = sorted[i];
      if (!trigger.clickedOrSubmitted) continue;
      const retest = sorted[i + 1] ?? null;
      if (!retest) {
        pendingRetestCount += 1;
        continue;
      }
      const trainedBeforeRetest = completions.some((c) => c.getTime() > trigger.completedAt.getTime() && c.getTime() <= retest.completedAt.getTime());
      rows.push({
        employeeId,
        triggerCampaignId: trigger.campaignId,
        triggerCompletedAt: trigger.completedAt,
        trainedBeforeRetest,
        retestCampaignId: retest.campaignId,
        retestCompletedAt: retest.completedAt,
        retestClickedOrSubmitted: retest.clickedOrSubmitted,
      });
    }
  }

  const trained = rows.filter((r) => r.trainedBeforeRetest);
  const untrained = rows.filter((r) => !r.trainedBeforeRetest);
  const trainedSafe = trained.filter((r) => r.retestClickedOrSubmitted === false);
  const untrainedSafe = untrained.filter((r) => r.retestClickedOrSubmitted === false);

  return {
    rows,
    pendingRetestCount,
    trainedCount: trained.length,
    trainedSafeCount: trainedSafe.length,
    untrainedCount: untrained.length,
    untrainedSafeCount: untrainedSafe.length,
    trainedSafeRate: trained.length > 0 ? trainedSafe.length / trained.length : null,
    untrainedSafeRate: untrained.length > 0 ? untrainedSafe.length / untrained.length : null,
  };
}
