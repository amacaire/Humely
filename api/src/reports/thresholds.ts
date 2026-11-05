/** The fixed, explainable "worth flagging" cutoffs used across Reports, CampaignAnalyticsService's
 * per-campaign insights, and the Awareness Program decision engine, so the report page, the exported
 * PDF and an automatically-generated campaign never disagree about what counts as a high click rate
 * or a low report rate. CampaignAnalyticsService used to keep its own near-duplicate copy of these
 * numbers (slightly different values) — insights and recommendations on the same single-campaign
 * report could silently contradict each other as a result; there is now exactly one copy. Deliberately
 * has no framework import (no `@nestjs/common`) so it stays importable from a plain Jest unit test —
 * see program-decision.service.spec.ts and the project's README on the Jest/ESM limitation. */
export const THRESHOLDS = {
  HIGH_CLICK_RATE: 0.25,
  HIGH_SUBMISSION_RATE: 0.1,
  LOW_REPORT_RATE: 0.15,
  GROUP_DEVIATION: 0.15,
  SCORE_CHANGE: 8,
};
