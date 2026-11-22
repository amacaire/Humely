import { analyseOverview, type AnalysisSource } from '../reports/report-analysis';
import { forPublicAnalysis, toPublicReport, type ReportInput } from './public-report';

const CONSTANTS = { thresholds: { HIGH_CLICK_RATE: 0.25, HIGH_SUBMISSION_RATE: 0.1, LOW_REPORT_RATE: 0.15 }, samplePolicy: { insufficientBelow: 10, reliableFrom: 30 } };
const NOW = new Date('2026-11-21T10:00:00.000Z');

/** Things that must never be readable in a public response, whatever the report calculation starts to carry. */
const SECRETS = ['SECRET-PREVIOUS-CAMPAIGN', 'SECRET-GROUP', 'SECRET-SUBJECT', 'SECRET-SENDER', 'SECRET-REDFLAG', 'SECRET-TRAINING', 'internal-campaign-id', 'SECRET-OBJECTIVE', 'jane.doe@example.com'];

function reportInput(over: Partial<ReportInput> = {}): ReportInput {
  const fat = {
    campaign: {
      id: 'internal-campaign-id', name: 'Facture fournisseur', status: 'COMPLETED', objective: 'SECRET-OBJECTIVE', startedAt: new Date('2026-11-01T08:00:00Z'), completedAt: '2026-11-08T08:00:00.000Z', observationDays: 7,
      scenario: { name: 'Notification CRM', category: 'Applications métier', difficulty: 'MEDIUM', subject: 'SECRET-SUBJECT', senderName: 'SECRET-SENDER', redFlags: ['SECRET-REDFLAG'] },
    },
    funnel: [
      { key: 'sent', label: 'Envoyés', unique: 48, total: 48, rateOfSent: 1, conversionFromPrevious: null },
      { key: 'clicked', label: 'Cliqués', unique: 14, total: 31, rateOfSent: 0.292, conversionFromPrevious: 0.38 },
    ],
    kpis: {
      targeted: 48, sent: 48, failed: 0, openRate: 0.77, openDetectedUnique: 37, openInferredUnique: 0, clickRate: 0.292, clickedUnique: 14, visitedUnique: 14,
      submissionRate: 0.104, submittedUnique: 5, reportRate: 0.292, reportedUnique: 14, reportedAfterFailureUnique: 3, awarenessScore: 71, awarenessScoreIgnoringOpens: 75, scoreModel: 'AWS_V1', scoreExplanation: 'Barème.',
    },
    submissionMeasurable: 48,
    // The rest of what the report calculation returns today — none of it may come out.
    previousCampaign: { name: 'SECRET-PREVIOUS-CAMPAIGN', sent: 40, score: 60 },
    people: { distinct: 48, clickedAtLeastOnce: 14, submittedAtLeastOnce: 5, reportedAtLeastOnce: 14, clickedInSeveralCampaigns: 2 },
    timing: { clicks: 14, clickMedianMinutes: 3, clickWithinHourShare: 1, reports: 14, reportMedianMinutes: 20 },
    narrative: ['Une phrase qui cite jane.doe@example.com'], insights: [], excludedInteractions: { automated: 1, late: 0, afterReveal: 0 },
    behaviorBreakdown: { REPORTED: 11 }, reactionDetail: { reportedFirst: 11, reportedAfterClick: 2, reportedAfterSubmit: 1 },
    privacy: { suppressed: false, minGroupSize: 5 },
  };
  return { ...(fat as unknown as ReportInput), ...over };
}

const build = (report: ReportInput, minGroupSize = 5) => toPublicReport({ now: NOW, organization: { name: 'Acme', logoDataUrl: null }, minGroupSize, report, analysis: null, constants: CONSTANTS });
const text = (value: unknown) => JSON.stringify(value);

describe('the public report is built by allow-list', () => {
  it('carries nothing the report calculation happens to hold besides what is written in the builder', () => {
    const out = build(reportInput());
    for (const secret of SECRETS) expect(text(out)).not.toContain(secret);
    expect(Object.keys(out).sort()).toEqual(['campaign', 'generatedAt', 'organization', 'privacy', 'results', 'version']);
    expect(Object.keys(out.campaign).sort()).toEqual(['completedAt', 'name', 'observationDays', 'scenario', 'startedAt', 'status']);
    expect(Object.keys(out.campaign.scenario!).sort()).toEqual(['category', 'difficulty', 'name']);
  });

  it('keeps the figures in PEOPLE: no event totals, no labels, no previous-step conversion', () => {
    const out = build(reportInput());
    expect(out.results!.funnel).toEqual([{ key: 'sent', unique: 48, rateOfSent: 1 }, { key: 'clicked', unique: 14, rateOfSent: 0.292 }]);
    expect(text(out.results)).not.toContain('"total"');
    expect(text(out.results)).not.toContain('distinct');
    expect(text(out.results)).not.toContain('timing');
  });

  it('dates its reading and normalises campaign dates', () => {
    const out = build(reportInput());
    expect(out.generatedAt).toBe('2026-11-21T10:00:00.000Z');
    expect(out.campaign.startedAt).toBe('2026-11-01T08:00:00.000Z');
    expect(out.campaign.completedAt).toBe('2026-11-08T08:00:00.000Z');
  });
});

describe('small populations publish no figure', () => {
  it('under the confidentiality threshold: context and the threshold, never a figure or the real size', () => {
    const out = build(reportInput({ privacy: { suppressed: true }, kpis: { ...reportInput().kpis, sent: 0 } }), 5);
    expect(out.privacy).toEqual({ suppressed: true, minGroupSize: 5 });
    expect(out.results).toBeNull();
    expect(out.campaign.name).toBe('Facture fournisseur');
  });

  it('even if the figures were handed over, a suppressed report drops them', () => {
    const out = build(reportInput({ privacy: { suppressed: true } }));
    expect(out.results).toBeNull();
    expect(text(out)).not.toContain('0.292');
    expect(text(out)).not.toContain('48');
  });

  it('a campaign with nothing sent yet has no figures either', () => {
    expect(build(reportInput({ kpis: { ...reportInput().kpis, sent: 0 } })).results).toBeNull();
  });
});

describe('the analysis never talks about the rest of the organisation', () => {
  const kpi = (value: number) => ({ value, previous: null, delta: null });
  const source = (): AnalysisSource => ({
    scope: 'campaign', groupName: null, restrictedToGroups: null,
    filters: { campaignIds: ['internal-campaign-id'], groupId: null, status: 'COMPLETED' },
    comparison: { available: false, reason: 'SINGLE_CAMPAIGN' },
    kpis: { campaignCount: kpi(1), participantCount: kpi(48), sent: kpi(48), openRate: kpi(0.77), clickRate: kpi(0.4), submissionRate: kpi(0.02), reportRate: kpi(0.3), awarenessScore: kpi(40) },
    // A group far above the campaign, a previous campaign far above, and a training gap: three findings the engine WOULD write with this input.
    population: [{ groupId: 'g', name: 'SECRET-GROUP', people: 12, sent: 12, openRate: 0.9, clickRate: 0.9, submissionRate: 0, reportRate: 0 }],
    campaigns: [],
    behaviorBreakdown: { IGNORED: 20, OPENED_ONLY: 5, CLICKED_OR_VISITED: 18, SUBMITTED: 1, REPORTED: 4 },
    counts: { targeted: 48, sent: 48, failed: 0, openedDetected: 30, openedInferred: 0, clicked: 19, visited: 19, submitted: 1, reported: 14 },
    followUp: [{ title: 'SECRET-TRAINING', assigned: 0, completed: 0 }],
    reactionDetail: { reportedFirst: 4, reportedAfterClick: 10, reportedAfterSubmit: 0 },
    submissionMeasurable: 48,
    campaign: {
      id: 'internal-campaign-id', status: 'COMPLETED', objective: 'SECRET-OBJECTIVE', scheduledAt: null, startedAt: null, completedAt: null, measuredAt: null,
      scenario: { name: 'N', category: 'C', difficulty: 'MEDIUM', subject: 'SECRET-SUBJECT', senderName: 'SECRET-SENDER', redFlags: ['SECRET-REDFLAG'] },
      hasLandingPage: true, previous: { name: 'SECRET-PREVIOUS-CAMPAIGN', sent: 40, score: 90 },
    },
  } as unknown as AnalysisSource);

  it('would mention them without the filter — which is why the filter runs before the engine', () => {
    const open = analyseOverview(source())!;
    const everything = text(open);
    expect(everything).toContain('SECRET-GROUP');
    expect(everything).toContain('SECRET-PREVIOUS-CAMPAIGN');
  });

  it('leaves no trace of them once the engine is fed the campaign alone', () => {
    const analysis = analyseOverview(forPublicAnalysis(source()))!;
    for (const secret of SECRETS) expect(text(analysis)).not.toContain(secret);
    const ids = analysis.findings.map((f) => f.id);
    expect(ids).not.toEqual(expect.arrayContaining(['groups-over']));
    expect(ids).not.toEqual(expect.arrayContaining(['score-change']));
    expect(ids).not.toEqual(expect.arrayContaining(['training-gap']));
    expect(analysis.actions.map((a) => a.id)).not.toEqual(expect.arrayContaining(['groups', 'training-assign']));
    // ...while what belongs to the campaign is still concluded.
    expect(ids).toContain('click-over');
  });

  it('does not alter the source it is given', () => {
    const s = source();
    forPublicAnalysis(s);
    expect(s.population).toHaveLength(1);
    expect(s.campaign!.previous).not.toBeNull();
  });

  it('keeps the findings about the measurement itself (delays, bot traffic) out of the public analysis', () => {
    const analysis = analyseOverview(forPublicAnalysis(source()))!;
    const out = toPublicReport({ now: NOW, organization: { name: 'Acme', logoDataUrl: null }, minGroupSize: 5, report: reportInput(), analysis: { ...analysis, findings: [...analysis.findings, { id: 'timing', tone: 'neutral', nature: 'calculated', text: 'Délai médian', weight: 45, key: false }, { id: 'excluded', tone: 'neutral', nature: 'observed', text: 'Interactions écartées', weight: 30, key: false }] }, constants: CONSTANTS });
    const ids = out.results!.analysis!.findings.map((f) => f.id);
    expect(ids).not.toContain('timing');
    expect(ids).not.toContain('excluded');
    expect(ids).toContain('click-over');
  });

  it('exposes only the gesture and its figure of each recommendation', () => {
    const analysis = analyseOverview(forPublicAnalysis(source()))!;
    const out = toPublicReport({ now: NOW, organization: { name: 'Acme', logoDataUrl: null }, minGroupSize: 5, report: reportInput(), analysis, constants: CONSTANTS });
    for (const action of out.results!.analysis!.actions) expect(Object.keys(action).sort()).toEqual(['action', 'figure', 'id', 'priority']);
    expect(text(out)).not.toContain('Humely, aux personnes habilitées');
  });
});
