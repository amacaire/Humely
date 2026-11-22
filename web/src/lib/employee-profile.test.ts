import { describe, expect, it } from 'vitest';
import { availableTabs, resolveTab, sourceWords } from './employee-profile';

describe('tabs', () => {
  it('offers only what the member may see; the history is always there', () => {
    expect(availableTabs({ trainings: true, simulations: true, settings: true })).toEqual(['trainings', 'simulations', 'changes', 'settings']);
    expect(availableTabs({ trainings: false, simulations: false, settings: false })).toEqual(['changes']);
  });
  it('keeps old links working', () => {
    const all = availableTabs({ trainings: true, simulations: true, settings: true });
    expect(resolveTab('overview', all)).toBe('trainings');
    expect(resolveTab('progress', all)).toBe('trainings');
    expect(resolveTab('campaigns', all)).toBe('simulations');
    expect(resolveTab('settings', all)).toBe('settings');
  });
  it('falls back to the first tab the member can open', () => {
    expect(resolveTab('simulations', availableTabs({ trainings: true, simulations: false, settings: true }))).toBe('trainings');
    expect(resolveTab(null, availableTabs({ trainings: false, simulations: true, settings: false }))).toBe('simulations');
    expect(resolveTab('zzz', ['changes'])).toBe('changes');
  });
});

describe('sourceWords', () => {
  const now = new Date('2026-11-13T12:00:00Z');
  it('words the origin of a record', () => {
    expect(sourceWords('MANUAL', null, now)).toBe('Ajouté à la main');
    expect(sourceWords('CSV', null, now)).toBe('Ajouté par import CSV');
    expect(sourceWords('MICROSOFT_ENTRA', '2026-11-10T12:00:00Z', now)).toBe('Synchronisé depuis Microsoft 365 il y a 3 j');
    expect(sourceWords('MICROSOFT_ENTRA', '2026-11-13T08:00:00Z', now)).toBe('Synchronisé depuis Microsoft 365 aujourd’hui');
    expect(sourceWords('MICROSOFT_ENTRA', null, now)).toBe('Synchronisé depuis Microsoft 365');
    expect(sourceWords('GOOGLE_WORKSPACE', '2026-11-12T12:00:00Z', now)).toBe('Synchronisé depuis Google Workspace hier');
    expect(sourceWords('GOOGLE_WORKSPACE', null, now)).toBe('Synchronisé depuis Google Workspace');
    expect(sourceWords('SOMETHING', null, now)).toBeNull();
  });
});
