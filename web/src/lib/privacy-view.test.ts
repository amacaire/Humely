import { describe, expect, it } from 'vitest';
import { daysUntil, exportFileName, exposureProgressView, formatBytes, graceElapsed, observationConsequence, retentionLabel, shortensRetention, summariseExport, thresholdExample } from './privacy-view';

describe('thresholdExample', () => {
  it('hides the size just under the threshold and shows the threshold itself', () => {
    expect(thresholdExample(5)).toEqual({ hidden: 4, shown: 5 });
    expect(thresholdExample(3)).toEqual({ hidden: 2, shown: 3 });
    expect(thresholdExample(1)).toEqual({ hidden: 1, shown: 1 });
  });
});

describe('observationConsequence / retentionLabel', () => {
  it('says what a short window gives up and what a long one costs', () => {
    expect(observationConsequence(2)).toContain('absentes');
    expect(observationConsequence(7)).toContain('équilibre');
    expect(observationConsequence(21)).toContain('longue');
    expect(observationConsequence(60)).toContain('très longue');
  });
  it('words the retention', () => {
    expect(retentionLabel(null)).toBe('Jusqu’à l’effacement de la personne');
    expect(retentionLabel(12)).toBe('12 mois');
  });
});

describe('shortensRetention', () => {
  it('flags a limit that did not exist, or a shorter one — never a longer one or a removal', () => {
    expect(shortensRetention(null, 12)).toBe(true);
    expect(shortensRetention(24, 12)).toBe(true);
    expect(shortensRetention(12, 24)).toBe(false);
    expect(shortensRetention(12, null)).toBe(false);
    expect(shortensRetention(12, 12)).toBe(false);
  });
});

describe('summariseExport', () => {
  const file = { exportedAt: '2026-11-30T10:00:00Z', organization: { id: 'o' }, members: [1, 2], employees: [1, 2, 3], groups: [1], campaigns: [], trainingAssignments: [1, 2, 3, 4] };
  it('counts what the file really holds', () => {
    expect(summariseExport(file)).toEqual({ exportedAt: '2026-11-30T10:00:00Z', organization: true, members: 2, employees: 3, groups: 1, campaigns: 0, trainingAssignments: 4 });
  });
  it('does not treat an unexpected answer as an export', () => {
    expect(summariseExport(null)).toBeNull();
    expect(summariseExport({ members: [] })).toBeNull();
    expect(summariseExport('ok')).toBeNull();
  });
});

describe('export file name and size', () => {
  it('slugs the organisation name and dates the file', () => {
    expect(exportFileName('Acme Industrie & Fils', new Date('2026-11-30T10:00:00Z'))).toBe('export-acme-industrie-fils-2026-11-30.json');
    expect(exportFileName(undefined, new Date('2026-11-30T10:00:00Z'))).toBe('export-organisation-2026-11-30.json');
  });
  it('formats sizes', () => {
    expect(formatBytes(512)).toBe('512 o');
    expect(formatBytes(2048)).toBe('2 Ko');
    expect(formatBytes(1_572_864)).toBe('1,5 Mo');
  });
});

describe('deletion period', () => {
  const now = new Date('2026-11-30T12:00:00Z');
  it('counts the days left, a started day counting as a day', () => {
    expect(daysUntil('2026-12-30T12:00:00Z', now)).toBe(30);
    expect(daysUntil('2026-12-01T00:00:00Z', now)).toBe(1);
    expect(daysUntil('2026-11-01T00:00:00Z', now)).toBe(0);
  });
  it('tells how much of the period has elapsed', () => {
    expect(graceElapsed('2026-11-15T12:00:00Z', '2026-12-15T12:00:00Z', now)).toBeCloseTo(0.5, 2);
    expect(graceElapsed('2026-11-30T12:00:00Z', '2026-12-30T12:00:00Z', now)).toBe(0);
    expect(graceElapsed('2026-10-01T00:00:00Z', '2026-10-31T00:00:00Z', now)).toBe(1);
  });
});

describe('exposureProgressView', () => {
  it('has no progress without eligible people', () => {
    expect(exposureProgressView(null).state).toBe('none');
    expect(exposureProgressView({ eligible: 0, checked: 0, unavailable: 0, pending: 0 }).state).toBe('none');
  });
  it('draws the three real parts and never counts an unavailable answer as checked', () => {
    const v = exposureProgressView({ eligible: 23, checked: 6, unavailable: 2, pending: 15 });
    expect(v.state).toBe('running');
    expect(v.checkedPct + v.unavailablePct + v.pendingPct).toBeCloseTo(100, 0);
    expect(v.unavailablePct).toBeGreaterThan(0);
  });
  it('is partial when nothing is pending but the provider did not answer for some', () => {
    expect(exposureProgressView({ eligible: 10, checked: 8, unavailable: 2, pending: 0 }).state).toBe('partial');
    expect(exposureProgressView({ eligible: 10, checked: 10, unavailable: 0, pending: 0 }).state).toBe('done');
  });
});
