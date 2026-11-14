import { describe, expect, it } from 'vitest';
import { badgeText, bellLabel, countLabel, formatAbsolute, formatRelativeTime, safeLink, stateLabel, TYPE_LABEL } from './notifications';

describe('badgeText', () => {
  it('shows nothing for zero, the number up to 99, then 99+', () => {
    expect(badgeText(0)).toBe('');
    expect(badgeText(-1)).toBe('');
    expect(badgeText(9)).toBe('9');
    expect(badgeText(33)).toBe('33');
    expect(badgeText(99)).toBe('99');
    expect(badgeText(100)).toBe('99+');
  });
});

describe('bellLabel', () => {
  it('says the count, so that a screen reader gets what the badge shows', () => {
    expect(bellLabel(0, 0)).toBe('Notifications, aucune non lue');
    expect(bellLabel(1, 0)).toBe('Notifications, 1 non lue');
    expect(bellLabel(33, 0)).toBe('Notifications, 33 non lues');
  });
  it('says when part of it is critical', () => {
    expect(bellLabel(5, 1)).toBe('Notifications, 5 non lues dont 1 critique');
    expect(bellLabel(5, 2)).toBe('Notifications, 5 non lues dont 2 critiques');
  });
});

describe('dates', () => {
  const now = new Date('2026-11-04T12:00:00Z').getTime();
  it('says how long ago, in the unit that is useful', () => {
    expect(formatRelativeTime('2026-11-04T11:59:40Z', now)).toBe('à l’instant');
    expect(formatRelativeTime('2026-11-04T11:15:00Z', now)).toBe('il y a 45 min');
    expect(formatRelativeTime('2026-11-04T07:00:00Z', now)).toBe('il y a 5 h');
    expect(formatRelativeTime('2026-11-01T12:00:00Z', now)).toBe('il y a 3 j');
  });
  it('gives a date after a week, with the year only when it is not this year', () => {
    expect(formatRelativeTime('2026-10-12T12:00:00Z', now)).not.toMatch(/2026/);
    expect(formatRelativeTime('2025-10-12T12:00:00Z', now)).toMatch(/2025/);
  });
  it('gives the exact moment for the tooltip', () => {
    expect(formatAbsolute('2026-11-04T12:14:00Z')).toMatch(/2026/);
  });
});

describe('safeLink', () => {
  it('follows a path inside the app', () => {
    expect(safeLink('/phishing-reports')).toBe('/phishing-reports');
    expect(safeLink('/campaigns/abc/report?x=1')).toBe('/campaigns/abc/report?x=1');
  });
  it('refuses anything that leaves the app, or leads nowhere', () => {
    for (const bad of ['https://evil.example', '//evil.example', '/\\evil.example', 'javascript:alert(1)', 'campaigns', '', null, undefined]) expect(safeLink(bad as string | null | undefined)).toBeNull();
  });
});

describe('row wording', () => {
  it('shows a count only for a grouped notification', () => {
    expect(countLabel(1)).toBeNull();
    expect(countLabel(12)).toBe('×12');
  });
  it('says the state and the severity, which a dot and a colour do not', () => {
    expect(stateLabel({ readAt: null, severity: 'CRITICAL', archivedAt: null })).toBe('Non lue. Critique.');
    expect(stateLabel({ readAt: '2026-11-04T10:00:00Z', severity: 'ACTION', archivedAt: null })).toBe('À traiter.');
    expect(stateLabel({ readAt: '2026-11-04T10:00:00Z', severity: 'INFO', archivedAt: '2026-11-04T11:00:00Z' })).toBe('Traitée.');
    expect(stateLabel({ readAt: '2026-11-04T10:00:00Z', severity: 'INFO', archivedAt: null })).toBe('');
  });
  it('labels every type the server can send', () => {
    expect(Object.keys(TYPE_LABEL)).toHaveLength(13); // 10 + the three commercial notices (BILLING_ATTENTION, TRIAL_ENDING, SEAT_LIMIT_REACHED)
  });
});
