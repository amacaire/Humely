import { describe, expect, it } from 'vitest';
import { FILTERS, inFilter, rate, sortCampaigns, summarize, type Campaign } from './campaign-utils';

const c = (over: Partial<Campaign> & { id: string }): Campaign => ({ name: over.id, objective: 'REDUCE_CLICKS', status: 'COMPLETED', recipientCount: 10, createdAt: '2026-01-01T00:00:00Z', metrics: { sent: 10, delivered: 10, opened: 5, clicked: 2, submitted: 1, reported: 4 }, ...over });

describe('campaign list helpers', () => {
  it('a rate needs sent e-mails: a draft has no rate, not 0 %', () => {
    expect(rate(0, 0)).toBeNull();
    expect(rate(2, 10)).toBe(20);
  });
  it('groups statuses into meaningful filters', () => {
    expect(inFilter(c({ id: 'a', status: 'QUEUED' }), 'ACTIVE')).toBe(true);
    expect(inFilter(c({ id: 'a', status: 'FAILED' }), 'STOPPED')).toBe(true);
    expect(inFilter(c({ id: 'a', status: 'DRAFT' }), 'ACTIVE')).toBe(false);
    expect(FILTERS.map((f) => f.id)).toContain('ALL');
  });
  it('sorts by recency, name and rates (campaigns without a rate go last)', () => {
    const list = [c({ id: 'b', createdAt: '2026-02-01T00:00:00Z', metrics: { sent: 10, delivered: 10, opened: 0, clicked: 1, reported: 1 } }), c({ id: 'a', createdAt: '2026-03-01T00:00:00Z', metrics: { sent: 10, delivered: 10, opened: 0, clicked: 5, reported: 0 } }), c({ id: 'z', status: 'DRAFT', createdAt: '2026-04-01T00:00:00Z', metrics: { sent: 0, delivered: 0, opened: 0, clicked: 0, reported: 0 } })];
    expect(sortCampaigns(list, 'recent').map((x) => x.id)).toEqual(['z', 'a', 'b']);
    expect(sortCampaigns(list, 'name').map((x) => x.id)).toEqual(['a', 'b', 'z']);
    expect(sortCampaigns(list, 'clicks').map((x) => x.id)).toEqual(['a', 'b', 'z']);
    expect(sortCampaigns(list, 'reports').map((x) => x.id)).toEqual(['b', 'a', 'z']);
  });
  it('summarises with rates over sent e-mails only (no double-counting of people)', () => {
    const s = summarize([c({ id: '1' }), c({ id: '2', status: 'RUNNING' }), c({ id: '3', status: 'PAUSED' }), c({ id: '4', status: 'FAILED', metrics: { sent: 0, delivered: 0, opened: 0, clicked: 0, reported: 0 } }), c({ id: '5', status: 'DRAFT', metrics: { sent: 0, delivered: 0, opened: 0, clicked: 0, reported: 0 } })]);
    expect(s).toMatchObject({ active: 1, drafts: 1, failed: 1, paused: 1, sent: 30, clickRate: 20, reportRate: 40, submitRate: 10 });
    expect(summarize([]).clickRate).toBeNull();
  });
});
