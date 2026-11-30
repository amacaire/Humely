import { describe, expect, it } from 'vitest';
import { badgeText, bellLabel, calendarDaysAgo, countLabel, dayGroupOf, formatAbsolute, formatRelativeTime, groupByDay, notificationHeadline, parseReportReady, safeLink, stateLabel, TYPE_LABEL, unreadSummary } from './notifications';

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
  // Local noon, so that no case sits on a midnight whatever the machine's time zone.
  const at = (day: number, hour = 12, minute = 0) => new Date(2026, 10, day, hour, minute).toISOString();
  const now = new Date(2026, 10, 15, 12, 0).getTime();
  it('says how long ago, in the unit that is useful', () => {
    expect(formatRelativeTime(new Date(now - 20_000).toISOString(), now)).toBe('à l’instant');
    expect(formatRelativeTime(new Date(now - 45 * 60_000).toISOString(), now)).toBe('il y a 45 min');
    expect(formatRelativeTime(at(15, 11, 0), now)).toBe('il y a 1 heure');
    expect(formatRelativeTime(at(15, 7, 0), now)).toBe('il y a 5 heures');
  });
  it('follows the calendar for the days: yesterday, then days up to six', () => {
    expect(formatRelativeTime(at(14, 23, 30), now)).toBe('hier');
    expect(formatRelativeTime(at(14, 1, 0), now)).toBe('hier');
    expect(formatRelativeTime(at(12, 18, 0), now)).toBe('il y a 3 jours');
    expect(formatRelativeTime(at(9, 12, 0), now)).toBe('il y a 6 jours');
  });
  it('gives a date from a week on, with the year only when it is not this year', () => {
    expect(formatRelativeTime(at(8, 12, 0), now)).not.toMatch(/il y a/);
    expect(formatRelativeTime(new Date(2026, 9, 12).toISOString(), now)).not.toMatch(/2026/);
    expect(formatRelativeTime(new Date(2025, 9, 12).toISOString(), now)).toMatch(/2025/);
  });
  it('never says "in the future" for a clock a little ahead of the server', () => {
    expect(formatRelativeTime(new Date(now + 90_000).toISOString(), now)).toBe('à l’instant');
    expect(calendarDaysAgo(new Date(now + 3 * 86_400_000).toISOString(), now)).toBe(0);
  });
  it('gives the exact moment for the tooltip', () => {
    expect(formatAbsolute('2026-11-04T12:14:00Z')).toMatch(/2026/);
  });
  it('groups a newest-first list by calendar day, only the neighbours together', () => {
    const items = [at(15, 9), at(15, 8), at(14, 22), at(11, 12), at(2, 12)].map((updatedAt, id) => ({ id, updatedAt }));
    expect(groupByDay(items, now).map((g) => [g.key, g.items.length])).toEqual([['today', 2], ['yesterday', 1], ['week', 1], ['older', 1]]);
    expect(groupByDay([], now)).toEqual([]);
    expect(dayGroupOf(at(9, 12), now)).toBe('week');
    expect(dayGroupOf(at(8, 12), now)).toBe('older');
  });
});

describe('parseReportReady', () => {
  const title = 'Rapport prêt : « Notification d’activité CRM — novembre 2026 »';
  it('reads the campaign and the figures from the sentences the server wrote', () => {
    expect(parseReportReady({ type: 'CAMPAIGN_REPORT_READY', title, body: '0 % ont cliqué, 0 % ont signalé (2 destinataires).' })).toEqual({ campaignName: 'Notification d’activité CRM — novembre 2026', figures: { clickRate: 0, reportRate: 0, recipients: 2 } });
    expect(parseReportReady({ type: 'CAMPAIGN_REPORT_READY', title, body: '100 % ont cliqué, 50 % ont signalé (1 destinataire).' }).figures).toEqual({ clickRate: 100, reportRate: 50, recipients: 1 });
    expect(parseReportReady({ type: 'CAMPAIGN_REPORT_READY', title, body: '12 % ont cliqué, 3 % ont signalé.' }).figures).toEqual({ clickRate: 12, reportRate: 3, recipients: null });
  });
  it('keeps a quotation mark inside the campaign name', () => {
    expect(parseReportReady({ type: 'CAMPAIGN_REPORT_READY', title: 'Rapport prêt : « Le « test » 2 »', body: null }).campaignName).toBe('Le « test » 2');
  });
  it('shows the text as written for any other wording or type, and invents nothing', () => {
    expect(parseReportReady({ type: 'CAMPAIGN_REPORT_READY', title, body: 'Les résultats définitifs de cette campagne sont disponibles.' }).figures).toBeNull();
    expect(parseReportReady({ type: 'CAMPAIGN_REPORT_READY', title: 'Autre titre', body: null })).toEqual({ campaignName: null, figures: null });
    expect(parseReportReady({ type: 'SENTINEL_ATTENTION', title, body: '0 % ont cliqué, 0 % ont signalé (2 destinataires).' })).toEqual({ campaignName: null, figures: null });
  });
});

describe('unreadSummary', () => {
  it('says how many wait and how many are critical, or that all is read', () => {
    expect(unreadSummary(0, 0)).toBe('Tout est lu');
    expect(unreadSummary(1, 0)).toBe('1 non lue');
    expect(unreadSummary(28, 0)).toBe('28 non lues');
    expect(unreadSummary(28, 1)).toBe('28 non lues · 1 critique');
    expect(unreadSummary(28, 3)).toBe('28 non lues · 3 critiques');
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

describe('notificationHeadline', () => {
  it('names the campaign once and what happened above it', () => {
    expect(notificationHeadline({ type: 'CAMPAIGN_REPORT_READY', title: 'Rapport prêt : « TESTTT — 16 novembre 2026 »', body: null })).toEqual({ title: 'TESTTT — 16 novembre 2026', event: 'Rapport prêt' });
    expect(notificationHeadline({ type: 'CAMPAIGN_COMPLETED', title: 'Campagne « Dropbox — octobre 2026 » terminée', body: null })).toEqual({ title: 'Dropbox — octobre 2026', event: 'Campagne terminée' });
  });
  it('keeps a quotation mark inside a campaign name', () => {
    expect(notificationHeadline({ type: 'CAMPAIGN_COMPLETED', title: 'Campagne « Le « test » » terminée', body: null }).title).toBe('Le « test »');
  });
  it('shows any other wording as written, with the type as the event', () => {
    expect(notificationHeadline({ type: 'CAMPAIGN_COMPLETED', title: 'Autre phrase', body: null })).toEqual({ title: 'Autre phrase', event: 'Campagne terminée' });
    expect(notificationHeadline({ type: 'SENTINEL_ATTENTION', title: 'Sentinel : la collecte a échoué', body: null })).toEqual({ title: 'Sentinel : la collecte a échoué', event: 'Sentinel' });
  });
});
