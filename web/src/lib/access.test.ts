import { describe, expect, it } from 'vitest';
import { applyLevel, effectiveFrom, levelOf, levelsFor, summarize, toGrantsRevokes, type PermissionCategory } from './access';

const reports: PermissionCategory = { key: 'reports', icon: '', label: 'Rapports', permissions: [{ key: 'reports.view', label: '' }, { key: 'reports.export', label: '' }, { key: 'reports.individual.view', label: '' }] };
const org: PermissionCategory = { key: 'organization', icon: '', label: 'Organisation', permissions: [{ key: 'organization.settings.manage', label: '' }] };

describe('levelOf', () => {
  it('reads none / view / manage / custom', () => {
    expect(levelOf(reports, new Set())).toBe('none');
    expect(levelOf(reports, new Set(['reports.view']))).toBe('view');
    expect(levelOf(reports, new Set(['reports.view', 'reports.export', 'reports.individual.view']))).toBe('manage');
    expect(levelOf(reports, new Set(['reports.view', 'reports.export']))).toBe('custom');
  });
  it('never counts person-level data as part of "Consulter"', () => {
    expect(levelOf(reports, new Set(['reports.view', 'reports.individual.view']))).toBe('custom');
  });
});

describe('levelsFor', () => {
  it('offers Consulter only when it differs from Gérer', () => {
    expect(levelsFor(reports)).toEqual(['none', 'view', 'manage']);
    expect(levelsFor(org)).toEqual(['none', 'manage']);
  });
});

describe('applyLevel', () => {
  it('sets exactly the keys of the level, leaving other modules untouched', () => {
    const next = applyLevel(reports, 'view', new Set(['reports.export', 'campaigns.view']));
    expect([...next].sort()).toEqual(['campaigns.view', 'reports.view']);
  });
  it('never touches a key the acting person cannot edit', () => {
    const next = applyLevel(reports, 'manage', new Set(), new Set(['reports.view', 'reports.export']));
    expect(next.has('reports.individual.view')).toBe(false);
    expect(next.has('reports.export')).toBe(true);
  });
});

describe('toGrantsRevokes / effectiveFrom', () => {
  it('derives additions and removals relative to the baseline, and round-trips', () => {
    const baseline = ['a', 'b'];
    const desired = new Set(['b', 'c']);
    const { grants, revokes } = toGrantsRevokes(baseline, desired);
    expect(grants).toEqual(['c']);
    expect(revokes).toEqual(['a']);
    expect([...effectiveFrom(baseline, grants, revokes)].sort()).toEqual(['b', 'c']);
  });
  it('an unchanged set means no adjustment at all', () => {
    expect(toGrantsRevokes(['a'], new Set(['a']))).toEqual({ grants: [], revokes: [] });
  });
});

describe('summarize', () => {
  it('groups modules by level in plain language', () => {
    expect(summarize([reports, org], new Set(['reports.view', 'organization.settings.manage']))).toEqual({ manage: ['Organisation'], view: ['Rapports'], partial: [] });
  });
});
