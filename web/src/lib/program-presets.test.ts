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
  it('targets the groups of the link, as a whole, not « people at risk »', () => {
    const a = '3f0c6b1e-5d4a-4c7e-9b0a-1d2e3f405162';
    const b = '5b1d2e3f-4a5c-4d6e-8f70-91a2b3c4d5e6';
    expect(presetFromQuery(q(`preset=report&group=${a}&group=${b}&group=${a}&group=nope`))).toMatchObject({ riskFocus: false, employeeIds: [], groupIds: [a, b] });
  });
  it('keeps « people at risk » when no group id survives', () => {
    expect(presetFromQuery(q('preset=report&group=../x'))).toMatchObject({ riskFocus: true, groupIds: [] });
  });
  it('lets one person win over groups', () => {
    const id = '3f0c6b1e-5d4a-4c7e-9b0a-1d2e3f405162';
    expect(presetFromQuery(q(`preset=report&employee=${id}&group=${id}`))).toMatchObject({ employeeIds: [id], groupIds: [], riskFocus: false });
  });
  it('caps the number of groups taken from a link', () => {
    const many = Array.from({ length: 80 }, (_, i) => `group=00000000-0000-4000-8000-${String(i).padStart(12, '0')}`).join('&');
    expect(presetFromQuery(q(`preset=report&${many}`))!.groupIds).toHaveLength(50);
  });
});
