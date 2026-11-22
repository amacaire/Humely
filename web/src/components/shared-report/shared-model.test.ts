import { describe, expect, it } from 'vitest';
import { buildIndicators, type PositiveFact, type SamplePolicy, type Thresholds, type VerdictView } from '../campaign-report/report-model';
import { headlineOf, lessonsOf, periodOf, readingOf } from './shared-model';

const T: Thresholds = { HIGH_CLICK_RATE: 0.25, HIGH_SUBMISSION_RATE: 0.1, LOW_REPORT_RATE: 0.15, GROUP_DEVIATION: 0.15, SCORE_CHANGE: 8 };
const P: SamplePolicy = { insufficientBelow: 10, reliableFrom: 30 };

const indicators = (k: Partial<{ sent: number; clickRate: number; clickedUnique: number; submissionRate: number; submittedUnique: number; reportRate: number; reportedUnique: number }>, measurable: number | null = 48) =>
  buildIndicators({ kpis: { sent: 48, clickRate: 0.292, clickedUnique: 14, submissionRate: 0.104, submittedUnique: 5, reportRate: 0.292, reportedUnique: 14, ...k }, submissionMeasurable: measurable }, T, P);

describe('readingOf', () => {
  it('says what each indicator says, from the same states as the figures', () => {
    expect(readingOf(indicators({}))).toEqual({ clicks: 'many', credentials: 'some', reports: 'good' });
    expect(readingOf(indicators({ clickRate: 0.1, clickedUnique: 5, submissionRate: 0, submittedUnique: 0, reportRate: 0.05, reportedUnique: 2 })))
      .toEqual({ clicks: 'few', credentials: 'none', reports: 'low' });
  });

  it('keeps a real zero apart from a missing figure', () => {
    expect(readingOf(indicators({ clickRate: 0, clickedUnique: 0, reportRate: 0, reportedUnique: 0 }))).toMatchObject({ clicks: 'none', reports: 'none' });
    expect(readingOf(indicators({ submissionRate: 0, submittedUnique: 0 }, 0))?.credentials).toBe('unmeasured');
  });

  it('judges nothing on a sample too small to read', () => {
    expect(readingOf(indicators({ sent: 6 }))).toBeNull();
  });

  it('judges nothing while the API cutoffs are not there', () => {
    expect(readingOf(buildIndicators({ kpis: { sent: 48, clickRate: 0.3, clickedUnique: 14, submissionRate: 0.1, submittedUnique: 5, reportRate: 0.3, reportedUnique: 14 }, submissionMeasurable: 48 }, null, null))).toBeNull();
  });
});

describe('headlineOf', () => {
  const view = (kind: VerdictView['kind']): VerdictView => ({ kind, tone: 'neutral', points: 1 });
  it('does not read bleaker than the data: something to build on is said as such', () => {
    expect(headlineOf(view('watch'), true)).toBe('mixed');
    expect(headlineOf(view('watch'), false)).toBe('watch');
  });
  it('keeps the other verdicts as they are', () => {
    expect(headlineOf(view('good'), true)).toBe('good');
    expect(headlineOf(view('alert'), true)).toBe('alert');
    expect(headlineOf(view('indicative'), false)).toBe('indicative');
  });
});

describe('periodOf', () => {
  it('is a range for a finished campaign, a start for a running one, nothing without dates', () => {
    expect(periodOf({ status: 'COMPLETED', startedAt: '2026-11-01T08:00:00Z', completedAt: '2026-11-08T08:00:00Z' }).kind).toBe('range');
    expect(periodOf({ status: 'RUNNING', startedAt: '2026-11-01T08:00:00Z', completedAt: null }).kind).toBe('since');
    expect(periodOf({ status: 'DRAFT', startedAt: null, completedAt: null }).kind).toBe('none');
  });
});

describe('lessonsOf', () => {
  const noError: PositiveFact = { id: 'no-error', count: 34, total: 48 };
  const noCredentials: PositiveFact = { id: 'no-credentials', total: 48 };
  const lessons = (k: Parameters<typeof indicators>[0], extra: Partial<Parameters<typeof lessonsOf>[0]> = {}) => {
    const reading = readingOf(indicators(k));
    return lessonsOf({ reading, reportedUnique: k.reportedUnique ?? 14, submittedUnique: k.submittedUnique ?? 5, split: { before: 11, after: 3 }, facts: [noError], ...extra });
  };
  const ids = (l: { id: string }[]) => l.map((x) => x.id);

  it('turns the figures into interpretations: what works, what needs attention', () => {
    const { positives, vigilance } = lessons({});
    expect(ids(positives)).toEqual(['reports-good', 'no-error']);
    expect(ids(vigilance)).toEqual(['credentials-some', 'clicks-many']);
  });

  it('says how many of the reports came before a click, and how many after', () => {
    const good = lessons({}).positives.find((l) => l.id === 'reports-good');
    expect(good).toEqual({ id: 'reports-good', count: 14, before: 11, late: 3 });
    expect(lessons({}, { split: null }).positives.find((l) => l.id === 'reports-good')).toMatchObject({ before: null, late: 0 });
  });

  it('does not say "most did not click" when few clicked: it would only repeat the first line', () => {
    const { positives } = lessons({ clickRate: 0.1, clickedUnique: 5, submissionRate: 0, submittedUnique: 0 }, { facts: [noError, noCredentials] });
    expect(ids(positives)).toEqual(['reports-good', 'clicks-low', 'credentials-none']);
  });

  it('names a missing reflex without calling it a fault', () => {
    expect(ids(lessons({ reportRate: 0.05, reportedUnique: 2 }).vigilance)).toContain('reports-low');
    expect(ids(lessons({ reportRate: 0, reportedUnique: 0 }).vigilance)).toContain('reports-none');
  });

  it('keeps a real "none" apart from "not measured": no credential line when typing was not possible', () => {
    const reading = readingOf(indicators({ submissionRate: 0, submittedUnique: 0 }, 0));
    const out = lessonsOf({ reading, reportedUnique: 14, submittedUnique: 0, split: null, facts: [noCredentials] });
    expect(ids(out.positives)).not.toContain('credentials-none');
    expect(ids(out.vigilance)).not.toContain('credentials-some');
  });

  it('concludes nothing from a sample too small to read', () => {
    expect(lessonsOf({ reading: readingOf(indicators({ sent: 6 })), reportedUnique: 1, submittedUnique: 1, split: null, facts: [] })).toEqual({ positives: [], vigilance: [] });
  });
});
