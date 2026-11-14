import { describe, expect, it } from 'vitest';
import { presetFromQuery } from './program-presets';

const q = (s: string) => new URLSearchParams(s);

describe('presetFromQuery', () => {
  it('ignores an unknown or missing preset', () => {
    expect(presetFromQuery(q('create=1'))).toBeNull();
    expect(presetFromQuery(q('preset=other'))).toBeNull();
  });
  it('targets the people at risk when no person is given', () => {
    const preset = presetFromQuery(q('create=1&preset=recognize'))!;
    expect(preset.riskFocus).toBe(true);
    expect(preset.employeeIds).toEqual([]);
    expect(preset.name).toContain('leurres');
  });
  it('targets exactly one person when an id is given', () => {
    const id = '3f0c6b1e-5d4a-4c7e-9b0a-1d2e3f405162';
    expect(presetFromQuery(q(`preset=report&employee=${id}`))).toMatchObject({ riskFocus: false, employeeIds: [id] });
  });
  it('drops an id that is not an id', () => {
    expect(presetFromQuery(q('preset=credentials&employee=../../x'))).toMatchObject({ riskFocus: true, employeeIds: [] });
  });
});
