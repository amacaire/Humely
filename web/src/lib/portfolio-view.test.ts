import { describe, expect, it } from 'vitest';
import { DEFAULT_FILTERS, activityLabel, campaignStatusLabel, createdLabel, riskText, statusActions, hasActiveFilters, subscriptionLine, toQueryString, toneOf, visibleSignals, type Filters, type PortfolioItem } from './portfolio-view';

const f = (over: Partial<Filters> = {}): Filters => ({ ...DEFAULT_FILTERS, ...over });

describe('toQueryString — only what differs from the defaults', () => {
  it('the default view has no query at all', () => {
    expect(toQueryString(DEFAULT_FILTERS)).toBe('');
  });
  it('writes each active filter once', () => {
    const q = new URLSearchParams(toQueryString(f({ search: ' acme ', status: 'ARCHIVED', subscription: 'PAYMENT_LATE', attention: true, sort: 'attention', page: 3, pageSize: 50 })));
    expect(Object.fromEntries(q)).toEqual({ search: 'acme', status: 'ARCHIVED', subscription: 'PAYMENT_LATE', attention: '1', sort: 'attention', page: '3', pageSize: '50' });
  });
  it('page 1 and the default size are not written (the same view always gives the same key)', () => {
    expect(toQueryString(f({ page: 1, pageSize: 25 }))).toBe('');
  });
  it('encodes what needs it', () => {
    expect(toQueryString(f({ search: 'a&b=c' }))).toBe('?search=a%26b%3Dc');
  });
});

describe('hasActiveFilters', () => {
  it('is about what narrows the list, not about the page or the sort', () => {
    expect(hasActiveFilters(DEFAULT_FILTERS)).toBe(false);
    expect(hasActiveFilters(f({ sort: 'created', page: 4, pageSize: 100 }))).toBe(false);
    expect(hasActiveFilters(f({ search: '  ' }))).toBe(false);
    for (const over of [{ search: 'x' }, { status: 'ALL' as const }, { subscription: 'TRIAL' as const }, { attention: true }]) expect(hasActiveFilters(f(over))).toBe(true);
  });
});

describe('signals', () => {
  const s = (code: string, severity: 'critical' | 'warning' | 'info') => ({ code, severity, label: code });
  it('maps severity to a tone', () => {
    expect([toneOf('critical'), toneOf('warning'), toneOf('info')]).toEqual(['bad', 'warn', 'neutral']);
  });
  it('shows the most urgent ones and counts the rest', () => {
    expect(visibleSignals([s('a', 'critical'), s('b', 'warning'), s('c', 'info')], 2)).toMatchObject({ hidden: 1, shown: [{ code: 'a' }, { code: 'b' }] });
    expect(visibleSignals([], 2)).toEqual({ shown: [], hidden: 0 });
    expect(visibleSignals([s('a', 'info')], 2).hidden).toBe(0);
  });
});

describe('subscriptionLine', () => {
  const NOW = new Date('2026-11-05T10:00:00Z');
  const sub = (over: Partial<NonNullable<PortfolioItem['subscription']>>) => ({ state: 'NONE' as const, status: null, plan: null, billing: null, trialEndsAt: null, currentPeriodEnd: null, ...over });
  it('says nothing to someone who is not told, or for an organisation that predates the trial', () => {
    expect(subscriptionLine(null, NOW)).toBeNull();
    expect(subscriptionLine(sub({}), NOW)).toBeNull();
  });
  it('words each state', () => {
    expect(subscriptionLine(sub({ state: 'SUBSCRIBED', currentPeriodEnd: '2026-12-01T00:00:00Z' }), NOW)).toMatch(/^Abonné · renouvellement le 1.* décembre$/);
    expect(subscriptionLine(sub({ state: 'SUBSCRIBED' }), NOW)).toBe('Abonné');
    expect(subscriptionLine(sub({ state: 'PAYMENT_LATE' }), NOW)).toBe('Paiement en retard');
    expect(subscriptionLine(sub({ state: 'TRIAL_ENDED' }), NOW)).toMatch(/Essai terminé/);
    expect(subscriptionLine(sub({ state: 'TRIAL', trialEndsAt: '2026-11-19T10:00:00Z' }), NOW)).toMatch(/Essai · 14 jours restants/);
    expect(subscriptionLine(sub({ state: 'TRIAL_ENDING', trialEndsAt: '2026-11-06T09:00:00Z' }), NOW)).toMatch(/Essai · 1 jour restant /);
  });
});

describe('createdLabel', () => {
  it('gives the date and the time of day', () => {
    expect(createdLabel('2026-03-01T09:05:00Z')).toMatch(/^créée le 1.* mars 2026 à \d{2}:\d{2}$/);
  });
});

describe('activityLabel', () => {
  const NOW = new Date('2026-11-05T10:00:00Z');
  it('says how long ago, in days', () => {
    expect(activityLabel('2026-11-05T08:00:00Z', NOW)).toBe('actif aujourd’hui');
    expect(activityLabel('2026-11-04T08:00:00Z', NOW)).toBe('actif hier');
    expect(activityLabel('2026-10-24T10:00:00Z', NOW)).toBe('actif il y a 12 jours');
  });
  it('says nothing when there is no activity to tell (or a non-manager is not told)', () => {
    expect(activityLabel(null, NOW)).toBeNull();
  });
});

describe('riskText', () => {
  it('says nothing when the person may not see the reading', () => {
    expect(riskText(null)).toBeNull();
  });
  it('words a measured level with its score and trend', () => {
    expect(riskText({ suppressed: false, score: 42, level: 'MODERATE', trend: 'IMPROVING', dataState: 'MEASURED', calculatedOn: '2026-11-04' })).toEqual({ headline: 'Niveau modéré', detail: 'score 42 · en amélioration' });
  });
  it('says plainly when there is no measure yet, or when the figure is hidden for privacy', () => {
    expect(riskText({ suppressed: false, score: null, level: null, trend: 'INSUFFICIENT_DATA', dataState: 'NO_DATA', calculatedOn: '2026-11-04' })?.headline).toBe('Pas encore mesuré');
    expect(riskText({ suppressed: true })?.headline).toBe('Masqué');
  });
});

describe('statusActions and campaignStatusLabel', () => {
  it('offers what makes sense from each status', () => {
    expect(statusActions('ACTIVE').map((a) => a.to)).toEqual(['SUSPENDED', 'ARCHIVED']);
    expect(statusActions('SUSPENDED').map((a) => a.to)).toEqual(['ACTIVE', 'ARCHIVED']);
    expect(statusActions('ARCHIVED').map((a) => a.to)).toEqual(['ACTIVE']);
    expect(statusActions('ACTIVE').every((a) => a.danger)).toBe(true);
    expect(statusActions('ARCHIVED')[0].danger).toBe(false);
  });
  it('words campaign statuses, and leaves an unknown one as it is', () => {
    expect(campaignStatusLabel('FAILED')).toBe('En échec');
    expect(campaignStatusLabel('SOMETHING_NEW')).toBe('SOMETHING_NEW');
  });
});
