import { buildFunnel, buildInsights, buildKpis, computeBehaviorBreakdown, computePeopleStats, computeReactionDetail, computeTimingStats, effectiveVisited, submissionMeasurableSends, type RecipientFlagsRow } from './campaign-funnel';
import { recipientsOf } from '../reports/pdf/fixtures';
import { THRESHOLDS } from '../reports/thresholds';

function row(overrides: Partial<RecipientFlagsRow> = {}): RecipientFlagsRow {
  return {
    campaignId: 'campaign-1',
    recipientId: `recipient-${Math.random()}`,
    employeeId: 'employee-1',
    employeeFirstName: 'Jeanne',
    employeeLastName: 'Martin',
    employeeEmail: 'jeanne@example.com',
    status: 'SENT',
    landingPageTemplateId: 'page-1',
    sent: true,
    failed: false,
    opened: false,
    clicked: false,
    visited: false,
    submitted: false,
    reported: false,
    openCount: 0,
    clickCount: 0,
    visitCount: 0,
    submitCount: 0,
    reportCount: 0,
    lastInteractionAt: null,
    ...overrides,
  };
}

function stepByKey(steps: { key: string }[], key: string) {
  const found = steps.find((s) => s.key === key);
  if (!found) throw new Error(`No funnel step named ${key}`);
  return found;
}

describe('buildFunnel — deduplication', () => {
  it('counts a recipient who opened/clicked the same link multiple times once in "unique", while "total" keeps the raw count', () => {
    const rows = [row({ opened: true, clicked: true, visited: true, openCount: 5, clickCount: 3, visitCount: 3 })];
    const { steps } = buildFunnel(rows);
    expect(stepByKey(steps, 'opened')).toMatchObject({ unique: 1, total: 5 });
    expect(stepByKey(steps, 'clicked')).toMatchObject({ unique: 1, total: 3 });
    expect(stepByKey(steps, 'visited')).toMatchObject({ unique: 1, total: 3 });
  });

  it('reproduces the exact live scenario verified manually this session: one recipient double-clicks, another clicks once — unique stays 2, total reflects all 3 raw clicks', () => {
    const rows = [
      row({ recipientId: 'a', opened: true, clicked: true, visited: true, clickCount: 2, visitCount: 2 }),
      row({ recipientId: 'b', opened: true, clicked: true, visited: true, clickCount: 1, visitCount: 1 }),
    ];
    const { steps } = buildFunnel(rows);
    expect(stepByKey(steps, 'clicked')).toMatchObject({ unique: 2, total: 3 });
  });

  it('never inflates a rate from the raw total — rateOfSent uses the deduplicated unique count', () => {
    const rows = [row({ opened: true, clicked: true, clickCount: 10 })]; // 1 sent, 1 unique clicker, 10 raw clicks
    const { steps } = buildFunnel(rows);
    expect(stepByKey(steps, 'clicked').rateOfSent).toBe(1); // 1/1, not 10/1
  });
});

describe('buildFunnel — division by zero', () => {
  it('returns rateOfSent 0 (not NaN/Infinity) for every step when there are no recipients at all', () => {
    const { steps, sentUnique } = buildFunnel([]);
    expect(sentUnique).toBe(0);
    for (const step of steps) {
      expect(step.rateOfSent).toBe(0);
      expect(Number.isFinite(step.rateOfSent)).toBe(true);
    }
  });

  it('returns conversionFromPrevious 0 (not NaN) when the previous funnel stage itself was zero', () => {
    // Everyone was sent but nobody opened — "clicked"'s previous stage (opened) is a real zero, not absent.
    const rows = [row({ opened: false, clicked: false })];
    const { steps } = buildFunnel(rows);
    expect(stepByKey(steps, 'clicked').conversionFromPrevious).toBe(0);
  });

  it('keeps conversionFromPrevious null only for the very first step ("sent"), which has no previous stage', () => {
    const { steps } = buildFunnel([row()]);
    expect(stepByKey(steps, 'sent').conversionFromPrevious).toBeNull();
  });

  it('buildKpis returns an awarenessScore of 0, not NaN, for an empty recipient list', () => {
    const kpis = buildKpis([]);
    expect(kpis.awarenessScore).toBe(0);
    expect(Number.isFinite(kpis.awarenessScore)).toBe(true);
  });
});

describe('buildInsights — threshold boundaries (regression guard for the insights/recommendations mismatch fix)', () => {
  const baseKpis = { clickRate: 0, submissionRate: 0, reportRate: 1, sent: 10, awarenessScore: 80 } as ReturnType<typeof buildKpis>;

  it('flags a low report rate only once it drops below the SHARED threshold (15%), not the old local 10% that used to disagree with reports/thresholds.ts', () => {
    expect(THRESHOLDS.LOW_REPORT_RATE).toBe(0.15); // locks in which file is now authoritative
    const justBelow = buildInsights({ ...baseKpis, reportRate: 0.12 }, null);
    const justAbove = buildInsights({ ...baseKpis, reportRate: 0.16 }, null);
    expect(justBelow.some((i) => i.includes('Faible taux de signalement'))).toBe(true);
    expect(justAbove.some((i) => i.includes('Faible taux de signalement'))).toBe(false);
  });

  it('flags a high click rate only above 25%', () => {
    const below = buildInsights({ ...baseKpis, clickRate: 0.25 }, null);
    const above = buildInsights({ ...baseKpis, clickRate: 0.26 }, null);
    expect(below.some((i) => i.includes('Taux de clic'))).toBe(false); // strictly greater than, not >=
    expect(above.some((i) => i.includes('Taux de clic'))).toBe(true);
  });

  it('flags a high submission rate only above 10%', () => {
    const below = buildInsights({ ...baseKpis, submissionRate: 0.1 }, null);
    const above = buildInsights({ ...baseKpis, submissionRate: 0.11 }, null);
    expect(below.some((i) => i.includes('Saisies d’identifiants'))).toBe(false);
    expect(above.some((i) => i.includes('Saisies d’identifiants'))).toBe(true);
  });

  it('flags a score change only at or above the 8-point SCORE_CHANGE threshold, in both directions', () => {
    const improvedJustUnder = buildInsights({ ...baseKpis, awarenessScore: 57 }, 50); // +7
    const improvedAtThreshold = buildInsights({ ...baseKpis, awarenessScore: 58 }, 50); // +8
    const declinedAtThreshold = buildInsights({ ...baseKpis, awarenessScore: 42 }, 50); // -8
    expect(improvedJustUnder.some((i) => i.includes('Amélioration'))).toBe(false);
    expect(improvedAtThreshold.some((i) => i.includes('Amélioration'))).toBe(true);
    expect(declinedAtThreshold.some((i) => i.includes('Baisse'))).toBe(true);
  });

  it('never evaluates the score-change insight when there is no previous campaign to compare against', () => {
    const insights = buildInsights({ ...baseKpis, awarenessScore: 100 }, null);
    expect(insights.some((i) => i.includes('Amélioration') || i.includes('Baisse'))).toBe(false);
  });

  it('never flags a low report rate for a campaign that sent to nobody (sent === 0)', () => {
    const insights = buildInsights({ ...baseKpis, sent: 0, reportRate: 0 }, null);
    expect(insights.some((i) => i.includes('signalement'))).toBe(false);
  });
});

describe('effectiveVisited', () => {
  it('uses the real "visited" flag when the campaign has a landing page', () => {
    expect(effectiveVisited(row({ landingPageTemplateId: 'page-1', visited: true, clicked: false }))).toBe(true);
    expect(effectiveVisited(row({ landingPageTemplateId: 'page-1', visited: false, clicked: true }))).toBe(false);
  });

  it('falls back to "clicked" when the campaign has no landing page to visit', () => {
    expect(effectiveVisited(row({ landingPageTemplateId: null, visited: false, clicked: true }))).toBe(true);
    expect(effectiveVisited(row({ landingPageTemplateId: null, visited: false, clicked: false }))).toBe(false);
  });
});

describe('computeBehaviorBreakdown', () => {
  it('buckets each sent recipient into exactly one mutually-exclusive category, by severity', () => {
    const rows = [
      row({ recipientId: 'ignored' }),
      row({ recipientId: 'opened-only', opened: true }),
      row({ recipientId: 'clicked', opened: true, clicked: true }),
      row({ recipientId: 'submitted', opened: true, clicked: true, submitted: true }),
      // Reported AFTER clicking and submitting — must count only as REPORTED, never double-counted.
      row({ recipientId: 'reported-after-mistake', opened: true, clicked: true, submitted: true, reported: true }),
    ];
    const counts = computeBehaviorBreakdown(rows);
    expect(counts).toEqual({ IGNORED: 1, OPENED_ONLY: 1, CLICKED_OR_VISITED: 1, SUBMITTED: 1, REPORTED: 1 });
    const total = Object.values(counts).reduce((a, b) => a + b, 0);
    expect(total).toBe(rows.length);
  });

  it('ignores recipients the campaign never actually sent to (sent: false)', () => {
    const counts = computeBehaviorBreakdown([row({ sent: false, opened: true })]);
    const total = Object.values(counts).reduce((a, b) => a + b, 0);
    expect(total).toBe(0);
  });
});

describe('buildKpis — open detected vs inferred split', () => {
  it('separates a detected open (pixel fired) from an inferred one (click with no pixel, e.g. image-blocking clients)', () => {
    const rows = [
      row({ recipientId: 'detected', opened: true, clicked: false }),
      row({ recipientId: 'inferred', opened: false, clicked: true }),
    ];
    const kpis = buildKpis(rows);
    expect(kpis.openDetectedUnique).toBe(1);
    expect(kpis.openInferredUnique).toBe(1);
    expect(kpis.openRate).toBe(1); // both still count toward the unique "opened" total
  });
});

describe('reports after a mistake (report order)', () => {
  it('keeps every report in the report rate, but counts the mistake as the outcome and says how many reported afterwards', () => {
    const rows = [
      row({ opened: true, reported: true }),
      row({ recipientId: 'r2', opened: true, clicked: true, submitted: true, reported: true, reportedAfterFailure: true }),
    ];
    const kpis = buildKpis(rows);
    expect(kpis.reportedUnique).toBe(2);
    expect(kpis.reportedAfterFailureUnique).toBe(1);
    expect(computeBehaviorBreakdown(rows)).toMatchObject({ REPORTED: 1, SUBMITTED: 1 });
    expect(kpis.awarenessScore).toBe(60); // (100 + 20) / 2
  });
});

describe('insights are not drawn from a sample too small to support them', () => {
  const kpis = (over: object) => ({ clickRate: 0.5, submissionRate: 0.3, reportRate: 0, sent: 3, awarenessScore: 40, ...over }) as ReturnType<typeof buildKpis>;
  it('returns nothing under 10 sends, whatever the rates', () => {
    expect(buildInsights(kpis({ sent: 9 }), 90, 40)).toEqual([]);
    expect(buildInsights(kpis({ sent: 10 }), null).length).toBeGreaterThan(0);
  });
  it('does not compare with a previous campaign that is itself too small', () => {
    expect(buildInsights(kpis({ sent: 40, clickRate: 0, submissionRate: 0, reportRate: 1, awarenessScore: 40 }), 90, 4).some((i) => i.includes('Baisse'))).toBe(false);
    expect(buildInsights(kpis({ sent: 40, clickRate: 0, submissionRate: 0, reportRate: 1, awarenessScore: 40 }), 90, 36).some((i) => i.includes('Baisse'))).toBe(true);
  });
  it('words nothing as "significatif" or "particulièrement" any more: it states a figure against a threshold', () => {
    const text = buildInsights(kpis({ sent: 40, awarenessScore: 90 }), 40, 40).join(' ');
    expect(text).not.toMatch(/significati|particulièrement|recommandée|réflexe/);
  });
});

describe('score conventions', () => {
  const camp = (id: string, recipients: number, spread: Parameters<typeof recipientsOf>[0]['spread']) => recipientsOf({ id, name: id, startedAt: '2026-10-01T10:00:00Z', landing: true, recipients, spread });

  it('the score of a period is the mean of ALL the sends, i.e. the campaign scores weighted by their sends — not their simple mean', () => {
    const big = camp('big', 36, { clicked: 12, openedOnly: 10 });
    const tiny = camp('tiny', 3, { submitted: 3 });
    const sBig = buildKpis(big).awarenessScore;
    const sTiny = buildKpis(tiny).awarenessScore;
    const whole = buildKpis([...big, ...tiny]).awarenessScore;
    const weighted = Math.round((sBig * 36 + sTiny * 3) / 39);
    const simple = Math.round((sBig + sTiny) / 2);
    expect(Math.abs(whole - weighted)).toBeLessThanOrEqual(1); // rounding of each campaign score only
    expect(Math.abs(whole - simple)).toBeGreaterThan(5); // the two conventions really differ here
  });

  it('property: the period score equals the sends-weighted mean of campaign scores within rounding, for many compositions', () => {
    let seed = 11;
    const rnd = (max: number) => { seed = (seed * 1103515245 + 12345) % 2147483648; return seed % (max + 1); };
    for (let run = 0; run < 100; run += 1) {
      const sets = [camp('a', 5 + rnd(60), { clicked: rnd(5), reportedFirst: rnd(5), openedOnly: rnd(5) }), camp('b', 5 + rnd(60), { submitted: rnd(3), clickedThenReported: rnd(4) }), camp('c', 5 + rnd(60), { reportedFirst: rnd(8) })];
      const total = sets.reduce((n, s) => n + s.length, 0);
      const weighted = sets.reduce((sum, s) => sum + buildKpis(s).awarenessScore * s.length, 0) / total;
      // Each campaign score is rounded to a whole number (±0.5), then the whole is rounded again (±0.5).
      expect(Math.abs(buildKpis(sets.flat()).awarenessScore - weighted)).toBeLessThanOrEqual(1.01);
    }
  });

  it('exposes the version of the scale and how much the score leans on the open pixel', () => {
    const rows = camp('x', 20, { openedOnly: 10, reportedFirst: 10 });
    const k = buildKpis(rows);
    expect(k.scoreModel).toBe('AWS_V1');
    // 10 sends scored 75 (detected open) would score 90 without the pixel: the mean goes from 87.5 (88) to 95.
    expect(k.awarenessScore).toBe(88);
    expect(k.awarenessScoreIgnoringOpens).toBe(95);
    expect(buildKpis(camp('y', 10, { reportedFirst: 10 })).awarenessScoreIgnoringOpens).toBe(100);
  });
});

describe('people, timing and the submission base', () => {
  it('counts distinct people, not sends, and gives the repeat-clicker count only when the population clears the threshold', () => {
    const a = recipientsOf({ id: 'a', name: 'a', startedAt: '2026-10-01T10:00:00Z', landing: true, recipients: 8, spread: { clicked: 4, reportedFirst: 2 } });
    const b = recipientsOf({ id: 'b', name: 'b', startedAt: '2026-10-10T10:00:00Z', landing: true, recipients: 8, spread: { reportedFirst: 2, clicked: 2 } });
    const people = computePeopleStats([...a, ...b], 5)!;
    expect(people.distinct).toBe(8);
    expect(people.clickedAtLeastOnce).toBe(4);
    expect(people.clickedInSeveralCampaigns).toBe(2);
    expect(computePeopleStats([...a, ...b], 9)!.clickedInSeveralCampaigns).toBeNull();
  });

  it('computes reaction delays from the send, only from five observations', () => {
    const rows = recipientsOf({ id: 't', name: 't', startedAt: '2026-10-01T10:00:00Z', landing: true, recipients: 10, spread: { clicked: 6 }, clickDelays: [2, 4, 6, 30, 90, 400] });
    const t = computeTimingStats(rows)!;
    expect(t.clicks).toBe(6);
    expect(t.clickMedianMinutes).toBe(18);
    expect(t.clickWithinHourShare).toBeCloseTo(4 / 6, 5);
    expect(t.reportMedianMinutes).toBeNull();
    expect(computeTimingStats(recipientsOf({ id: 't', name: 't', startedAt: '2026-10-01T10:00:00Z', landing: true, recipients: 4, spread: { clicked: 4 }, clickDelays: [1, 2, 3, 4] }))).toBeNull();
  });

  it('only the sends of campaigns with a page to type on can show a submission', () => {
    const withPage = recipientsOf({ id: 'p', name: 'p', startedAt: '2026-10-01T10:00:00Z', landing: true, recipients: 10, spread: {} });
    const noPage = recipientsOf({ id: 'n', name: 'n', startedAt: '2026-10-01T10:00:00Z', landing: false, recipients: 25, spread: {} });
    expect(submissionMeasurableSends([...withPage, ...noPage])).toBe(10);
  });

  it('splits reports by timing: before any click, after a click, after a submission', () => {
    const rows = recipientsOf({ id: 'r', name: 'r', startedAt: '2026-10-01T10:00:00Z', landing: true, recipients: 12, spread: { reportedFirst: 3, clickedThenReported: 2, submittedThenReported: 1 } });
    expect(computeReactionDetail(rows)).toEqual({ reportedFirst: 3, reportedAfterClick: 2, reportedAfterSubmit: 1 });
  });
});
