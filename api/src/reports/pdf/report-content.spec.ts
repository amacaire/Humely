import { buildReportModel } from './report-content';
import { NBSP, pct, ptsDelta, typeset } from './format';
import type { ReportOverview } from '../reports.service';

const none = (value: number) => ({ value, previous: null, delta: null });
const at = new Date('2026-10-25T12:00:00Z');

function overview(over: Partial<ReportOverview> = {}): ReportOverview {
  const sent = 40;
  return {
    scope: 'organization', campaignName: null, organization: { name: 'Acme' }, timeZone: 'Europe/Paris',
    period: { from: '2026-09-01T00:00:00Z', to: '2026-10-01T00:00:00Z', comparisonFrom: '2026-08-02T00:00:00Z', comparisonTo: '2026-09-01T00:00:00Z', preset: '30d' },
    filters: { campaignIds: [], groupId: null, status: null }, comparison: { available: false, reason: 'NO_PREVIOUS_DATA' },
    privacy: { minGroupSize: 5, suppressedGroup: false }, restrictedToGroups: null, measurement: { mode: 'final', observationDays: 7, pending: [] },
    hasData: true,
    kpis: { campaignCount: none(2), participantCount: none(25), sent: none(sent), openRate: none(0.3), clickRate: none(0.125), submissionRate: none(0.05), reportRate: none(0.2), awarenessScore: none(80) },
    scoreExplanation: 'explication', funnel: [], trend: [], scoreTrend: [], behaviorBreakdown: { REPORTED: 8, SUBMITTED: 2, CLICKED_OR_VISITED: 3, OPENED_ONLY: 5, IGNORED: 22 },
    population: [], campaigns: [], narrative: [], insights: [], recommendations: [],
    counts: { targeted: 41, sent, failed: 1, openedDetected: 7, openedInferred: 5, clicked: 5, visited: 5, submitted: 2, reported: 8 },
    followUp: [],
    ...over,
  };
}

describe('typesetting', () => {
  it('puts a no-break space before %, replaces the narrow no-break space the fonts lack, curls apostrophes and spaces guillemets', () => {
    expect(typeset('12%')).toBe(`12${NBSP}%`);
    expect(typeset((1234).toLocaleString('fr-FR'))).toBe(`1${NBSP}234`);
    expect(typeset("l'outil")).toBe('l’outil');
    expect(typeset('« Finance »')).toBe(`«${NBSP}Finance${NBSP}»`);
  });
  it('signs point differences with a real minus and agrees the unit', () => {
    expect(ptsDelta(-0.12)).toBe(`−12${NBSP}pts`);
    expect(ptsDelta(0.01)).toBe(`+1${NBSP}pt`);
    expect(ptsDelta(0.001)).toBe(`0${NBSP}pt`);
  });
});

describe('report model — figures', () => {
  it('states the headline with the KPI rates and the counts behind them, verb agreeing with each count', () => {
    const m = buildReportModel(overview({ counts: { targeted: 40, sent: 40, failed: 0, openedDetected: 1, openedInferred: 0, clicked: 1, visited: 1, submitted: 2, reported: 8 } }), { generatedAt: at });
    expect(m.headline).toContain('Sur 40 e-mails envoyés');
    expect(m.headline).toContain(`1 a conduit à un clic sur le lien (${pct(0.125)})`);
    expect(m.headline).toContain(`2 ont conduit à une saisie d’identifiants (${pct(0.05)})`);
  });

  it('says "aucun" rather than "0 a conduit" when nobody reacted', () => {
    const m = buildReportModel(overview({ kpis: { ...overview().kpis, clickRate: none(0) }, counts: { targeted: 6, sent: 6, failed: 0, openedDetected: 0, openedInferred: 0, clicked: 0, visited: 2, submitted: 0, reported: 0 } }), { generatedAt: at });
    expect(m.headline).toContain('aucun n’a conduit à un clic sur le lien');
    expect(m.limits.join(' ')).toContain(`«${NBSP}Clic ou visite${NBSP}»`);
  });

  it('shows the same rate in the key figures and the detailed table (one rounding, the page’s)', () => {
    const m = buildReportModel(overview(), { generatedAt: at });
    const fig = (label: string) => m.keyFigures.find((f) => f.label === label)!.value;
    const row = (label: string) => m.metrics.find((r) => r.label === label)!.rate;
    expect(fig('Taux de clic')).toBe(row('Clic sur le lien'));
    expect(fig('Identifiants saisis')).toBe(row('Identifiants saisis'));
    expect(fig('Signalement')).toBe(row('Signalements'));
    expect(m.metrics.find((r) => r.label === 'Clic sur le lien')).toMatchObject({ count: 5, base: 40 });
  });

  it('never prints the zeros of a blanked group as counts', () => {
    const zero = none(0);
    const m = buildReportModel(overview({ hasData: false, privacy: { minGroupSize: 5, suppressedGroup: true }, counts: null, kpis: { campaignCount: zero, participantCount: zero, sent: zero, openRate: zero, clickRate: zero, submissionRate: zero, reportRate: zero, awarenessScore: zero } }), { generatedAt: at });
    expect(m.state).toBe('suppressed');
    expect(m.keyFigures).toEqual([]);
    expect(m.metrics).toEqual([]);
    const text = [...m.scope, ...m.evidence].map(([, v]) => v).join(' | ');
    expect(text).toContain('Masquée');
    expect(text).not.toMatch(/\b0 (personne|envoi)/);
    expect(text).not.toMatch(/Campagnes incluses/);
  });

  it('says why a period has no result instead of showing empty figures', () => {
    const zero = none(0);
    const m = buildReportModel(overview({ hasData: false, kpis: { campaignCount: zero, participantCount: zero, sent: zero, openRate: zero, clickRate: zero, submissionRate: zero, reportRate: zero, awarenessScore: zero } }), { generatedAt: at });
    expect(m.state).toBe('no-data');
    expect(m.stateMessage).toMatch(/Aucun résultat/);
    expect(m.headline).toBeNull();
    expect(m.findings).toEqual([]);
  });

  it('falls back on the funnel for reports archived before the counts existed — no invented targeted or failed figure', () => {
    const step = (key: string, unique: number) => ({ key, label: key, unique, total: unique, rateOfSent: unique / 18, conversionFromPrevious: null });
    const m = buildReportModel(overview({ counts: undefined, funnel: [step('sent', 18), step('opened', 6), step('clicked', 4), step('visited', 4), step('submitted', 1), step('reported', 3)] }), { generatedAt: at, snapshot: { id: 'snap', name: 'Septembre', createdAt: '2026-10-01T04:00:00Z' } });
    expect(m.metrics.some((r) => r.label === 'Destinataires prévus' || r.label === 'Échecs d’envoi')).toBe(false);
    expect(m.metrics.find((r) => r.label === 'Clic sur le lien')).toMatchObject({ count: 4, base: 18 });
    expect(m.evidence.find(([l]) => l === 'Origine des chiffres')![1]).toContain('non recalculés');
  });
});

describe('report model — comparisons and caveats', () => {
  it('compares with the previous period only when the overview says it is comparable, colouring by direction', () => {
    expect(buildReportModel(overview(), { generatedAt: at }).comparison).toBeNull();
    const m = buildReportModel(overview({
      comparison: { available: true, reason: null },
      kpis: { campaignCount: { value: 2, previous: 1, delta: 1 }, participantCount: { value: 25, previous: 20, delta: 5 }, sent: { value: 40, previous: 30, delta: 10 }, openRate: { value: 0.3, previous: 0.3, delta: 0 }, clickRate: { value: 0.125, previous: 0.2, delta: -0.075 }, submissionRate: { value: 0.05, previous: 0.05, delta: 0 }, reportRate: { value: 0.2, previous: 0.1, delta: 0.1 }, awarenessScore: { value: 80, previous: 75, delta: 5 } },
    }), { generatedAt: at });
    const row = (label: string) => m.comparison!.find((r) => r.label === label)!;
    expect(row('Taux de clic')).toMatchObject({ previous: pct(0.2), current: pct(0.125), tone: 'positive' });
    expect(row('Signalement').tone).toBe('positive');
    expect(row('Identifiants saisis').tone).toBe('neutral');
    expect(m.keyFigures.find((f) => f.label === 'Taux de clic')!.delta).toMatchObject({ tone: 'positive' });
  });

  it('flags provisional campaign results until the observation window is over', () => {
    const campaign = { id: 'c', status: 'COMPLETED', objective: null, scheduledAt: null, startedAt: '2026-10-20T08:00:00Z', completedAt: '2026-10-20T09:00:00Z', scenario: null, hasLandingPage: false, measuredAt: '2026-10-27T09:00:00Z' };
    const o = overview({ scope: 'campaign', campaignName: 'Test', campaign, comparison: { available: false, reason: 'SINGLE_CAMPAIGN' } });
    expect(buildReportModel(o, { generatedAt: at }).caveats.join(' ')).toMatch(/Résultats provisoires/);
    expect(buildReportModel(o, { generatedAt: new Date('2026-11-01T00:00:00Z') }).caveats).toEqual([]);
    expect(buildReportModel(o, { generatedAt: at }).meta.find(([l]) => l === 'Envoi')![1]).toBe('le 20 octobre 2026');
  });

  it('names the campaigns left out because they are still being measured', () => {
    const m = buildReportModel(overview({ measurement: { mode: 'final', observationDays: 7, pending: [{ campaignId: 'p', name: 'Colis', status: 'RUNNING', measuredAt: null }] } }), { generatedAt: at });
    expect(m.caveats.join(' ')).toMatch(/1 campagne de la période est encore en cours de mesure/);
    expect(m.pending).toEqual(['Colis : envoi en cours']);
  });

  it('explains page visits without a recorded click instead of letting two figures contradict each other', () => {
    const m = buildReportModel(overview({ counts: { targeted: 40, sent: 40, failed: 0, openedDetected: 7, openedInferred: 5, clicked: 3, visited: 5, submitted: 2, reported: 8 } }), { generatedAt: at });
    expect(m.limits.join(' ')).toMatch(/2 visites de la page de simulation sans clic enregistré/);
    expect(m.outcomeNote).toContain('sans clic enregistré');
  });
});

describe('report model — statements', () => {
  it('ties each proposed action to the observation behind it, and lists recorded follow-up separately', () => {
    const m = buildReportModel(overview({
      recommendations: ["Rappeler à l'ensemble des collaborateurs la procédure de signalement d'un e-mail suspect et sa localisation dans l'outil de messagerie."],
      kpis: { ...overview().kpis, reportRate: none(0.1) },
      followUp: [{ title: 'Réflexes', assigned: 3, completed: 1 }],
    }), { generatedAt: at });
    expect(m.priorities[0]).toMatchObject({ nature: 'proposed', basis: `Signalement ${pct(0.1)}, sous le seuil de ${pct(0.15)}` });
    expect(m.followUp[0]).toMatchObject({ nature: 'recorded' });
    expect(m.followUp[0].text).toContain('3 affectations après un clic, 1 terminée');
  });

  it('mentions no standard and makes no compliance claim, while keeping the factual limits of the document', () => {
    const m = buildReportModel(overview(), { generatedAt: at });
    const all = JSON.stringify(m);
    expect(all).not.toMatch(/\bISO\b|27001|27002|conforme à|conformité|certifié|inviolable/i);
    expect(m.integrityNote).toMatch(/n’est pas signé/);
  });

  it('warns that a small sample does not generalise', () => {
    const m = buildReportModel(overview({ counts: { targeted: 6, sent: 6, failed: 0, openedDetected: 0, openedInferred: 0, clicked: 0, visited: 0, submitted: 0, reported: 0 } }), { generatedAt: at });
    expect(m.analysis.some((s) => /échantillon est réduit \(6 envois\)/.test(s.text))).toBe(true);
  });
});
