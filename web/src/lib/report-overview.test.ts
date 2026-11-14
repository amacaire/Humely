import { describe, expect, it } from 'vitest';
import { submissionOnMeasurableSends } from './report-overview';

describe('submissionOnMeasurableSends', () => {
  it('rates the credentials typed on the sends that could produce them, not on every send', () => {
    expect(submissionOnMeasurableSends({ counts: { sent: 107, submitted: 2 }, submissionMeasurable: 71 })).toEqual({ rate: 2 / 71, base: 71 });
  });
  it('returns null when every send could (the plain rate is right), when nothing could, or when the report predates the base', () => {
    expect(submissionOnMeasurableSends({ counts: { sent: 107, submitted: 2 }, submissionMeasurable: 107 })).toBeNull();
    expect(submissionOnMeasurableSends({ counts: { sent: 107, submitted: 0 }, submissionMeasurable: 0 })).toBeNull();
    expect(submissionOnMeasurableSends({ counts: { sent: 107, submitted: 2 } })).toBeNull();
    expect(submissionOnMeasurableSends({ counts: null, submissionMeasurable: 5 })).toBeNull();
  });
});
