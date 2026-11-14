// The analysis of a report: its exclusive reaction partition, findings, verdict and recommendations, computed ONCE when the
// overview is built and carried inside it. Pure.
//
// Why inside the overview: an archived report (report_snapshots) freezes the overview. If the PDF derived its conclusions from
// the frozen FIGURES at download time, improving a rule next year would silently rewrite what an old report concluded. Frozen
// inside the overview, the conclusions of an archive are the ones it was archived with. An overview WITHOUT `analysis` (archived
// before this method existed, `methodVersion` absent) is rendered in legacy mode, from its own stored sentences.
import type { ReportOverview } from './reports.service';
import { deriveActions, deriveFindings, deriveVerdict, type Finding, type ReportAction, type RulesInput, type Verdict } from './report-rules';
import { reactionPartitionOf, type ReactionPartition } from './reactions';
import { reliabilityOf, type Reliability } from './reliability';

/** Version of the reports' method: 2 = exclusive reactions, sample policy, rules engine, lure analysis. Absent = the original method. */
export const REPORT_METHOD_VERSION = 2;

export type ReportAnalysis = {
  version: number;
  reliability: Reliability;
  verdict: Verdict;
  findings: Finding[];
  actions: ReportAction[];
  reactions: ReactionPartition | null;
};

export type AnalysisSource = Pick<ReportOverview, 'scope' | 'groupName' | 'restrictedToGroups' | 'filters' | 'comparison' | 'kpis' | 'population' | 'campaigns' | 'behaviorBreakdown'> & Partial<Pick<ReportOverview, 'counts' | 'followUp' | 'campaign' | 'reactionDetail' | 'people' | 'timing' | 'excluded' | 'submissionMeasurable' | 'privacy'>>;

export function scopeLabelOf(o: Pick<AnalysisSource, 'scope' | 'groupName' | 'restrictedToGroups' | 'filters'>): string {
  if (o.scope === 'campaign') return 'cette campagne';
  if (o.groupName) return `le groupe « ${o.groupName} »`;
  if (o.restrictedToGroups) return 'votre périmètre';
  if (o.filters.campaignIds.length > 0) return 'les campagnes sélectionnées';
  return 'l’ensemble de l’organisation';
}

export function rulesInputOf(o: AnalysisSource): RulesInput | null {
  const counts = o.counts;
  if (!counts || counts.sent <= 0) return null;
  const isCampaign = o.scope === 'campaign';
  const campaigns = o.campaigns.map((c) => ({
    name: c.name, sent: c.kpis.sent, clickRate: c.kpis.clickRate, score: c.kpis.awarenessScore,
    scenario: c.scenario?.name ?? null, difficulty: (c.scenario as { difficulty?: string } | null)?.difficulty ?? null, hasLandingPage: Boolean((c as { hasLandingPage?: boolean }).hasLandingPage),
  }));
  const hasLandingPage = isCampaign ? Boolean(o.campaign?.hasLandingPage) : null;
  const landingCampaigns = !isCampaign && o.campaigns.length > 0 && o.campaigns.every((c) => (c as { hasLandingPage?: boolean }).hasLandingPage !== undefined)
    ? { with: campaigns.filter((c) => c.hasLandingPage && c.sent > 0).length, total: campaigns.filter((c) => c.sent > 0).length } : null;

  let comparison: RulesInput['comparison'] = null;
  if (isCampaign) {
    const previous = o.campaign?.previous;
    if (previous) comparison = { label: `la campagne « ${previous.name} »`, previousSent: previous.sent, previousScore: previous.score, score: o.kpis.awarenessScore.value, sameScope: false };
  } else if (o.comparison.available && o.kpis.awarenessScore.previous !== null && o.kpis.sent.previous !== null) {
    comparison = { label: 'la période précédente', previousSent: o.kpis.sent.previous, previousScore: o.kpis.awarenessScore.previous, score: o.kpis.awarenessScore.value, sameScope: true };
  }

  const followUp = o.followUp ? { assigned: o.followUp.reduce((s, f) => s + f.assigned, 0), completed: o.followUp.reduce((s, f) => s + f.completed, 0) } : null;
  return {
    scope: o.scope,
    scopeLabel: scopeLabelOf(o),
    sent: counts.sent,
    persons: o.people?.distinct ?? null,
    counts: { clicked: counts.clicked, submitted: counts.submitted, reported: counts.reported },
    submissionBase: isCampaign ? (hasLandingPage ? counts.sent : 0) : o.submissionMeasurable ?? null,
    rates: { click: o.kpis.clickRate.value, submission: o.kpis.submissionRate.value, report: o.kpis.reportRate.value },
    reactions: reactionPartitionOf(o.behaviorBreakdown, o.reactionDetail ?? null),
    people: o.people ?? null,
    timing: o.timing ?? null,
    excluded: o.excluded ?? null,
    groups: o.population.map((g) => ({ name: g.name, people: g.people, sent: g.sent, clickRate: g.clickRate })),
    campaigns: isCampaign ? [] : campaigns,
    comparison,
    followUp,
    hasLandingPage,
    landingCampaigns,
    redFlags: isCampaign ? o.campaign?.scenario?.redFlags ?? [] : [],
  };
}

/** Null when there is nothing to analyse (no send, or a scope blanked for confidentiality). */
export function analyseOverview(o: AnalysisSource): ReportAnalysis | null {
  if (o.privacy?.suppressedGroup) return null;
  const input = rulesInputOf(o);
  if (!input) return null;
  const findings = deriveFindings(input);
  return {
    version: REPORT_METHOD_VERSION,
    reliability: reliabilityOf(input.sent),
    verdict: deriveVerdict(input, findings),
    findings,
    actions: deriveActions(input),
    reactions: input.reactions,
  };
}
