import { describe, expect, it } from 'vitest';
import { attentionRank, audienceText, cadenceText, nextSend, type ScheduleInput } from './program-schedule';

const now = new Date('2026-10-24T12:00:00Z');
const base: ScheduleInput = { status: 'ACTIVE', frequency: 'MONTHLY', nextRunAt: '2026-11-17T17:00:00Z', startAt: '2026-09-17T16:59:00Z', timezone: 'Europe/Paris', runHour: 18, hasPendingProposal: false };

describe('next send of an automation', () => {
  it('shows the saved next run in the program’s time zone, with the hour', () => {
    const s = nextSend(base, now, false);
    expect(s).toMatchObject({ kind: 'scheduled', zone: 'Europe/Paris' });
    expect(s.kind === 'scheduled' && s.when).toBe('mar. 17 nov., 18:00');
  });
  it('shows a proposal made by « Lancer maintenant » on a draft or paused program as waiting for a decision', () => {
    expect(nextSend({ ...base, status: 'DRAFT', hasPendingProposal: true, nextRunAt: null }, now, false)).toEqual({ kind: 'proposal' });
    expect(nextSend({ ...base, status: 'PAUSED', hasPendingProposal: true, nextRunAt: null }, now, false)).toEqual({ kind: 'proposal' });
  });
  it('never presents the retry slot of a pending proposal as a campaign', () => {
    expect(nextSend({ ...base, hasPendingProposal: true, nextRunAt: '2026-10-24T12:05:00Z' }, now, false)).toEqual({ kind: 'proposal' });
  });
  it('says a program is blocked by the organisation-wide suspension, even with a date', () => {
    expect(nextSend(base, now, true)).toEqual({ kind: 'blocked' });
  });
  it('a paused program has no next send; a draft only the first one planned, if still to come', () => {
    expect(nextSend({ ...base, status: 'PAUSED', nextRunAt: null }, now, false)).toEqual({ kind: 'paused' });
    expect(nextSend({ ...base, status: 'DRAFT', nextRunAt: null }, now, false)).toEqual({ kind: 'draft', firstAt: null, zone: 'Europe/Paris' });
    expect(nextSend({ ...base, status: 'DRAFT', nextRunAt: null, startAt: '2026-11-03T08:00:00Z' }, now, false)).toMatchObject({ kind: 'draft', firstAt: 'mar. 3 nov., 09:00' });
  });
  it('flags an early retest', () => {
    expect(nextSend({ ...base, nextRunIsRetestFollowUp: true }, now, false)).toMatchObject({ retest: true });
  });
});

describe('wording and order', () => {
  it('says the cadence and the audience in words', () => {
    expect(cadenceText(base)).toBe('Chaque mois, à 18 h (heure de Paris)');
    expect(audienceText({ audienceType: 'ALL_EMPLOYEES', groupName: null, audienceCount: 12 })).toBe('Toute l’organisation · 12 personnes');
    expect(audienceText({ audienceType: 'GROUP', groupName: 'Compta', audienceCount: 1 })).toBe('Compta · 1 personne');
  });
  it('puts what waits for a decision first, then the soonest run, then paused and drafts', () => {
    const list = [
      { ...base, status: 'DRAFT' as const, nextRunAt: null },
      { ...base, nextRunAt: '2026-12-01T08:00:00Z' },
      { ...base, hasPendingProposal: true },
      { ...base, status: 'PAUSED' as const, nextRunAt: null },
      { ...base, nextRunAt: '2026-11-02T08:00:00Z' },
    ];
    const sorted = [...list].sort((a, b) => { const [ra, ta] = attentionRank(a, false); const [rb, tb] = attentionRank(b, false); return ra - rb || ta - tb; });
    expect(sorted.map((p) => (p.hasPendingProposal ? 'proposal' : `${p.status}:${p.nextRunAt?.slice(5, 10) ?? '-'}`))).toEqual(['proposal', 'ACTIVE:11-02', 'ACTIVE:12-01', 'PAUSED:-', 'DRAFT:-']);
  });
});
