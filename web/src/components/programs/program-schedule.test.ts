import { describe, expect, it } from 'vitest';
import { attentionRank, audienceSummary, audienceText, cadencePhrase, cadenceText, formatNextRun, modeSummary, nextSend, soonestSession, statusCounts, zoneLabel, type ScheduleInput } from './program-schedule';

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

describe('the programmes page, in words', () => {
  it('says the cadence the way a person would, with the hour', () => {
    expect(cadencePhrase({ frequency: 'MONTHLY', runHour: 14 })).toBe('Tous les mois à 14 h');
    expect(cadencePhrase({ frequency: 'BIWEEKLY', runHour: 23 })).toBe('Toutes les 2 semaines à 23 h');
    expect(cadencePhrase({ frequency: 'WEEKLY', runHour: null })).toBe('Toutes les semaines');
    expect(cadencePhrase({ frequency: 'QUARTERLY', runHour: 9 })).toBe('Tous les trimestres à 9 h');
    expect(zoneLabel('Europe/Paris')).toBe('heure de Paris');
    expect(zoneLabel(null)).toBe('heure de Paris');
  });
  it('separates who is targeted from how many people that is', () => {
    expect(audienceSummary({ audienceType: 'ALL_EMPLOYEES', groupName: null, audienceCount: 24 })).toEqual({ who: 'Toute l’organisation', count: '24 personnes' });
    expect(audienceSummary({ audienceType: 'SELECTION', groupName: null, audienceCount: 1 })).toEqual({ who: 'Groupes et personnes choisis', count: '1 personne' });
    expect(audienceSummary({ audienceType: 'GROUP', groupName: 'Comptabilité', audienceCount: 3 }).who).toBe('Comptabilité');
  });
  it('names the two modes without jargon, for each product', () => {
    expect(modeSummary('AUTOMATIC', 'TRAINING').label).toBe('Attribution automatique');
    expect(modeSummary('MANUAL_APPROVAL', 'TRAINING').label).toBe('Validation avant chaque cycle');
    expect(modeSummary('MANUAL_APPROVAL', 'SIMULATION').label).toBe('Validation avant chaque envoi');
    expect(modeSummary('MANUAL_APPROVAL', 'TRAINING').hint).toContain('sans votre accord');
  });
  it('formats a next run in the programme’s own zone, with a calendar-day relative part', () => {
    const now = new Date('2026-11-25T08:00:00Z'); // 09:00 in Paris
    expect(formatNextRun('2026-11-28T12:23:00Z', 'Europe/Paris', now)).toEqual({ day: 'sam. 28 nov.', dayLong: 'samedi 28 novembre', time: '13 h 23', relative: 'dans 3 jours' });
    expect(formatNextRun('2026-11-26T13:00:00Z', 'Europe/Paris', now)).toMatchObject({ time: '14 h', relative: 'demain' });
    expect(formatNextRun('2026-11-25T21:00:00Z', 'Europe/Paris', now)).toMatchObject({ time: '22 h', relative: 'aujourd’hui' });
    // 23:30 UTC on the 25th is already the 26th in Paris: "demain", not "aujourd’hui".
    expect(formatNextRun('2026-11-25T23:30:00Z', 'Europe/Paris', now).relative).toBe('demain');
  });
  it('counts the programmes in each state, archived ones apart', () => {
    expect(statusCounts([{ status: 'ACTIVE' }, { status: 'ACTIVE' }, { status: 'PAUSED' }, { status: 'DRAFT' }, { status: 'ARCHIVED' }, { status: 'COMPLETED' }])).toEqual({ ACTIVE: 2, PAUSED: 1, DRAFT: 1, ARCHIVED: 1, running: 5 });
  });
  it('picks the programme that really runs first — never a paused one, a blocked one or one waiting for a decision', () => {
    const mk = (id: string, over: Partial<ScheduleInput>) => ({ ...base, id, name: id, ...over });
    const list = [mk('late', { nextRunAt: '2026-12-01T10:00:00Z' }), mk('soon', { nextRunAt: '2026-11-01T10:00:00Z' }), mk('paused', { status: 'PAUSED', nextRunAt: '2026-10-25T10:00:00Z' }), mk('waiting', { hasPendingProposal: true, nextRunAt: '2026-10-25T10:00:00Z' })];
    expect(soonestSession(list, now, false)?.program.id).toBe('soon');
    expect(soonestSession(list, now, true)).toBeNull();
    expect(soonestSession([mk('p', { status: 'PAUSED' })], now, false)).toBeNull();
  });
});
