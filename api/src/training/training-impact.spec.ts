import { computeTrainingImpact, type CampaignOutcomeRow, type TrainingCompletionRow } from './training-impact';

const d = (iso: string) => new Date(iso);
const outcome = (employeeId: string, campaignId: string, completedAt: string, clickedOrSubmitted: boolean): CampaignOutcomeRow => ({ employeeId, campaignId, completedAt: d(completedAt), clickedOrSubmitted });
const completion = (employeeId: string, completedAt: string): TrainingCompletionRow => ({ employeeId, completedAt: d(completedAt) });

describe('computeTrainingImpact', () => {
  it('counts a trained-then-safe outcome: clicked, trained in between, did not click on the next campaign', () => {
    const summary = computeTrainingImpact(
      [outcome('alice', 'c1', '2026-01-01', true), outcome('alice', 'c2', '2026-02-01', false)],
      [completion('alice', '2026-01-15')],
    );
    expect(summary.trainedCount).toBe(1);
    expect(summary.trainedSafeCount).toBe(1);
    expect(summary.untrainedCount).toBe(0);
    expect(summary.trainedSafeRate).toBe(1);
    expect(summary.rows[0]).toMatchObject({ employeeId: 'alice', triggerCampaignId: 'c1', trainedBeforeRetest: true, retestCampaignId: 'c2', retestClickedOrSubmitted: false });
  });

  it('counts an untrained-then-clicked-again outcome: clicked, no training in between, clicked again', () => {
    const summary = computeTrainingImpact(
      [outcome('bob', 'c1', '2026-01-01', true), outcome('bob', 'c2', '2026-02-01', true)],
      [],
    );
    expect(summary.untrainedCount).toBe(1);
    expect(summary.untrainedSafeCount).toBe(0);
    expect(summary.untrainedSafeRate).toBe(0);
  });

  it('never trains a trigger using a completion that happened BEFORE the click (training must follow the click)', () => {
    const summary = computeTrainingImpact(
      [outcome('carol', 'c1', '2026-02-01', true), outcome('carol', 'c2', '2026-03-01', false)],
      [completion('carol', '2026-01-01')], // completed well before the click — irrelevant to this trigger
    );
    expect(summary.trainedCount).toBe(0);
    expect(summary.untrainedCount).toBe(1);
  });

  it('never trains a trigger using a completion that happened AFTER the retest (too late to have influenced it)', () => {
    const summary = computeTrainingImpact(
      [outcome('dave', 'c1', '2026-01-01', true), outcome('dave', 'c2', '2026-02-01', false)],
      [completion('dave', '2026-03-01')], // completed after the retest campaign — too late
    );
    expect(summary.trainedCount).toBe(0);
  });

  it('ignores a campaign the person was not sent (ignored, not clicked) as a trigger — only clicks/submissions start a pair', () => {
    const summary = computeTrainingImpact(
      [outcome('erin', 'c1', '2026-01-01', false), outcome('erin', 'c2', '2026-02-01', true)],
      [],
    );
    expect(summary.rows).toHaveLength(0); // c1 isn't a trigger (not clicked); c2 has no retest yet
    expect(summary.pendingRetestCount).toBe(1);
  });

  it('tracks a trigger with no later campaign yet as pending, never as a false "safe" or dropped silently', () => {
    const summary = computeTrainingImpact([outcome('finn', 'c1', '2026-01-01', true)], []);
    expect(summary.rows).toHaveLength(0);
    expect(summary.pendingRetestCount).toBe(1);
    expect(summary.trainedSafeRate).toBeNull();
    expect(summary.untrainedSafeRate).toBeNull();
  });

  it('treats two clicks by the same person on different campaigns as two independent triggers', () => {
    const summary = computeTrainingImpact(
      [
        outcome('gus', 'c1', '2026-01-01', true),
        outcome('gus', 'c2', '2026-02-01', true), // trigger #1's retest, AND trigger #2 itself
        outcome('gus', 'c3', '2026-03-01', false),
      ],
      [completion('gus', '2026-02-15')],
    );
    expect(summary.rows).toHaveLength(2);
    expect(summary.rows[0]).toMatchObject({ triggerCampaignId: 'c1', trainedBeforeRetest: false, retestClickedOrSubmitted: true });
    expect(summary.rows[1]).toMatchObject({ triggerCampaignId: 'c2', trainedBeforeRetest: true, retestClickedOrSubmitted: false });
  });

  it('returns null rates (not NaN or 0) when there is no data for either bucket at all', () => {
    const summary = computeTrainingImpact([], []);
    expect(summary.trainedSafeRate).toBeNull();
    expect(summary.untrainedSafeRate).toBeNull();
    expect(summary.rows).toHaveLength(0);
    expect(summary.pendingRetestCount).toBe(0);
  });

  it('keeps employees fully independent — one person’s campaigns never pair with another’s', () => {
    const summary = computeTrainingImpact(
      [outcome('hana', 'c1', '2026-01-01', true), outcome('ivo', 'c2', '2026-01-02', false)],
      [],
    );
    expect(summary.rows).toHaveLength(0); // hana's c1 has no later campaign of HER OWN; ivo's c2 isn't a trigger
    expect(summary.pendingRetestCount).toBe(1);
  });
});
