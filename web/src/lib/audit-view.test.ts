import { describe, expect, it } from 'vitest';
import { NO_FILTER, activeFilters, actorInitials, actorName, auditQuery, isAutomatic, metadataRows, periodBounds, shortId, targetKind, targetView } from './audit-view';

describe('targets in words', () => {
  it('names the kinds the API records, and makes a readable form of an unknown one', () => {
    expect(targetKind('risk_calculation_run')).toBe('Calcul du risque');
    expect(targetKind('organization')).toBe('Organisation');
    expect(targetKind('some_new_kind')).toBe('Some new kind');
    expect(targetKind(null)).toBeNull();
  });
  it('never makes the organisation identifier a headline, and keeps a member’s name', () => {
    expect(targetView({ actorEmail: 'a@x.fr', resourceType: 'organization', resourceId: '00000000-1111', targetLabel: null })).toMatchObject({ kind: 'Organisation', name: null });
    expect(targetView({ actorEmail: 'a@x.fr', resourceType: 'user', resourceId: 'abc', targetLabel: 'Marie (m@x.fr)' })).toMatchObject({ kind: 'Membre', name: 'Marie (m@x.fr)' });
  });
  it('shortens only what is long', () => {
    expect(shortId('63ef2d00-aaaa-bbbb')).toBe('63ef2d00…');
    expect(shortId('abc')).toBe('abc');
  });
});

describe('actors', () => {
  it('tells the platform from a person', () => {
    expect(isAutomatic('system@phishaware')).toBe(true);
    expect(actorName('system@phishaware')).toBe('Plateforme');
    expect(actorName('clara@humely.io')).toBe('clara@humely.io');
  });
  it('makes initials from the address', () => {
    expect(actorInitials('marie.dupont@x.fr')).toBe('MD');
    expect(actorInitials('clara@humely.io')).toBe('CL');
  });
});

describe('periods and the query', () => {
  const now = new Date('2026-11-30T12:00:00Z');
  it('counts back from now for a preset and bounds nothing for "all"', () => {
    expect(periodBounds('7', { from: '', to: '' }, now).from).toBe('2026-11-23T12:00:00.000Z');
    expect(periodBounds('all', { from: '', to: '' }, now)).toEqual({});
  });
  it('includes the last day of a custom range (the upper bound is the start of the day after)', () => {
    const bounds = periodBounds('custom', { from: '2026-11-01', to: '2026-11-03' }, now);
    expect(new Date(bounds.to!).getTime() - new Date(bounds.from!).getTime()).toBe(3 * 86_400_000);
  });
  it('ignores an unreadable date rather than sending a wrong bound', () => expect(periodBounds('custom', { from: 'nope', to: '' }, now)).toEqual({}));
  it('writes the same filters in the same words for the list and the export', () => {
    const q = auditQuery({ ...NO_FILTER, text: ' marie  ', action: 'MFA_POLICY_CHANGED', actor: 'a@x.fr', hideAutomatic: true, period: '30' }, ['MFA_POLICY_CHANGED'], now);
    expect(q.get('q')).toBe('marie'); expect(q.get('qActions')).toBe('MFA_POLICY_CHANGED'); expect(q.get('actions')).toBe('MFA_POLICY_CHANGED');
    expect(q.get('actor')).toBe('a@x.fr'); expect(q.get('automatic')).toBe('false'); expect(q.get('from')).toBe('2026-10-31T12:00:00.000Z');
  });
  it('sends nothing when nothing is asked', () => expect(auditQuery(NO_FILTER, [], now).toString()).toBe(''));
  it('does not send a one-letter search', () => expect(auditQuery({ ...NO_FILTER, text: 'a' }, [], now).has('q')).toBe(false));
});

describe('active filters', () => {
  it('lists each narrowing filter with a worded label, none for the default state', () => {
    expect(activeFilters(NO_FILTER, (c) => c, (d) => d)).toEqual([]);
    const chips = activeFilters({ ...NO_FILTER, text: 'marie', action: 'X', period: '7', hideAutomatic: true }, (c) => `act:${c}`, (d) => d);
    expect(chips.map((c) => c.key)).toEqual(['text', 'action', 'period', 'automatic']);
    expect(chips[1].label).toBe('act:X');
  });
  it('words a custom range', () => {
    const chips = activeFilters({ ...NO_FILTER, period: 'custom', custom: { from: '2026-11-01', to: '2026-11-05' } }, (c) => c, (d) => d);
    expect(chips[0].label).toBe('Du 2026-11-01 au 2026-11-05');
  });
});

describe('metadataRows', () => {
  it('shows only scalar values really recorded, and leaves the change lines to their own display', () => {
    expect(metadataRows({ rows: 12, truncated: false, changes: { a: 1 }, nested: { x: 1 }, none: null })).toEqual([{ key: 'rows', value: '12' }, { key: 'truncated', value: 'non' }]);
    expect(metadataRows(null)).toEqual([]);
  });
});
