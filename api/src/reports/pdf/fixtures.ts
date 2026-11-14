// Fixtures of the report tests and of the PDF check (api/test/report-pdf-check.ts): a ReportOverview built from SYNTHETIC RECIPIENTS
// by the very aggregation functions the API uses (campaigns/campaign-funnel.ts, reports/report-analysis.ts). Nothing is typed in by
// hand that the product would compute: a fixture cannot show a figure the real pipeline would not produce from the same recipients.
// Pure and framework-free (no database, no Nest).
import { buildFunnel, buildKpis, computeBehaviorBreakdown, computePeopleStats, computeReactionDetail, computeTimingStats, submissionMeasurableSends, type RecipientFlagsRow } from '../../campaigns/campaign-funnel';
import { SCORE_MODEL_VERSION } from '../../campaigns/awareness-score';
import { analyseOverview, REPORT_METHOD_VERSION } from '../report-analysis';
import { decideComparison, kpi } from '../comparison';
import type { ReportOverview } from '../reports.service';

export type FixtureScenario = { name: string; category: string; difficulty: string; subject: string; senderName: string; redFlags: string[] };

/** How many recipients of a campaign end in each state; the rest did nothing detectable. */
export type Spread = { reportedFirst?: number; clickedThenReported?: number; clicked?: number; submittedThenReported?: number; submitted?: number; openedOnly?: number; visitedOnly?: number };

export type FixtureCampaign = {
  id: string;
  name: string;
  startedAt: string;
  completedAt?: string | null;
  status?: string;
  scenario?: FixtureScenario | null;
  landing?: boolean;
  recipients: number;
  spread: Spread;
  /** Group of each recipient, by index, round-robin over these names (a person may have several groups). */
  groups?: string[][];
  /** Delays in minutes from the send to the first click / first report, cycled over the people who did it. */
  clickDelays?: number[];
  reportDelays?: number[];
};

export type FixtureInput = {
  scope?: 'organization' | 'campaign';
  organization?: string;
  campaigns: FixtureCampaign[];
  groupFilter?: string | null;
  minGroupSize?: number;
  period?: { from: string; to: string };
  /** Previous period's recipients' summary; when absent: no comparison. */
  previous?: { sent: number; participants: number; campaigns: number; clickRate: number; submissionRate: number; reportRate: number; awarenessScore: number } | null;
  followUp?: Array<{ title: string; assigned: number; completed: number }>;
  excluded?: { automated: number; late: number; afterReveal: number };
  /** Reader allowed individual results looking at a scope under the threshold. */
  belowThreshold?: boolean;
  /** Frozen in an archive made before method 2: no analysis, no extra fields. */
  legacy?: boolean;
  pending?: Array<{ campaignId: string; name: string; status: string; measuredAt: string | null }>;
  /** Drop `hasLandingPage` rows etc. as an old archive would. */
  timeZone?: string;
};

const iso = (value: string | Date) => new Date(value).toISOString();

/** Builds the recipients of a campaign from its spread. */
export function recipientsOf(c: FixtureCampaign, employeeOffset = 0): RecipientFlagsRow[] {
  const rows: RecipientFlagsRow[] = [];
  const sentAt = iso(c.startedAt);
  const at = (minutes: number) => new Date(new Date(sentAt).getTime() + minutes * 60000).toISOString();
  const spread = c.spread;
  const plan: Array<Partial<RecipientFlagsRow> & { tag: 'click' | 'report' | 'both' | 'none' }> = [];
  const push = (n: number | undefined, flags: Partial<RecipientFlagsRow>, tag: 'click' | 'report' | 'both' | 'none') => { for (let i = 0; i < (n ?? 0); i += 1) plan.push({ ...flags, tag }); };
  push(spread.reportedFirst, { opened: true, reported: true, reportedAfterFailure: false }, 'report');
  push(spread.clickedThenReported, { opened: true, clicked: true, visited: Boolean(c.landing), reported: true, reportedAfterFailure: true }, 'both');
  push(spread.clicked, { opened: true, clicked: true, visited: Boolean(c.landing) }, 'click');
  push(spread.visitedOnly, { opened: true, visited: true }, 'none');
  push(spread.submittedThenReported, { opened: true, clicked: true, visited: true, submitted: true, reported: true, reportedAfterFailure: true }, 'both');
  push(spread.submitted, { opened: true, clicked: true, visited: true, submitted: true }, 'click');
  push(spread.openedOnly, { opened: true }, 'none');
  let clickIdx = 0;
  let reportIdx = 0;
  for (let i = 0; i < c.recipients; i += 1) {
    const p = plan[i] ?? { tag: 'none' as const };
    const row: RecipientFlagsRow = {
      campaignId: c.id, recipientId: `${c.id}-r${i}`, employeeId: `e${employeeOffset + i}`, employeeFirstName: 'Prénom', employeeLastName: `Nom${employeeOffset + i}`, employeeEmail: `p${employeeOffset + i}@example.com`,
      status: 'SENT', landingPageTemplateId: c.landing ? 'page' : null, sent: true, failed: false,
      opened: Boolean(p.opened), clicked: Boolean(p.clicked), visited: Boolean(p.visited), submitted: Boolean(p.submitted), reported: Boolean(p.reported), reportedAfterFailure: Boolean(p.reportedAfterFailure),
      openCount: p.opened ? 1 : 0, clickCount: p.clicked ? 1 : 0, visitCount: p.visited ? 1 : 0, submitCount: p.submitted ? 1 : 0, reportCount: p.reported ? 1 : 0,
      lastInteractionAt: null, sentAt,
    };
    if (p.clicked && c.clickDelays?.length) row.firstClickAt = at(c.clickDelays[clickIdx++ % c.clickDelays.length]);
    if (p.reported && c.reportDelays?.length) row.firstReportAt = at(c.reportDelays[reportIdx++ % c.reportDelays.length]);
    rows.push(row);
  }
  return rows;
}

export function buildOverviewFixture(input: FixtureInput): ReportOverview {
  const scope = input.scope ?? 'organization';
  const minGroupSize = input.minGroupSize ?? 5;
  const period = input.period ?? { from: '2026-08-16T22:00:00Z', to: '2026-11-14T23:00:00Z' };
  const timeZone = input.timeZone ?? 'Europe/Paris';
  const all: RecipientFlagsRow[] = [];
  const byCampaign = new Map<string, RecipientFlagsRow[]>();
  let offset = 0;
  const peopleOffsets = new Map<string, number>();
  for (const c of input.campaigns) {
    // People are shared between campaigns when they are given the same offset key: here campaign i reuses the first people.
    const rows = recipientsOf(c, peopleOffsets.get('base') ?? 0);
    peopleOffsets.set('base', 0);
    byCampaign.set(c.id, rows);
    all.push(...rows);
    offset += c.recipients;
  }
  void offset;
  const funnel = buildFunnel(all);
  const kpis = buildKpis(all);
  const participants = new Set(all.map((r) => r.employeeId)).size;
  const comparison = input.previous ? decideComparison({ explicitCampaignSelection: false, previousSent: input.previous.sent }) : decideComparison({ explicitCampaignSelection: false, previousSent: 0 });
  const prev = input.previous;
  const comp = scope === 'campaign' ? { available: false, reason: 'SINGLE_CAMPAIGN' as const } : comparison;

  // Groups, as populationOf computes them: a person counts in each of their groups; a group below the threshold is dropped.
  const buckets = new Map<string, { people: Set<string>; sent: number; clicked: number; submitted: number; reported: number; opened: number }>();
  for (const c of input.campaigns) {
    const rows = byCampaign.get(c.id)!;
    rows.forEach((row, i) => {
      const groups = c.groups?.[i % (c.groups?.length ?? 1)] ?? [];
      for (const g of groups) {
        const b = buckets.get(g) ?? { people: new Set<string>(), sent: 0, clicked: 0, submitted: 0, reported: 0, opened: 0 };
        b.sent += 1; b.people.add(row.employeeId!);
        if (row.clicked || (c.landing && row.visited)) b.clicked += 1;
        if (row.submitted) b.submitted += 1;
        if (row.reported) b.reported += 1;
        if (row.opened || row.clicked) b.opened += 1;
        buckets.set(g, b);
      }
    });
  }
  const population = [...buckets.entries()].map(([name, b]) => ({ groupId: name, name, people: b.people.size, sent: b.sent, openRate: Number((b.opened / b.sent).toFixed(3)), clickRate: Number((b.clicked / b.sent).toFixed(3)), submissionRate: Number((b.submitted / b.sent).toFixed(3)), reportRate: Number((b.reported / b.sent).toFixed(3)) })).filter((g) => g.people >= minGroupSize);

  const campaigns = input.campaigns.map((c) => {
    const rows = byCampaign.get(c.id)!;
    const f = buildFunnel(rows);
    return {
      campaignId: c.id, name: c.name, status: (c.status ?? 'COMPLETED') as 'COMPLETED', objective: 'REDUCE_CLICKS' as const, startedAt: new Date(c.startedAt), completedAt: c.completedAt ? new Date(c.completedAt) : new Date(c.startedAt),
      scenario: c.scenario ?? null, hasLandingPage: Boolean(c.landing), funnel: f.steps, behaviorBreakdown: computeBehaviorBreakdown(rows), kpis: buildKpis(rows),
    };
  });
  const scoreTrend = campaigns.map((c) => ({ campaignId: c.campaignId, name: c.name, date: c.completedAt, score: c.kpis.awarenessScore }));
  const first = input.campaigns[0];
  const campaignFacts = scope === 'campaign' ? {
    id: first.id, status: first.status ?? 'COMPLETED', objective: 'REDUCE_CLICKS', scheduledAt: null, startedAt: iso(first.startedAt), completedAt: iso(first.completedAt ?? first.startedAt),
    scenario: first.scenario ?? null, hasLandingPage: Boolean(first.landing), measuredAt: iso(new Date(new Date(first.completedAt ?? first.startedAt).getTime() + 7 * 86400000)), observationDays: 7, previous: null,
  } : undefined;

  const counts = { targeted: kpis.targeted, sent: kpis.sent, failed: kpis.failed, openedDetected: kpis.openDetectedUnique, openedInferred: kpis.openInferredUnique, clicked: kpis.clickedUnique, visited: kpis.visitedUnique, submitted: kpis.submittedUnique, reported: kpis.reportedUnique };
  const kpiOf = (value: number, previous: number | undefined) => kpi(value, previous ?? 0, comp);
  const overview: ReportOverview = {
    scope, campaignName: scope === 'campaign' ? first.name : null, organization: { name: input.organization ?? 'Delmas Ingénierie' }, timeZone,
    period: { from: period.from, to: period.to, comparisonFrom: '2026-05-18T22:00:00Z', comparisonTo: period.from, preset: '90d' },
    filters: { campaignIds: scope === 'campaign' ? [first.id] : [], groupId: input.groupFilter ? 'g' : null, status: null },
    comparison: comp,
    privacy: { minGroupSize, suppressedGroup: false, belowThreshold: Boolean(input.belowThreshold) },
    restrictedToGroups: null,
    measurement: { mode: 'final', observationDays: 7, pending: input.pending ?? [] },
    hasData: kpis.sent > 0,
    kpis: {
      campaignCount: kpiOf(input.campaigns.length, prev?.campaigns), participantCount: kpiOf(participants, prev?.participants), sent: kpiOf(kpis.sent, prev?.sent),
      openRate: kpiOf(kpis.openRate, undefined), clickRate: kpiOf(kpis.clickRate, prev?.clickRate), submissionRate: kpiOf(kpis.submissionRate, prev?.submissionRate),
      reportRate: kpiOf(kpis.reportRate, prev?.reportRate), awarenessScore: kpiOf(kpis.awarenessScore, prev?.awarenessScore),
    },
    scoreExplanation: kpis.scoreExplanation,
    funnel: funnel.steps, trend: [], scoreTrend: scope === 'campaign' ? [] : scoreTrend, behaviorBreakdown: computeBehaviorBreakdown(all),
    population: scope === 'campaign' || input.legacy ? population : population, campaigns: scope === 'campaign' ? [] : campaigns,
    narrative: [], insights: [], recommendations: [],
    groupName: input.groupFilter ?? null, counts, campaign: campaignFacts, followUp: input.followUp ?? [],
  };
  if (input.legacy) {
    // An archive of the original method: stored sentences, no analysis, none of the method-2 fields.
    return { ...overview, insights: ['Taux de clic particulièrement élevé (>25%) : une sensibilisation ciblée est recommandée.'], recommendations: ['Organiser une nouvelle simulation ciblée sur les scénarios ayant généré le plus de clics, avec un rappel des indices de phishing à surveiller.'], campaigns: overview.campaigns.map(({ hasLandingPage, ...rest }) => { void hasLandingPage; return rest as (typeof overview.campaigns)[number]; }) };
  }
  const withFields: ReportOverview = {
    ...overview,
    methodVersion: REPORT_METHOD_VERSION,
    scoreModel: { version: SCORE_MODEL_VERSION, ignoringOpens: kpis.awarenessScoreIgnoringOpens },
    reactionDetail: computeReactionDetail(all),
    people: computePeopleStats(all, minGroupSize),
    timing: computeTimingStats(all),
    excluded: input.excluded ?? { automated: 0, late: 0, afterReveal: 0 },
    submissionMeasurable: submissionMeasurableSends(all),
    analysis: null,
  };
  const analysis = analyseOverview(withFields);
  return { ...withFields, analysis, insights: analysis ? analysis.findings.filter((f) => f.tone === 'attention' || f.id === 'sample').map((f) => f.text) : [], recommendations: analysis ? analysis.actions.map((a) => a.action) : [] };
}

// --- ready-made scenarios -----------------------------------------------------------------------------------------------

export const LURES: Record<string, FixtureScenario> = {
  facture: { name: 'Facture fournisseur à valider', category: 'FACTURATION', difficulty: 'MEDIUM', subject: 'Facture n° 2026-0412 en attente de validation', senderName: 'Comptabilité fournisseurs', redFlags: ['Adresse d’expéditeur au domaine modifié', 'Urgence de paiement', 'Lien vers un domaine inconnu'] },
  colis: { name: 'Colis en attente de livraison', category: 'LIVRAISON', difficulty: 'EASY', subject: 'Votre colis est bloqué', senderName: 'Service Livraison', redFlags: ['URL suspecte'] },
  m365: { name: 'Mise à jour de votre messagerie', category: 'MICROSOFT_365', difficulty: 'HARD', subject: 'Action requise : votre boîte aux lettres arrive à saturation', senderName: 'Support Microsoft 365', redFlags: [] },
};

const GROUPS = [['Comptabilité'], ['Commercial'], ['Support client'], ['Direction'], ['Bureau d’études']];

/** The reference case: an organisation with three campaigns of 30+ recipients and a 3-person pilot. */
export function referenceOrganisation(overrides: Partial<FixtureInput> = {}): FixtureInput {
  const groups = [...Array(8).fill(['Comptabilité']), ...Array(11).fill(['Commercial']), ...Array(9).fill(['Support client']), ...Array(4).fill(['Direction']), ...Array(4).fill(['Bureau d’études'])] as string[][];
  void GROUPS;
  return {
    campaigns: [
      { id: 'c1', name: 'Facture fournisseur à régler', startedAt: '2026-09-29T14:21:00Z', scenario: LURES.facture, landing: true, recipients: 36, groups, spread: { reportedFirst: 4, clickedThenReported: 3, clicked: 7, submittedThenReported: 1, submitted: 1, openedOnly: 10 }, clickDelays: [3, 9, 14, 22, 41, 70, 190, 1500], reportDelays: [8, 25, 60, 300] },
      { id: 'c2', name: 'Colis en attente de livraison', startedAt: '2026-10-16T14:21:00Z', scenario: LURES.colis, landing: true, recipients: 32, groups: groups.slice(0, 32), spread: { reportedFirst: 7, clicked: 2, openedOnly: 11 } },
      { id: 'c3', name: 'Mise à jour de votre messagerie', startedAt: '2026-11-01T14:21:00Z', scenario: LURES.m365, landing: false, recipients: 36, groups, spread: { reportedFirst: 10, clickedThenReported: 2, clicked: 4, openedOnly: 12 } },
      { id: 'c4', name: 'Test pilote : équipe projet', startedAt: '2026-11-04T14:21:00Z', scenario: LURES.facture, landing: false, recipients: 3, groups: [['Bureau d’études']], spread: { clicked: 1 } },
    ],
    previous: null,
    followUp: [],
    excluded: { automated: 6, late: 2, afterReveal: 1 },
    ...overrides,
  };
}
