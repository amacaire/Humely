import { describe, expect, it } from 'vitest';
import { behaviorFacts, buildAttention, buildRecommendations, coverageGap, judgeChange, type AttentionFacts } from './dashboard-utils';

const now = new Date('2026-09-21T10:00:00Z');
type Campaigns = NonNullable<AttentionFacts['campaigns']>;
const facts = (over: Partial<Campaigns> = {}, realReportsToQualify: AttentionFacts['realReportsToQualify'] = { count: 0, oldestAt: null }): AttentionFacts => ({
  campaigns: { failed: { count: 0, names: [] }, paused: { count: 0, top: [] }, sending: [], nextScheduled: null, drafts: 0, activeOrScheduled: false, nothingStarted: false, ...over },
  realReportsToQualify,
});
const camp = (id: string, sent = 20, recipients = 20) => ({ id, name: id, sent, recipients });

describe('dashboard attention list', () => {
  it('is empty when there is nothing to do (no invented items)', () => {
    expect(buildAttention(facts(), now)).toEqual([]);
    expect(buildAttention(undefined, now)).toEqual([]);
  });
  it('orders by urgency: failures and real reports first', () => {
    const items = buildAttention(facts({ failed: { count: 1, names: ['bad'] }, paused: { count: 1, top: [camp('p', 3)] }, sending: [camp('run', 5)], activeOrScheduled: true }, { count: 1, oldestAt: '2026-09-20T10:00:00Z' }), now);
    expect(items.map((i) => i.id)).toEqual(['failed', 'real-reports', 'paused-p', 'run-run']);
    expect(items[0].tone).toBe('alert');
  });
  it('names the real reports still waiting for a verdict and how long the oldest has waited', () => {
    const [item] = buildAttention(facts({}, { count: 2, oldestAt: '2026-09-01T00:00:00Z' }), now);
    expect(item.title).toBe('2 signalements réels à examiner');
    expect(item.detail).toContain('depuis 20 jours');
    expect(buildAttention(facts({}, { count: 0, oldestAt: null }), now)).toEqual([]);
  });
  it('sends "Reprendre" to the paused campaign itself, where its resume button is', () => {
    const items = buildAttention(facts({ paused: { count: 3, top: [{ id: 'p1', name: 'Colis', sent: 12, recipients: 40 }, camp('p2')] } }), now);
    expect(items[0]).toMatchObject({ id: 'paused-p1', title: '« Colis » est en pause', detail: '12 e-mails envoyés sur 40 avant la pause', href: '/campaigns/p1', cta: 'Reprendre' });
    expect(items.map((i) => i.href)).toEqual(['/campaigns/p1', '/campaigns/p2', '/campaigns']);
    expect(items[2].title).toBe('1 autre campagne en pause');
  });
  it('shows a sending campaign with its progress', () => {
    const [i] = buildAttention(facts({ sending: [camp('x', 10, 40)], activeOrScheduled: true }), now);
    expect(i.progress).toBe(25);
    expect(i.detail).toBe('10 e-mails envoyés sur 40');
  });
  it('announces the next scheduled campaign the API picked', () => {
    const items = buildAttention(facts({ nextScheduled: { id: 'soon', name: 'soon', scheduledAt: '2026-09-25T09:00:00Z' }, activeOrScheduled: true }), now);
    expect(items.map((i) => i.id)).toEqual(['sched-soon']);
  });
  it('suggests launching drafts only when nothing is running or scheduled', () => {
    expect(buildAttention(facts({ drafts: 1 }), now)[0].id).toBe('drafts');
    expect(buildAttention(facts({ drafts: 1, activeOrScheduled: true }), now).some((i) => i.id === 'drafts')).toBe(false);
  });
  it('lists only what the reader may see: real reports without campaign facts, and the reverse', () => {
    expect(buildAttention({ campaigns: null, realReportsToQualify: { count: 1, oldestAt: null } }, now).map((i) => i.id)).toEqual(['real-reports']);
    expect(buildAttention({ ...facts({ drafts: 2 }), realReportsToQualify: null }, now).map((i) => i.id)).toEqual(['drafts']);
  });
});

import { allocateHundred, buildVerdict, scoreLevel, summarizeReactions, trendPhrase } from './dashboard-utils';

describe('dashboard reactions', () => {
  it('always splits into exactly 100 parts, whatever the counts', () => {
    for (const counts of [[1, 1, 1], [18, 2, 5], [0, 0, 7], [333, 333, 334], [1, 0, 0, 0], [7, 11, 13, 17]]) {
      expect(allocateHundred(counts).reduce((a, b) => a + b, 0)).toBe(100);
    }
    expect(allocateHundred([0, 0, 0])).toEqual([0, 0, 0]);
  });
  it('gives the biggest remainder the leftover point (20 people: 18 / 2 / 5 -> 72 / 8 / 20)', () => {
    expect(allocateHundred([18, 2, 5])).toEqual([72, 8, 20]);
  });
  it('folds ignored + opened-only into one "no follow-up" group and keeps the order best -> worst', () => {
    const s = summarizeReactions({ IGNORED: 10, OPENED_ONLY: 8, CLICKED_OR_VISITED: 2, SUBMITTED: 5, REPORTED: 0 });
    expect(s.total).toBe(25);
    expect(s.groups.map((g) => [g.id, g.count])).toEqual([['reported', 0], ['passive', 18], ['clicked', 2], ['submitted', 5]]);
    expect(s.groups.map((g) => g.percent)).toEqual([0, 72, 8, 20]);
  });
  it('treats a missing breakdown as empty, not as a crash', () => {
    expect(summarizeReactions(null)).toEqual({ total: 0, groups: [{ id: 'reported', count: 0, percent: 0 }, { id: 'passive', count: 0, percent: 0 }, { id: 'clicked', count: 0, percent: 0 }, { id: 'submitted', count: 0, percent: 0 }] });
  });
});

describe('dashboard score reading', () => {
  it('uses the same thresholds as the campaign badges (75 / 40)', () => {
    expect([scoreLevel(100), scoreLevel(75), scoreLevel(74), scoreLevel(40), scoreLevel(39), scoreLevel(0)]).toEqual(['SOLID', 'SOLID', 'TO_REINFORCE', 'TO_REINFORCE', 'FRAGILE', 'FRAGILE']);
  });
  it('states the Reports page rates, where a compromise followed by a report still counts as a compromise', () => {
    // 20 people: 5 entered their password, 2 of them then reported — the reaction chart files those 2 under "reported".
    const chart = summarizeReactions({ IGNORED: 10, CLICKED_OR_VISITED: 2, SUBMITTED: 3, REPORTED: 5 });
    expect(chart.groups.find((g) => g.id === 'submitted')!.percent).toBe(15);
    const v = buildVerdict(40, { sent: 20, submissionRate: 0.25, clickRate: 0.35, reportRate: 0.25 });
    expect(v.headline).toBe('Vigilance à renforcer');
    expect(v.facts).toEqual(['25 % ont saisi leur mot de passe', '35 % ont cliqué', '25 % ont signalé le message']);
  });
  it('says how the compromise, click and reporting rates moved since the previous period', () => {
    const v = buildVerdict(60, { sent: 50, submissionRate: 0.08, clickRate: 0.2, reportRate: 0.3, deltas: { submissionRate: -0.04, clickRate: 0, reportRate: 0.012 } });
    expect(v.facts).toEqual(['8 % ont saisi leur mot de passe (−4 pts)', '20 % ont cliqué (stable)', '30 % ont signalé le message (+1 pt)']);
    expect(buildVerdict(60, { sent: 50, submissionRate: 0.08, clickRate: 0.2, reportRate: 0.3, deltas: { submissionRate: null, clickRate: null, reportRate: null } }).facts[0]).toBe('8 % ont saisi leur mot de passe');
  });
  it('has no facts (rather than 0 %) when nobody was measured', () => {
    expect(buildVerdict(0, null).facts).toEqual([]);
    expect(buildVerdict(0, { sent: 0, submissionRate: 0, clickRate: 0, reportRate: 0 }).facts).toEqual([]);
  });
  it('never compares with a period that had no campaign', () => {
    expect(trendPhrase(40, false, 'les 30 jours précédents').direction).toBe('none');
    expect(trendPhrase(-33, true, 'les 30 jours précédents')).toEqual({ direction: 'down', text: 'En baisse de 33 pts vs les 30 jours précédents' });
    expect(trendPhrase(0, true, 'x').direction).toBe('flat');
    expect(trendPhrase(1, true, 'x').text).toContain('1 pt ');
  });
});

import { pendingSummary, percent, waffleCaption } from './dashboard-utils';

describe('dashboard wording', () => {
  it('never calls a square "one person" unless there were exactly 100 sends', () => {
    expect(waffleCaption(100)).toBe('Sur 100 destinataires, chaque case représente une personne.');
    expect(waffleCaption(3)).toBe('3 envois sur la période, ramenés à 100 cases : chaque case vaut 1 %.');
    expect(waffleCaption(1)).toBe('1 envoi sur la période, ramené à 100 cases : chaque case vaut 1 %.');
  });
  it('says in one sentence what is being measured and when the first final results arrive', () => {
    expect(pendingSummary([{ campaignId: 'a', name: 'Colis', status: 'COMPLETED', measuredAt: '2026-10-30T10:00:00Z' }])).toBe('« Colis » est en cours de mesure, hors score : résultats définitifs le 30 octobre.');
    expect(pendingSummary([{ campaignId: 'a', name: 'Colis', status: 'PAUSED', measuredAt: null }])).toBe('« Colis » est en cours de mesure, hors score : campagne en pause.');
    const many = pendingSummary([
      { campaignId: 'a', name: 'A', status: 'RUNNING', measuredAt: null }, { campaignId: 'b', name: 'B', status: 'PAUSED', measuredAt: null },
      { campaignId: 'c', name: 'C', status: 'COMPLETED', measuredAt: '2026-11-02T10:00:00Z' }, { campaignId: 'd', name: 'D', status: 'COMPLETED', measuredAt: '2026-10-30T10:00:00Z' },
    ]);
    expect(many).toBe('4 campagnes en cours de mesure, hors score : premiers résultats définitifs le 30 octobre (dont 2 encore en cours d’envoi ou en pause).');
  });
  it('shows a share as a rounded percentage, and nothing to divide as a dash', () => {
    expect(percent(0.756)).toBe('76 %');
    expect(percent(null)).toBe('—');
  });
});

describe('reading a change as good or bad news', () => {
  it('judges by the polarity of the figure, not by the direction of the arrow', () => {
    expect(judgeChange(21, true)).toBe('better'); // vigilance score up
    expect(judgeChange(-33, false)).toBe('better'); // click rate down
    expect(judgeChange(5, false)).toBe('worse'); // password entries up
    expect(judgeChange(-1, true)).toBe('worse'); // reporting down
    expect(judgeChange(0.4, true)).toBe('same'); // rounds to zero
  });
  it('turns the period rates into the three behaviours with their judged change', () => {
    const facts = behaviorFacts({ sent: 18, submissionRate: 0.17, clickRate: 0.17, reportRate: 0, deltas: { submissionRate: -0.01, clickRate: -0.33, reportRate: 0 } });
    expect(facts.map((f) => [f.id, f.percent, f.points, f.judgement])).toEqual([['submitted', 17, -1, 'better'], ['clicked', 17, -33, 'better'], ['reported', 0, 0, 'same']]);
    expect(behaviorFacts({ sent: 5, submissionRate: 0.2, clickRate: 0.4, reportRate: 0.1 }).every((f) => f.points === null && f.judgement === null)).toBe(true);
    expect(behaviorFacts({ sent: 0, submissionRate: 0, clickRate: 0, reportRate: 0 })).toEqual([]);
    expect(behaviorFacts(null)).toEqual([]);
  });
});

describe('recommendations', () => {
  const report = 'Peu d’employés signalent les emails suspects. Rappelez la procédure de signalement lors de votre prochaine formation.';
  const covered = { population: 23, tested: 20, rate: 20 / 23 };
  it('splits the API advice into what is observed and what to do, with the page it leads to', () => {
    const [r] = buildRecommendations([report], covered);
    expect(r).toMatchObject({ id: 'report', headline: 'Peu d’employés signalent les emails suspects.', action: 'Rappelez la procédure de signalement lors de votre prochaine formation.', href: '/formations' });
  });
  it('adds coverage only when most people were never tested, and keeps at most two', () => {
    expect(coverageGap({ population: 23, tested: 7, rate: 7 / 23 })).toBe(16);
    expect(coverageGap({ population: 23, tested: 12, rate: 12 / 23 })).toBe(0);
    expect(coverageGap({ population: 0, tested: 0, rate: null })).toBe(0);
    const both = buildRecommendations([report, 'Votre taux de clic reste élevé. Lancez une campagne.'], { population: 23, tested: 7, rate: 7 / 23 });
    expect(both.map((r) => r.id)).toEqual(['report', 'coverage']);
    expect(both[1].headline).toContain('16 collaborateurs sur 23');
  });
  it('does not let "your indicators are healthy" hide a real coverage gap', () => {
    expect(buildRecommendations(['Vos indicateurs sont sains. Continuez.'], { population: 10, tested: 2, rate: 0.2 }).map((r) => r.id)).toEqual(['coverage']);
    expect(buildRecommendations(['Vos indicateurs sont sains. Continuez.'], covered).map((r) => r.id)).toEqual(['healthy']);
  });
  it('invents nothing without advice and without a gap', () => { expect(buildRecommendations([], covered)).toEqual([]); expect(buildRecommendations(undefined, covered)).toEqual([]); });
});
