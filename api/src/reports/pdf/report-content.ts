// Pure editorial model of the PDF reports (Jest-testable, no pdfkit, no database): WHAT the report says and which sections it
// holds, built only from the ReportOverview the API already computed — the same object the Reports page renders. Nothing here
// computes a business metric: rates come from `overview.kpis`, counts from `overview.counts`, conclusions from `overview.analysis`
// (reports/report-analysis.ts, computed once when the overview is built and frozen in archives).
//
// Sections are CONDITIONAL on the data: a section with nothing to say does not exist, so no page is ever opened for it. The
// renderer (render.ts) lays the sections out and lets them flow; it never decides what is true.
//
// Two methods coexist: an overview carrying `analysis` (method 2) is rendered from its frozen conclusions; one archived before
// (no `methodVersion`) is rendered in LEGACY mode — from its own stored sentences, with the labels corrected to what its counts
// support — and says so. An old archive is never re-concluded with new rules.
import { THRESHOLDS } from '../thresholds';
import { COMPARISON_REASON_LABELS } from '../comparison';
import { SAMPLE_POLICY, reliabilityOf, isUsable, wilsonInterval, type Reliability } from '../reliability';
import { reactionPartitionOf, type ReactionKey, type ReactionPartition } from '../reactions';
import { categoryLabel, delayLabel, difficultyLabel } from '../labels';
import type { Nature, Tone } from '../report-rules';
import type { ReportCounts, ReportOverview } from '../reports.service';
import type { Cell, Column } from './canvas';
import { SERIES_COLOR, REACTION_COLOR, COLOR as PALETTE } from './theme';
import { dateTime, int, lastDayOf, longDate, pct, plural, ptsDelta, shortDate, slug, STATUS_LABELS, typeset, NBSP } from './format';

export { slug };

export type { Tone, Nature };
export const NATURE_LABELS: Record<Nature, string> = {
  observed: 'Observé', calculated: 'Calculé', interpretation: 'Interprétation', proposed: 'Action proposée', recorded: 'Enregistré dans Humely',
};

export type Fact = [label: string, value: string];
export type StatementView = { text: string; tag: string; tone: Tone; basis?: string };
export type FigureView = { label: string; value: string; detail: string; note?: { text: string; tone: Tone; /** Set when the note is about the sample size (drawn as a pill, and the figure's bar is drawn pale or dashed). */ sample?: 'indicative' | 'insufficient' }; /** Which indicator it is (its colour in every chart) and its share of the natural 0–1 scale; null when not measured. */ accent?: 'click' | 'submission' | 'report' | 'score'; ratio?: number | null };
export type SegmentView = { key: ReactionKey; label: string; hint?: string; count: number; hatched: boolean };

export type Block =
  | { kind: 'verdict'; text: string; tone: Tone }
  | { kind: 'note'; text: string; tone: 'neutral' | 'attention'; slim?: boolean }
  | { kind: 'reactionBar'; segments: SegmentView[]; total: number; title: string }
  | { kind: 'keyFigures'; figures: FigureView[] }
  | { kind: 'heading'; text: string; keep: number }
  /** The synthesis continues on a second page when what follows the dashboard is too long for the room left (the dashboard stays airy). */
  | { kind: 'pageBreak' }
  | { kind: 'statements'; items: StatementView[]; numbered?: boolean; compact?: boolean }
  | { kind: 'paragraph'; text: string; small?: boolean }
  | { kind: 'table'; columns: Column[]; rows: Cell[][]; caption?: string; size?: number }
  | { kind: 'groupedColumns'; reference?: { value: number; label: string; key: 'click' | 'submission' | 'report' }; groups: Array<{ label: string; sub?: string; note?: string; score?: number | null; reliability: Reliability; values: Array<number | null> }>; series: Array<{ label: string; key: 'click' | 'submission' | 'report' }> }
  | { kind: 'highlights'; items: Array<{ label: string; value: string; name: string; key: 'click' | 'report' | 'score' }> }
  | { kind: 'campaignCards'; max: number; legend: Array<{ label: string; value: string }>; cards: Array<{ name: string; meta: string; scenario?: string; reliability: Reliability; status: { label: string; tone: 'ok' | 'attention' | 'alert' | 'muted' }; score: number | null; bars: Array<{ key: 'click' | 'submission' | 'report'; label: string; value: number | null; text: string; caption: string; marker: number }> }> }
  | { kind: 'shareBars'; rows: Array<{ label: string; sub?: string; value: number; caption: string; key: 'click' | 'submission' | 'report' }> }
  | { kind: 'facts'; rows: Fact[]; labelWidth?: number; mono?: string[]; compact?: boolean }
  | { kind: 'bullets'; items: string[] }
  | { kind: 'actionPlan'; items: Array<{ action: string; rows: Array<[string, string]> }> };

export type SectionId = 'synthese' | 'campagnes' | 'evolution' | 'groupes' | 'comportements' | 'scenario' | 'formation' | 'plan' | 'methode' | 'annexe';
export type Section = { id: SectionId; title: string; intro?: string; blocks: Block[]; /** Opens on a page of its own (the synthesis). */ newPage?: boolean };

export type ReportModel = {
  family: 'campaign' | 'organization';
  /** Archived before method 2: rendered from its own stored sentences. */
  legacy: boolean;
  eyebrow: string;
  title: string;
  state: 'ok' | 'no-data' | 'suppressed';
  reliability: Reliability | null;
  cover: { facts: Fact[]; summary: string | null; notices: Array<{ text: string; tone: 'neutral' | 'attention' }> };
  sections: Section[];
  /** Running header of every page after the cover. */
  runningTitle: string;
  /** Printed as the PDF's keywords: scope and period, never a person. */
  keywords: string;
};

export type RenderContext = {
  generatedAt: Date;
  /** Set when the PDF renders an archived snapshot (report_snapshots): its figures are frozen, not recomputed. */
  snapshot?: { id: string; name: string; createdAt: string | Date } | null;
};

/** Counts behind the rates; reports archived before `counts` existed fall back on the funnel's unique counts. */
export function countsOf(overview: ReportOverview): Partial<ReportCounts> & { sent: number; clicked: number; submitted: number; reported: number } {
  if (overview.counts) return overview.counts;
  const step = (key: string) => overview.funnel.find((s) => s.key === key)?.unique ?? 0;
  return { sent: step('sent'), clicked: step('clicked'), visited: step('visited'), submitted: step('submitted'), reported: step('reported') };
}

const RELIABILITY_NOTE: Record<Reliability, string | null> = { reliable: null, indicative: 'indicatif', insufficient: 'insuffisant' };
const MARKER: Record<Reliability, string | null> = { reliable: null, indicative: 'indicatif', insufficient: 'insuffisant' };

const SEGMENT_HINT: Partial<Record<ReactionKey, string>> = { NO_ACTION: 'ouvert ou non : l’ouverture ne les départage pas' };
const SEGMENT_HATCHED = new Set<ReactionKey>(['CLICKED_THEN_REPORTED', 'SUBMITTED_THEN_REPORTED']);

const tagOf = (nature: Nature) => NATURE_LABELS[nature];

/** Text colours of the indicators in tables (deeper than the chart colours, so a figure stays legible on its tint). */
const TEXT_COLOR: Record<'click' | 'submission' | 'report' | 'score', string> = { click: '#c2410c', submission: '#b42318', report: '#15803d', score: '#5b21b6' };
const FLAG_COLOR = '#b45309';
const REACTION_TEXT: Record<ReactionKey, string> = { REPORTED_FIRST: '#15803d', NO_ACTION: '#475569', CLICKED_THEN_REPORTED: '#c2410c', CLICKED: '#c2410c', SUBMITTED_THEN_REPORTED: '#b42318', SUBMITTED: '#b42318' };

/** Heat-map tint of a table cell: the stronger the rate, the stronger the colour of its indicator. Only figures that rest on enough sends are tinted. */
type Tint = 'click' | 'submission' | 'report' | 'score';
const tint = (rate: number, kind: Tint, usable: boolean): { color: string; opacity: number } | undefined => {
  if (!usable) return undefined;
  const color = kind === 'score' ? PALETTE.brandMid : SERIES_COLOR[kind];
  return { color, opacity: Math.min(kind === 'score' ? 0.3 : 0.5, 0.05 + Math.max(0, rate) * (kind === 'score' ? 0.3 : 0.85)) };
};
/** A rate in a table: its indicator's colour, bold and amber/red when it crosses the vigilance mark, tinted when the sample allows it. */
const rateCell = (rate: number, kind: 'click' | 'submission' | 'report', usable: boolean): Cell => {
  const flagged = usable && (kind === 'click' ? rate > THRESHOLDS.HIGH_CLICK_RATE : kind === 'submission' ? rate > THRESHOLDS.HIGH_SUBMISSION_RATE : rate < THRESHOLDS.LOW_REPORT_RATE);
  return { text: pct(rate), color: usable ? (kind === 'report' && flagged ? FLAG_COLOR : TEXT_COLOR[kind]) : undefined, bold: flagged, fill: tint(rate, kind, usable) };
};

/** Same legacy wording tone detection the stored sentences had (old archives only). */
const legacyTone = (text: string): Tone => (/progresse|Amélioration/.test(text) ? 'positive' : 'attention');

export function buildReportModel(overview: ReportOverview, ctx: RenderContext): ReportModel {
  const tz = overview.timeZone;
  const isCampaign = overview.scope === 'campaign';
  const k = overview.kpis;
  const c = countsOf(overview);
  const suppressed = Boolean(overview.privacy?.suppressedGroup);
  const state: ReportModel['state'] = suppressed ? 'suppressed' : overview.hasData ? 'ok' : 'no-data';
  const analysis = overview.analysis ?? null;
  const legacy = state === 'ok' && !analysis;
  const minGroup = overview.privacy?.minGroupSize ?? 5;
  const reliability = state === 'ok' ? reliabilityOf(c.sent) : null;
  const campaign = overview.campaign;
  const pendingAll = overview.measurement?.mode === 'final' ? overview.measurement.pending : [];
  const observationDays = overview.measurement?.observationDays ?? 7;

  const scopeLabel = overview.groupName ? `Groupe « ${overview.groupName} »`
    : overview.restrictedToGroups ? `Vos groupes : ${overview.restrictedToGroups.join(', ') || 'aucun'}`
      : isCampaign ? 'Destinataires de la campagne'
        : overview.filters.campaignIds.length > 0 ? plural(overview.filters.campaignIds.length, 'campagne sélectionnée', 'campagnes sélectionnées') : 'Toute l’organisation';
  const periodText = `${longDate(overview.period.from, tz)} – ${longDate(lastDayOf(overview.period.to), tz)}`;

  const partition: ReactionPartition | null = state === 'ok' ? analysis?.reactions ?? reactionPartitionOf(overview.behaviorBreakdown, overview.reactionDetail ?? null) : null;
  const campaignsSorted = [...overview.campaigns].sort((a, b) => new Date(a.startedAt ?? 0).getTime() - new Date(b.startedAt ?? 0).getTime());
  const submissionBase = isCampaign ? (campaign?.hasLandingPage ? c.sent : 0) : overview.submissionMeasurable ?? c.sent;

  // ------------------------------------------------------------------ cover
  const coverFacts: Fact[] = isCampaign
    ? [
        ['Organisation', overview.organization.name],
        ...(campaign?.startedAt ? [['Envoi', sendSpan(campaign.startedAt, campaign.completedAt, tz)] as Fact] : [['Clôture', longDate(overview.period.to, tz)] as Fact]),
        ...(campaign?.scenario ? [['Scénario', campaign.scenario.name] as Fact] : []),
        ['Généré le', dateTime(ctx.generatedAt, tz)],
      ]
    : [['Organisation', overview.organization.name], ['Période', periodText], ['Périmètre', scopeLabel], ['Généré le', dateTime(ctx.generatedAt, tz)]];

  const persons = overview.people?.distinct ?? (isCampaign ? campaign && c.targeted !== undefined ? c.targeted : null : k.participantCount.value);
  const coverSummary = state !== 'ok' ? null : isCampaign
    ? [plural(c.sent, 'envoi', 'envois'), persons !== null ? plural(persons, 'destinataire', 'destinataires') : null].filter(Boolean).join(' · ')
    : [plural(k.campaignCount.value, 'campagne', 'campagnes'), plural(k.participantCount.value, 'personne', 'personnes'), plural(c.sent, 'envoi', 'envois')].join(' · ');

  const notices: ReportModel['cover']['notices'] = [];
  if (ctx.snapshot) notices.push({ tone: 'neutral', text: `Rapport archivé « ${ctx.snapshot.name} », figé le ${dateTime(ctx.snapshot.createdAt, tz)}. Ses chiffres et ses conclusions sont ceux de l’archive : ils ne sont pas recalculés.` });
  if (legacy) notices.push({ tone: 'neutral', text: 'Rapport établi avec la méthode d’origine (version 1). Ses constats sont ceux de l’époque ; la répartition des réactions est présentée avec les catégories que ses données permettent de distinguer.' });
  if (overview.privacy?.belowThreshold) {
    const n = overview.people?.distinct ?? k.participantCount.value;
    notices.push({ tone: 'attention', text: `Périmètre inférieur au seuil de confidentialité : ${plural(n, 'personne', 'personnes')} pour un seuil de ${minGroup}. Les résultats d’un si petit groupe sont proches de ceux de personnes identifiables : ne pas diffuser ce document au-delà des personnes habilitées à consulter des résultats individuels.` });
  }

  // ------------------------------------------------------------------ caveats (results that may still move)
  const caveats: string[] = [];
  if (isCampaign && campaign) {
    if (campaign.status !== 'COMPLETED') caveats.push(`Campagne ${STATUS_LABELS[campaign.status]?.toLowerCase() ?? campaign.status} : les résultats sont partiels.`);
    else if (campaign.measuredAt && new Date(campaign.measuredAt).getTime() > ctx.generatedAt.getTime()) caveats.push(`Résultats provisoires : la fenêtre d’observation de ${observationDays} jours se termine le ${longDate(campaign.measuredAt, tz)}. Des réactions tardives peuvent encore modifier ces chiffres.`);
  }
  if (pendingAll.length > 0) caveats.push(`${plural(pendingAll.length, 'campagne de la période est', 'campagnes de la période sont')} encore en cours de mesure et ${pendingAll.length > 1 ? 'ne sont pas comptées' : 'n’est pas comptée'} : leurs chiffres seront intégrés ${observationDays} jours après leur dernier envoi.`);

  const sections: Section[] = [];

  // ------------------------------------------------------------------ 1. synthesis
  const findings = state !== 'ok' ? [] : analysis ? analysis.findings.filter((f) => f.key) : overview.insights.map((text) => ({ text, short: undefined as string | undefined, tone: legacyTone(text), nature: 'observed' as Nature }));
  /** The synthesis shows the first ones; the others are listed in full in the detailed results, so none is silently dropped. */
  const SHOWN_FINDINGS = 4;
  const synthesis: Block[] = [];
  if (state !== 'ok') {
    synthesis.push({
      kind: 'note', tone: 'neutral',
      text: suppressed
        ? `Résultats masqués : ce périmètre compte moins de ${minGroup} personnes ayant reçu une simulation. Afficher ses chiffres reviendrait à montrer des résultats individuels.`
        : isCampaign ? 'Aucun résultat : cette campagne n’a encore envoyé aucun e-mail.'
          : overview.measurement?.mode === 'final' ? 'Aucun résultat sur cette période : aucune campagne aux résultats définitifs n’y a été envoyée.' : 'Aucun résultat sur cette période : aucune simulation retenue n’y a été envoyée.',
    });
    // With no result at all there is nothing "partial" to warn about; only campaigns still being measured are worth a line.
    for (const caveat of caveats.filter((x) => /en cours de mesure/.test(x))) synthesis.push({ kind: 'note', tone: 'attention', text: caveat });
    synthesis.push({ kind: 'heading', text: 'Ce que couvre ce rapport', keep: 120 });
    synthesis.push({ kind: 'facts', rows: scopeFacts() });
  } else {
    for (const caveat of caveats) synthesis.push({ kind: 'note', tone: 'attention', text: caveat, slim: true });
    // A sample too small to conclude has no headline sentence: its figures carry their own « n = … · insuffisant » mark, and the method says why.
    if (analysis?.reliability !== 'insufficient') synthesis.push(analysis ? { kind: 'verdict', text: analysis.verdict.text, tone: analysis.verdict.tone } : { kind: 'verdict', text: legacyHeadline(), tone: 'neutral' });
    if (partition) {
      synthesis.push({
        kind: 'reactionBar', total: partition.total,
        title: `Réaction de chaque envoi (n = ${int(partition.total)})`,
        segments: partition.categories.map((cat) => ({ key: cat.key, label: cat.label, hint: SEGMENT_HINT[cat.key], count: cat.count, hatched: SEGMENT_HATCHED.has(cat.key) })),
      });
    }
    synthesis.push({ kind: 'keyFigures', figures: keyFigures() });
    const people = overview.people;
    if (people && people.distinct > 0) {
      synthesis.push({ kind: 'paragraph', small: true, text: `${plural(people.distinct, 'personne ciblée', 'personnes ciblées')} · ${int(people.clickedAtLeastOnce)} au moins un clic · ${int(people.submittedAtLeastOnce)} au moins une saisie · ${int(people.reportedAtLeastOnce)} au moins un signalement.${!isCampaign && overview.comparison && !overview.comparison.available && overview.comparison.reason ? ` Pas de comparaison avec la période précédente : ${COMPARISON_REASON_LABELS[overview.comparison.reason]}.` : ''}` });
    }
    if (!(people && people.distinct > 0) && !isCampaign && overview.comparison && !overview.comparison.available && overview.comparison.reason) {
      synthesis.push({ kind: 'paragraph', small: true, text: `Pas de comparaison avec la période précédente : ${COMPARISON_REASON_LABELS[overview.comparison.reason]}.` });
    }
    // The first page is a dashboard, kept airy: findings and actions follow on a second page unless they are short enough to stay.
    const shownFindings = Math.min(findings.length, SHOWN_FINDINGS);
    const shownActions = analysis ? Math.min(analysis.actions.length, 3) : Math.min(overview.recommendations.length, 3);
    const followUp = (shownFindings > 0 ? 34 + 24 * shownFindings + (findings.length > SHOWN_FINDINGS ? 18 : 0) : 0) + (shownActions > 0 ? 34 + 40 * shownActions : 0);
    if (followUp > 90) synthesis.push({ kind: 'pageBreak' });
    if (findings.length > 0) {
      synthesis.push({ kind: 'heading', text: 'Enseignements', keep: 70 });
      synthesis.push({ kind: 'statements', compact: true, items: findings.slice(0, SHOWN_FINDINGS).map((f) => ({ text: typeset(f.short ?? f.text), tag: tagOf(f.nature), tone: f.tone })) });
      if (findings.length > SHOWN_FINDINGS) synthesis.push({ kind: 'paragraph', small: true, text: `${plural(findings.length - SHOWN_FINDINGS, 'autre enseignement figure', 'autres enseignements figurent')} dans les sections suivantes.` });
    }
    if (analysis) {
      if (analysis.actions.length > 0) {
        synthesis.push({ kind: 'heading', text: 'Actions proposées', keep: 70 });
        synthesis.push({ kind: 'statements', compact: true, numbered: true, items: analysis.actions.slice(0, 3).map((a) => ({ text: a.action, tag: tagOf('proposed'), tone: 'neutral' as Tone })) });
        if (analysis.actions.length > 3) synthesis.push({ kind: 'paragraph', small: true, text: `${plural(analysis.actions.length - 3, 'autre action est détaillée', 'autres actions sont détaillées')} dans le plan d’action.` });
      } else if (analysis.reliability !== 'insufficient') {
        synthesis.push({ kind: 'paragraph', small: true, text: 'Aucune action prioritaire ne se dégage de ces résultats.' });
      }
    } else if (overview.recommendations.length > 0) {
      synthesis.push({ kind: 'heading', text: 'Priorités proposées', keep: 70 });
      synthesis.push({ kind: 'statements', compact: true, numbered: true, items: overview.recommendations.map((text) => ({ text: typeset(text), tag: tagOf('proposed'), tone: 'neutral' as Tone })) });
    }
  }
  sections.push({ id: 'synthese', title: 'Synthèse', newPage: true, blocks: synthesis });

  if (state === 'ok') {
    // ---------------------------------------------------------------- 2. campaigns (organisation)
    if (!isCampaign && campaignsSorted.length >= 2) {
      const blocks: Block[] = [];
      const columns: Column[] = [
        { label: 'Campagne et scénario', width: 0.31 }, { label: 'Lancée', width: 0.14 },
        { label: 'Envois', width: 0.1, align: 'right' }, { label: 'Clic', width: 0.09, align: 'right' }, { label: 'Saisie', width: 0.12, align: 'right' },
        { label: 'Signal.', width: 0.1, align: 'right' }, { label: 'Score', width: 0.14, align: 'right' },
      ];
      const rows: Cell[][] = campaignsSorted.map((row) => {
        const rel = reliabilityOf(row.kpis.sent);
        const noPage = (row as { hasLandingPage?: boolean }).hasLandingPage === false;
        return [
          { text: row.name, bold: true, sub: lureShort(row.scenario, row.name) ?? undefined, subText: true },
          row.startedAt ? shortDate(row.startedAt, tz) : '—',
          { text: int(row.kpis.sent), sub: MARKER[rel] ?? undefined, subText: true, color: rel === 'reliable' ? undefined : '#b45309' },
          rateCell(row.kpis.clickRate, 'click', isUsable(row.kpis.sent)),
          noPage ? { text: '—', sub: 'non mesuré', subText: true } : rateCell(row.kpis.submissionRate, 'submission', isUsable(row.kpis.sent)),
          rateCell(row.kpis.reportRate, 'report', isUsable(row.kpis.sent)),
          { text: `${row.kpis.awarenessScore}`, bold: true, color: isUsable(row.kpis.sent) ? TEXT_COLOR.score : undefined, fill: tint(row.kpis.awarenessScore / 100, 'score', isUsable(row.kpis.sent)) },
        ];
      });
      const hasUnmeasured = campaignsSorted.some((r) => (r as { hasLandingPage?: boolean }).hasLandingPage === false);
      // The visual comes first: who stands out, then one card per campaign; the figures follow in a table.
      const usable = campaignsSorted.filter((r) => isUsable(r.kpis.sent));
      if (usable.length >= 2) {
        const top = (pick: (r: (typeof usable)[number]) => number) => usable.reduce((best, r) => (pick(r) > pick(best) ? r : best), usable[0]);
        const bestScore = top((r) => r.kpis.awarenessScore);
        const mostClicks = top((r) => r.kpis.clickRate);
        const mostReports = top((r) => r.kpis.reportRate);
        blocks.push({
          kind: 'highlights',
          items: [
            { label: 'Meilleur score', value: `${bestScore.kpis.awarenessScore}/100`, name: bestScore.name, key: 'score' },
            { label: 'Taux de clic le plus élevé', value: pct(mostClicks.kpis.clickRate), name: mostClicks.name, key: 'click' },
            { label: 'Meilleur signalement', value: pct(mostReports.kpis.reportRate), name: mostReports.name, key: 'report' },
          ],
        });
      }
      blocks.push({ kind: 'heading', text: 'Comparer les campagnes', keep: 200 });
      blocks.push({ kind: 'paragraph', small: true, text: 'Une ligne par campagne, dans l’ordre des lancements. Chaque barre est la part des destinataires concernés ; le trait marque le repère de vigilance de Humely. Les campagnes n’ont ni le même scénario ni les mêmes destinataires : on compare des résultats, pas une progression.' });
      const cardMax = Math.min(1, Math.ceil(Math.max(0.3, ...campaignsSorted.flatMap((r) => [r.kpis.clickRate, r.kpis.reportRate, (r as { hasLandingPage?: boolean }).hasLandingPage === false ? 0 : r.kpis.submissionRate])) * 10) / 10);
      blocks.push({
        kind: 'campaignCards', max: cardMax,
        legend: [{ label: 'clic', value: pct(THRESHOLDS.HIGH_CLICK_RATE) }, { label: 'saisie', value: pct(THRESHOLDS.HIGH_SUBMISSION_RATE) }, { label: 'signalement', value: pct(THRESHOLDS.LOW_REPORT_RATE) }],
        cards: campaignsSorted.map((row) => {
          const rel = reliabilityOf(row.kpis.sent);
          const noPage = (row as { hasLandingPage?: boolean }).hasLandingPage === false;
          const kp = row.kpis;
          const flags: string[] = [];
          if (isUsable(kp.sent)) {
            if (kp.clickRate > THRESHOLDS.HIGH_CLICK_RATE) flags.push('Clic élevé');
            if (!noPage && kp.submissionRate > THRESHOLDS.HIGH_SUBMISSION_RATE) flags.push('Saisies élevées');
            if (kp.reportRate < THRESHOLDS.LOW_REPORT_RATE) flags.push('Signalement faible');
          }
          const alert = isUsable(kp.sent) && (kp.clickRate > THRESHOLDS.HIGH_CLICK_RATE || (!noPage && kp.submissionRate > THRESHOLDS.HIGH_SUBMISSION_RATE));
          const status = rel === 'insufficient' ? { label: `Échantillon insuffisant (${plural(kp.sent, 'envoi', 'envois')})`, tone: 'muted' as const }
            : flags.length === 0 ? { label: 'Dans les repères de vigilance', tone: 'ok' as const }
              : { label: flags.join(' · '), tone: alert ? 'alert' as const : 'attention' as const };
          const lure = lureShort(row.scenario, row.name);
          return {
            name: row.name,
            meta: `${row.startedAt ? shortDate(row.startedAt, tz) : 'date inconnue'} · ${plural(kp.sent, 'envoi', 'envois')}${rel === 'indicative' ? ' · indicatif' : ''}`,
            scenario: lure ?? undefined,
            reliability: rel,
            status,
            score: rel === 'insufficient' ? null : kp.awarenessScore,
            bars: [
              { key: 'click' as const, label: 'Clic', value: kp.clickRate, text: pct(kp.clickRate), caption: `${int(kp.clickedUnique)} sur ${int(kp.sent)}`, marker: THRESHOLDS.HIGH_CLICK_RATE },
              { key: 'submission' as const, label: 'Saisie', value: noPage ? null : kp.submissionRate, text: pct(kp.submissionRate), caption: `${int(kp.submittedUnique)} sur ${int(kp.sent)}`, marker: THRESHOLDS.HIGH_SUBMISSION_RATE },
              { key: 'report' as const, label: 'Signalement', value: kp.reportRate, text: pct(kp.reportRate), caption: `${int(kp.reportedUnique)} sur ${int(kp.sent)}`, marker: THRESHOLDS.LOW_REPORT_RATE },
            ],
          };
        }),
      });
      blocks.push({ kind: 'heading', text: 'Tableau détaillé', keep: 120 });
      blocks.push({ kind: 'table', columns, rows, size: 8, caption: `${hasUnmeasured ? '« non mesuré » : campagne sans page de simulation, aucune saisie n’y est possible. ' : ''}« indicatif » : moins de ${SAMPLE_POLICY.reliableFrom} envois ; « insuffisant » : moins de ${SAMPLE_POLICY.insufficientBelow} envois, aucun constat n’en est tiré. Score : voir la méthode.` });
      sections.push({ id: 'campagnes', title: 'Résultats par campagne', intro: 'Chaque campagne a son scénario et sa difficulté : un taux se lit avec eux.', blocks });
    }

    // ---------------------------------------------------------------- 3. evolution (organisation)
    if (!isCampaign && overview.comparison?.available) {
      const previousSent = k.sent.previous ?? 0;
      const comparable = isUsable(c.sent) && isUsable(previousSent);
      const blocks: Block[] = [];
      const columns: Column[] = [{ label: 'Indicateur', width: 0.4 }, { label: 'Période précédente', width: 0.2, align: 'right' }, { label: 'Cette période', width: 0.2, align: 'right' }, { label: 'Écart', width: 0.2, align: 'right' }];
      const washOf = (tone: string | undefined) => (tone ? { color: tone, opacity: 0.13 } : undefined);
      const rateRow = (label: string, v: ReportOverview['kpis']['clickRate'], higherIsBetter: boolean, kind: 'click' | 'submission' | 'report'): Cell[] => {
        const delta = v.delta ?? 0;
        const n = Math.round(delta * 100);
        const tone = n === 0 ? undefined : (n > 0) === higherIsBetter ? COLOR_POSITIVE : COLOR_ATTENTION;
        return [{ text: label, bold: true }, { text: pct(v.previous ?? 0), color: '#475569' }, { text: pct(v.value), bold: true, color: TEXT_COLOR[kind] }, comparable ? { text: ptsDelta(delta), color: tone, bold: tone !== undefined, fill: washOf(tone) } : '—'];
      };
      const countRow = (label: string, v: ReportOverview['kpis']['sent']): Cell[] => [{ text: label, bold: true }, { text: int(v.previous ?? 0), color: '#475569' }, { text: int(v.value), bold: true, color: '#1e293b' }, { text: signedInt(v.value - (v.previous ?? 0)), color: '#1e293b' }];
      const scoreDelta = k.awarenessScore.delta ?? 0;
      const rows: Cell[][] = [
        countRow('Campagnes', k.campaignCount), countRow('Personnes ciblées', k.participantCount), countRow('Envois', k.sent),
        rateRow('Taux de clic', k.clickRate, false, 'click'), rateRow('Identifiants saisis', k.submissionRate, false, 'submission'), rateRow('Signalement', k.reportRate, true, 'report'),
        [{ text: 'Score de sensibilisation', bold: true }, { text: `${k.awarenessScore.previous}/100`, color: '#475569' }, { text: `${k.awarenessScore.value}/100`, bold: true, color: TEXT_COLOR.score }, comparable ? { text: `${scoreDelta > 0 ? '+' : scoreDelta < 0 ? '−' : ''}${Math.abs(scoreDelta)}${NBSP}pt${Math.abs(scoreDelta) > 1 ? 's' : ''}`, color: scoreDelta === 0 ? undefined : scoreDelta > 0 ? COLOR_POSITIVE : COLOR_ATTENTION, bold: scoreDelta !== 0, fill: washOf(scoreDelta === 0 ? undefined : scoreDelta > 0 ? COLOR_POSITIVE : COLOR_ATTENTION) } : '—'],
      ];
      blocks.push({ kind: 'paragraph', small: true, text: `Période précédente : ${shortDate(overview.period.comparisonFrom, tz)} – ${shortDate(lastDayOf(overview.period.comparisonTo), tz)}, de même durée. Les écarts de taux sont en points de pourcentage ; ils décrivent une évolution, pas sa cause.` });
      blocks.push({ kind: 'table', columns, rows, caption: comparable ? undefined : `La comparaison chiffrée est retenue lorsque les deux périodes comptent au moins ${SAMPLE_POLICY.insufficientBelow} envois (ici ${int(previousSent)} contre ${int(c.sent)}) : en dessous, les écarts ne sont pas calculés.` });
      sections.push({ id: 'evolution', title: 'Évolution et comparaison', blocks });
    }

    // ---------------------------------------------------------------- 4. groups
    if (overview.population.length > 0) {
      const blocks: Block[] = [];
      const groups = [...overview.population].sort((a, b) => b.clickRate - a.clickRate || b.sent - a.sent);
      const columns: Column[] = [
        { label: 'Groupe', width: 0.28 }, { label: 'Personnes', width: 0.13, align: 'right' }, { label: 'Envois', width: 0.14, align: 'right' },
        { label: 'Clic', width: 0.11, align: 'right' }, { label: 'Saisie', width: 0.1, align: 'right' }, { label: 'Signal.', width: 0.11, align: 'right' }, { label: 'Écart', width: 0.13, align: 'right' },
      ];
      const rows: Cell[][] = groups.map((g) => {
        const rel = reliabilityOf(g.sent);
        const gap = g.clickRate - k.clickRate.value;
        const flagged = isUsable(g.sent) && gap >= THRESHOLDS.GROUP_DEVIATION;
        return [
          { text: g.name, bold: true }, int(g.people), { text: int(g.sent), sub: MARKER[rel] ?? undefined, subText: true, color: rel === 'reliable' ? undefined : '#b45309' },
          rateCell(g.clickRate, 'click', isUsable(g.sent)), rateCell(g.submissionRate, 'submission', isUsable(g.sent)), rateCell(g.reportRate, 'report', isUsable(g.sent)),
          isUsable(g.sent) ? { text: ptsDelta(gap), color: flagged ? COLOR_ATTENTION : undefined, bold: flagged } : '—',
        ];
      });
      blocks.push({ kind: 'paragraph', small: true, text: 'Un groupe est un périmètre de simulation, pas un classement des personnes qui le composent. Une personne membre de plusieurs groupes compte dans chacun.' });
      if (groups.length >= 2) {
        blocks.push({
          kind: 'groupedColumns', reference: { value: k.clickRate.value, label: `taux de clic de l’ensemble : ${pct(k.clickRate.value)}`, key: 'click' },
          series: [{ label: 'Clic', key: 'click' }, { label: 'Saisie', key: 'submission' }, { label: 'Signalement', key: 'report' }],
          groups: groups.map((g) => {
            const rel = reliabilityOf(g.sent);
            return { label: g.name, sub: plural(g.people, 'personne', 'personnes'), note: MARKER[rel] ?? undefined, reliability: rel, values: [g.clickRate, g.submissionRate, g.reportRate] };
          }),
        });
      }
      blocks.push({ kind: 'table', columns, rows, caption: `Groupes d’au moins ${minGroup} personnes (seuil de confidentialité) ; les autres ne sont pas détaillés. « Écart » : écart du taux de clic à celui de l’ensemble, calculé à partir de ${SAMPLE_POLICY.insufficientBelow} envois ; mis en évidence à partir de ${Math.round(THRESHOLDS.GROUP_DEVIATION * 100)} points.` });
      sections.push({ id: 'groupes', title: 'Analyse par groupe', blocks });
    }

    // ---------------------------------------------------------------- 5. behaviours / detailed results
    {
      const blocks: Block[] = [];
      if (findings.length > SHOWN_FINDINGS) {
        blocks.push({ kind: 'heading', text: 'Autres enseignements', keep: 80 });
        blocks.push({ kind: 'statements', compact: true, items: findings.slice(SHOWN_FINDINGS).map((f) => ({ text: typeset(f.text), tag: tagOf(f.nature), tone: f.tone })) });
      }
      blocks.push({ kind: 'heading', text: 'Indicateurs mesurés', keep: 150 });
      blocks.push(indicatorTable());
      const peopleRows: Fact[] = [];
      const p = overview.people;
      if (p && p.distinct > 0 && reliability !== 'insufficient') {
        peopleRows.push(['Personnes ciblées', int(p.distinct)], ['Au moins un clic', `${int(p.clickedAtLeastOnce)} (${pct(p.clickedAtLeastOnce / p.distinct)})`], ['Au moins une saisie', int(p.submittedAtLeastOnce)], ['Au moins un signalement', `${int(p.reportedAtLeastOnce)} (${pct(p.reportedAtLeastOnce / p.distinct)})`]);
        if (!isCampaign && p.clickedInSeveralCampaigns !== null && p.clickedInSeveralCampaigns !== undefined && campaignsSorted.length >= 2) peopleRows.push(['Clic dans plusieurs campagnes', int(p.clickedInSeveralCampaigns)]);
      }
      if (peopleRows.length > 0) {
        blocks.push({ kind: 'heading', text: 'Personnes', keep: 110 });
        blocks.push({ kind: 'paragraph', small: true, text: 'Comptages de personnes distinctes ; aucun nom n’est reproduit dans ce document.' });
        if (p) {
          blocks.push({
            kind: 'shareBars',
            rows: [
              { label: 'Au moins un clic', sub: `sur ${int(p.distinct)} personnes ciblées`, value: p.clickedAtLeastOnce / p.distinct, caption: `${int(p.clickedAtLeastOnce)} · ${pct(p.clickedAtLeastOnce / p.distinct)}`, key: 'click' },
              { label: 'Au moins une saisie', sub: submissionBase === 0 ? 'non mesuré (aucune page de simulation)' : undefined, value: p.submittedAtLeastOnce / p.distinct, caption: `${int(p.submittedAtLeastOnce)} · ${pct(p.submittedAtLeastOnce / p.distinct)}`, key: 'submission' },
              { label: 'Au moins un signalement', value: p.reportedAtLeastOnce / p.distinct, caption: `${int(p.reportedAtLeastOnce)} · ${pct(p.reportedAtLeastOnce / p.distinct)}`, key: 'report' },
            ],
          });
        }
        if (!isCampaign && p?.clickedInSeveralCampaigns !== null && p?.clickedInSeveralCampaigns !== undefined && campaignsSorted.length >= 2) blocks.push({ kind: 'facts', rows: [['Clic dans plusieurs campagnes', int(p.clickedInSeveralCampaigns)]], labelWidth: 170 });
      }
      if (partition && reliability === 'insufficient') {
        blocks.push({ kind: 'paragraph', small: true, text: `Répartition des ${plural(partition.total, 'envoi', 'envois')} : ${partition.categories.filter((x) => x.count > 0).map((x) => `${x.label.toLowerCase()} ${int(x.count)}`).join(', ')}. Chaque envoi est classé dans une seule catégorie ; les définitions sont dans la méthode.` });
      } else if (partition) {
        blocks.push({ kind: 'heading', text: 'Répartition des envois', keep: 160 });
        blocks.push({ kind: 'paragraph', small: true, text: 'Chaque envoi est classé dans une seule catégorie : le total est toujours le nombre d’envois. Les signalements y sont comptés selon leur place par rapport à l’erreur ; le taux de signalement, lui, les compte tous.' });
        const rows: Cell[][] = partition.categories.map((cat) => { const share = partition.total > 0 ? cat.count / partition.total : 0; return [{ text: cat.label, bold: true, swatch: { color: REACTION_COLOR[cat.key], hatched: SEGMENT_HATCHED.has(cat.key) } }, { text: cat.definition, color: '#475569' }, { text: int(cat.count), bold: true, color: REACTION_TEXT[cat.key] }, { text: pct(share), fill: share > 0 ? { color: REACTION_COLOR[cat.key], opacity: 0.32, share } : undefined }]; });
        const columns: Column[] = [{ label: 'Catégorie', width: 0.27 }, { label: 'Définition', width: 0.47 }, { label: 'Envois', width: 0.1, align: 'right' }, { label: 'Part', width: 0.16 }];
        const by = (key: ReactionKey) => partition.categories.find((x) => x.key === key)?.count ?? 0;
        const detailed = !partition.legacy && partition.reportsFromDetail !== null && partition.reportsFromDetail === c.reported;
        const reconcile = detailed
          ? `Signalements : ${int(c.reported)} = ${int(by('REPORTED_FIRST'))} avant tout clic + ${int(by('CLICKED_THEN_REPORTED'))} après un clic + ${int(by('SUBMITTED_THEN_REPORTED'))} après une saisie (taux de signalement : ${pct(k.reportRate.value)} des envois).`
          : partition.legacy ? 'Rapport archivé avant la distinction : les signalements intervenus après un clic ou une saisie sont comptés avec ce clic ou cette saisie.' : undefined;
        blocks.push({ kind: 'table', columns, rows, size: 8, caption: reconcile });
      }
      const t = overview.timing;
      const timingRows: Fact[] = [];
      if (t?.clickMedianMinutes !== null && t?.clickMedianMinutes !== undefined) timingRows.push(['Délai médian du premier clic', `${delayLabel(t.clickMedianMinutes)} (${plural(t.clicks, 'personne', 'personnes')}${t.clickWithinHourShare !== null ? `, ${t.clickWithinHourShare === 0 ? 'aucun' : pct(t.clickWithinHourShare)} dans l’heure suivant l’envoi` : ''})`]);
      if (t?.reportMedianMinutes !== null && t?.reportMedianMinutes !== undefined) timingRows.push(['Délai médian du premier signalement', `${delayLabel(t.reportMedianMinutes)} (${plural(t.reports, 'personne', 'personnes')})`]);
      if (timingRows.length > 0) {
        blocks.push({ kind: 'heading', text: 'Délais de réaction', keep: 90 });
        blocks.push({ kind: 'paragraph', small: true, text: 'Délais mesurés entre l’envoi et la première réaction de chaque personne, à partir de cinq observations.' });
        blocks.push({ kind: 'facts', rows: timingRows, labelWidth: 200 });
      }
      const ex = overview.excluded;
      const exTotal = ex ? ex.automated + ex.late + ex.afterReveal : 0;
      if (ex && exTotal > 0) {
        blocks.push({ kind: 'heading', text: 'Interactions écartées des chiffres', keep: 80 });
        blocks.push({ kind: 'bullets', items: [
          ...(ex.automated > 0 ? [`${plural(ex.automated, 'envoi concerné par', 'envois concernés par')} un clic automatique (outil de sécurité de messagerie)`] : []),
          ...(ex.late > 0 ? [`${plural(ex.late, 'envoi concerné par', 'envois concernés par')} une interaction après la fenêtre d’observation`] : []),
          ...(ex.afterReveal > 0 ? [`${plural(ex.afterReveal, 'envoi concerné par', 'envois concernés par')} un signalement après la page pédagogique`] : []),
        ] });
      }
      sections.push({ id: 'comportements', title: isCampaign ? 'Résultats détaillés' : 'Comportements et signalements', blocks });
    }

    // ---------------------------------------------------------------- 6. lure (campaign)
    if (isCampaign && campaign?.scenario) {
      const s = campaign.scenario;
      const blocks: Block[] = [];
      const facts: Fact[] = [['Scénario', s.name]];
      if (s.subject) facts.push(['Objet du message', s.subject]);
      if (s.senderName) facts.push(['Expéditeur affiché', s.senderName]);
      const category = categoryLabel(s.category);
      if (category) facts.push(['Catégorie', category]);
      const difficulty = difficultyLabel(s.difficulty);
      if (difficulty) facts.push(['Difficulté', `${difficulty} (attribuée par le concepteur du scénario ; non mesurée sur vos destinataires)`]);
      facts.push(['Page de simulation', campaign.hasLandingPage ? 'Oui : page factice avec formulaire, puis page pédagogique' : 'Non : le lien mène directement à la page pédagogique']);
      blocks.push({ kind: 'facts', rows: facts, labelWidth: 132 });
      blocks.push({ kind: 'heading', text: 'Signes d’alerte du scénario', keep: 90 });
      if (s.redFlags.length > 0) {
        blocks.push({ kind: 'bullets', items: s.redFlags });
        blocks.push({ kind: 'note', tone: 'neutral', text: 'Ces signes d’alerte sont ceux que le scénario prévoit. Les événements enregistrés (ouverture, clic, signalement) ne permettent pas de savoir lesquels ont été remarqués, ni si une personne les a remarqués.' });
      } else {
        blocks.push({ kind: 'paragraph', text: 'Aucun signe d’alerte n’est renseigné pour ce scénario : l’analyse pédagogique se limite à ses caractéristiques.' });
      }
      if (reliability !== 'insufficient') blocks.push({ kind: 'heading', text: 'Lire le taux de clic avec le scénario', keep: 80 });
      if (reliability !== 'insufficient') blocks.push({ kind: 'statements', compact: true, items: [{ text: typeset(`Taux de clic de ${pct(k.clickRate.value)} (${int(c.clicked)} sur ${int(c.sent)}) sur un scénario${difficulty ? ` de difficulté ${difficulty}` : ''}${category ? `, catégorie ${category.toLowerCase()}` : ''}. Un même taux de clic ne se lit pas de la même façon sur un leurre facile et sur un leurre soigné : à comparer avec des campagnes de difficulté comparable.`), tag: tagOf('interpretation'), tone: 'neutral' }] });
      sections.push({ id: 'scenario', title: 'Analyse pédagogique du scénario', blocks });
    }

    // ---------------------------------------------------------------- 7. training follow-up
    if (overview.followUp && overview.followUp.length > 0) {
      const rows: Cell[][] = overview.followUp.map((f) => [{ text: f.title, bold: true }, int(f.assigned), int(f.completed), pct(f.assigned > 0 ? f.completed / f.assigned : 0)]);
      const columns: Column[] = [{ label: 'Formation', width: 0.5 }, { label: 'Affectées', width: 0.17, align: 'right' }, { label: 'Terminées', width: 0.17, align: 'right' }, { label: 'Taux', width: 0.16, align: 'right' }];
      sections.push({ id: 'formation', title: 'Formation et accompagnement', intro: 'Seules les formations liées à ces campagnes figurent ici (affectées après un clic). Une formation affectée à la main n’y apparaît pas.', blocks: [{ kind: 'table', columns, rows }] });
    }

    // ---------------------------------------------------------------- 8. action plan
    if (analysis && analysis.actions.length > 0) {
      sections.push({
        id: 'plan', title: 'Plan d’action',
        intro: 'Propositions déduites de règles explicites appliquées aux chiffres de ce rapport, par ordre de priorité. Leurs effets sont attendus et non garantis ; les échéances sont des suggestions.',
        blocks: [{ kind: 'actionPlan', items: analysis.actions.map((a) => ({ action: a.action, rows: [['Constat', `${a.trigger.replace(/\.$/, '')} : ${a.figure}.`], ['Périmètre', a.scope], ['Effet attendu, non garanti', a.expected], ['Mesure', a.measure], ...(a.caveat ? [['Réserve', a.caveat] as [string, string]] : []), ...(a.horizon ? [['Échéance suggérée', a.horizon.replace(/^Suggestion : /, '').replace(/^./, (ch) => ch.toUpperCase())] as [string, string]] : [])] })) }],
      });
    }
  }

  // ------------------------------------------------------------------ 9. method (only for a report that has results: an empty one has nothing to define)
  if (state === 'ok') {
    const blocks: Block[] = [];
    const withScope = state === 'ok';
    if (withScope) {
      blocks.push({ kind: 'heading', text: 'Périmètre', keep: 120 });
      blocks.push({ kind: 'facts', rows: scopeFacts(), labelWidth: 112, compact: true });
    }
    blocks.push({ kind: 'heading', text: 'Définitions', keep: 120 });
    blocks.push({ kind: 'facts', rows: definitions(), labelWidth: 112, compact: true });
    blocks.push({ kind: 'heading', text: 'Limites de la mesure', keep: 80 });
    blocks.push({ kind: 'bullets', items: limits() });
    if (!isCampaign && !overview.groupName && !overview.restrictedToGroups && state === 'ok') {
      blocks.push({ kind: 'heading', text: 'Lien avec le rapport de maturité (Humely Risk)', keep: 100 });
      blocks.push({ kind: 'paragraph', small: true, text: typeset('Le « Rapport direction » du module Risque ne mesure pas la même chose. Il note, personne par personne, quatre comportements de 0 à 100 à partir des simulations et des formations (modèle HRM_V1), et les lit avec ses propres seuils (75 : solide ; 50 : à pratiquer). Le présent rapport compte des événements sur des envois et les situe par rapport aux seuils de vigilance de Humely. Un même comportement peut donc être au-dessus du seuil de vigilance ici et « à renforcer » là-bas : ce sont deux lectures de nature différente, non une contradiction.') });
    }
    sections.push({ id: 'methode', title: withScope ? 'Méthodologie et limites' : 'Méthodologie', blocks });
  }

  // ------------------------------------------------------------------ 10. annex
  {
    const blocks: Block[] = [{ kind: 'facts', rows: evidence(), mono: ['Identifiant de la campagne', 'Identifiant de l’archive'] }, { kind: 'note', tone: 'neutral', text: INTEGRITY_NOTE }];
    if (state === 'ok' && !isCampaign && campaignsSorted.length > 0) {
      blocks.push({ kind: 'heading', text: 'Identifiants des campagnes incluses', keep: 90 });
      blocks.push({ kind: 'table', size: 7.6, columns: [{ label: 'Campagne', width: 0.5 }, { label: 'Identifiant', width: 0.5, mono: true }], rows: campaignsSorted.map((r) => [{ text: r.name, bold: true }, r.campaignId]) });
    }
    if (pendingAll.length > 0) {
      blocks.push({ kind: 'heading', text: 'Campagnes de la période non comptées', keep: 60 });
      blocks.push({ kind: 'paragraph', small: true, text: 'Encore en cours de mesure à la date du rapport : leurs chiffres ne figurent dans aucun indicateur.' });
      blocks.push({ kind: 'bullets', items: pendingAll.map((p) => typeset(`${p.name} : ${p.measuredAt ? `résultats définitifs le ${longDate(p.measuredAt, tz)}` : 'envoi en cours'}`)) });
    }
    sections.push({ id: 'annexe', title: 'Annexe : traçabilité', blocks });
  }

  const title = isCampaign ? overview.campaignName ?? 'Campagne' : overview.groupName ? `Résultats des simulations · ${overview.groupName}` : 'Résultats des simulations de phishing';
  return {
    family: isCampaign ? 'campaign' : 'organization',
    legacy,
    eyebrow: isCampaign ? 'Rapport de campagne · Simulation de phishing' : 'Rapport d’organisation · Simulations de phishing',
    title: typeset(title),
    state,
    reliability,
    cover: { facts: coverFacts.map(([a, b]) => [a, typeset(b)] as Fact), summary: coverSummary ? typeset(coverSummary) : null, notices: notices.map((n) => ({ ...n, text: typeset(n.text) })) },
    sections: sections.map((s) => ({ ...s, blocks: s.blocks.map(typesetBlock) })),
    runningTitle: isCampaign ? `Rapport de campagne · ${overview.campaignName ?? ''}` : `Rapport d’organisation · ${periodText}`,
    keywords: [isCampaign ? 'rapport de campagne' : 'rapport d’organisation', 'simulation de phishing', isCampaign ? null : periodText].filter(Boolean).join(', '),
  };

  // ================================================================ helpers (closures over the overview)

  function legacyHeadline(): string {
    const part = (n: number, rate: number, what: string) => (n === 0 ? `aucun n’a conduit à ${what} (${pct(rate)})` : `${int(n)} ${n > 1 ? 'ont' : 'a'} conduit à ${what} (${pct(rate)})`);
    return typeset(`Sur ${plural(c.sent, 'e-mail envoyé', 'e-mails envoyés')}, ${part(c.clicked, k.clickRate.value, 'un clic sur le lien')}, ${part(c.submitted, k.submissionRate.value, 'une saisie d’identifiants')} et ${part(c.reported, k.reportRate.value, 'un signalement')}.`);
  }

  function keyFigures(): FigureView[] {
    const rel = reliability ?? 'reliable';
    const previousSent = k.sent.previous ?? 0;
    const comparable = !isCampaign && Boolean(overview.comparison?.available) && isUsable(c.sent) && isUsable(previousSent);
    const delta = (value: number | null, higherIsBetter: boolean): FigureView['note'] => {
      if (!comparable || value === null) return undefined;
      const n = Math.round(value * 100);
      return { text: `${ptsDelta(value)} vs période préc.`, tone: n === 0 ? 'neutral' : (n > 0) === higherIsBetter ? 'positive' : 'attention' };
    };
    const reliabilityNote: FigureView['note'] = RELIABILITY_NOTE[rel] ? { text: `n = ${int(c.sent)} · ${RELIABILITY_NOTE[rel]}`, tone: 'attention', sample: rel === 'insufficient' ? 'insufficient' : 'indicative' } : undefined;
    const scoreDelta = k.awarenessScore.delta;
    const scoreNote: FigureView['note'] = comparable && scoreDelta !== null ? { text: `${scoreDelta > 0 ? '+' : scoreDelta < 0 ? '−' : ''}${Math.abs(scoreDelta)}${NBSP}pt${Math.abs(scoreDelta) > 1 ? 's' : ''} vs période préc.`, tone: scoreDelta === 0 ? 'neutral' : scoreDelta > 0 ? 'positive' : 'attention' } : undefined;
    const submissionFigure: FigureView = submissionBase === 0
      ? { label: 'Identifiants saisis', value: '—', detail: 'non mesuré', note: undefined }
      : { label: 'Identifiants saisis', value: pct(c.submitted / submissionBase), detail: `${int(c.submitted)} sur ${int(submissionBase)} envois${submissionBase < c.sent ? ' avec page' : ''}`, note: submissionBase < c.sent ? undefined : reliabilityNote ?? delta(k.submissionRate.delta, false) };
    return [
      { label: 'Taux de clic', value: pct(k.clickRate.value), detail: `${int(c.clicked)} sur ${int(c.sent)} envois`, note: reliabilityNote ?? delta(k.clickRate.delta, false), accent: 'click', ratio: k.clickRate.value },
      { ...submissionFigure, accent: 'submission', ratio: submissionBase === 0 ? null : c.submitted / submissionBase },
      { label: 'Signalement', value: pct(k.reportRate.value), detail: `${int(c.reported)} sur ${int(c.sent)} envois`, note: reliabilityNote ?? delta(k.reportRate.delta, true), accent: 'report', ratio: k.reportRate.value },
      { label: 'Score', value: `${k.awarenessScore.value}/100`, detail: `moyenne de ${int(c.sent)} envois`, note: reliabilityNote ?? scoreNote, accent: 'score', ratio: k.awarenessScore.value / 100 },
    ];
  }

  function indicatorTable(): Block {
    const sent = c.sent;
    const share = (n: number, of = sent) => (of > 0 ? n / of : 0);
    const interval = (n: number, of = sent) => {
      const w = wilsonInterval(n, of);
      return w ? `${Math.round(w.low * 100)}–${Math.round(w.high * 100)}${NBSP}%` : '—';
    };
    const columns: Column[] = [
      { label: 'Indicateur', width: 0.34 }, { label: 'Nombre', width: 0.12, align: 'right' }, { label: 'Sur', width: 0.12, align: 'right' },
      { label: 'Taux', width: 0.1, align: 'right' }, { label: 'Marge à 95 %', width: 0.16, align: 'right' }, { label: 'Nature', width: 0.16, align: 'right' },
    ];
    const rows: Cell[][] = [];
    type Hue = 'click' | 'submission' | 'report' | 'neutral';
    const HUE: Record<Hue, string | undefined> = { click: TEXT_COLOR.click, submission: TEXT_COLOR.submission, report: TEXT_COLOR.report, neutral: undefined };
    const row = (label: string, sub: string | undefined, count: number | null, base: number | null, rate: number | null, nature: Nature, withInterval = true, hue: Hue = 'neutral') => rows.push([
      sub ? { text: label, bold: true, sub, subText: true } : { text: label, bold: true },
      count === null ? '—' : { text: int(count), bold: hue !== 'neutral', color: HUE[hue] },
      base === null ? '—' : int(base),
      rate === null ? '—' : { text: pct(rate), bold: true, color: HUE[hue], fill: hue === 'neutral' ? undefined : tint(rate, hue, true) },
      withInterval && count !== null && base ? interval(count, base) : '—', { text: NATURE_LABELS[nature], color: '#475569' },
    ]);
    if (c.targeted !== undefined) row('Destinataires prévus', undefined, c.targeted, null, null, 'observed', false);
    row('E-mails envoyés', undefined, sent, c.targeted ?? null, c.targeted ? sent / c.targeted : null, 'observed', false);
    if (c.failed !== undefined && c.failed > 0) row('Échecs d’envoi', undefined, c.failed, c.targeted ?? null, c.targeted ? c.failed / c.targeted : null, 'observed', false);
    row('Clic sur le lien', undefined, c.clicked, sent, k.clickRate.value, 'observed', true, 'click');
    const showVisits = campaign ? campaign.hasLandingPage : c.visited !== undefined && c.visited !== c.clicked;
    if (showVisits && c.visited !== undefined) row('Page de simulation visitée', undefined, c.visited, sent, share(c.visited), 'observed', true, 'click');
    if (submissionBase > 0) row('Identifiants saisis', submissionBase < sent ? `sur les envois comportant une page de simulation` : undefined, c.submitted, submissionBase, c.submitted / submissionBase, 'observed', true, 'submission');
    else rows.push([{ text: 'Identifiants saisis', bold: true, sub: 'Aucune page de simulation : non mesurable', subText: true }, '—', '—', '—', '—', { text: 'Non mesuré', color: '#475569' }]);
    row('Signalements', undefined, c.reported, sent, k.reportRate.value, 'observed', true, 'report');
    if (c.openedDetected !== undefined && c.openedInferred !== undefined) {
      row('Ouvertures détectées (peu fiable)', undefined, c.openedDetected, sent, share(c.openedDetected), 'observed');
    }
    return { kind: 'table', columns, rows, size: 8, caption: 'Marge à 95 % : intervalle de confiance d’un taux (méthode de Wilson). Plus l’échantillon est petit, plus il est large ; elle ne mesure pas les biais de la mesure (voir les limites).' };
  }

  function scopeFacts(): Fact[] {
    const base: Fact[] = isCampaign
      ? [
          ['Campagne', overview.campaignName ?? '—'],
          ...(campaign?.scenario ? [['Scénario', campaign.scenario.name] as Fact] : []),
          ...(campaign?.startedAt ? [['Lancement', dateTime(campaign.startedAt, tz)] as Fact] : []),
          ...(campaign?.completedAt ? [['Fin des envois', dateTime(campaign.completedAt, tz)] as Fact] : []),
          ...(campaign?.measuredAt ? [['Fin de l’observation', `${dateTime(campaign.measuredAt, tz)}, ${plural(campaign.observationDays ?? observationDays, 'jour', 'jours')} après le dernier envoi`] as Fact] : []),
          ...(c.targeted !== undefined ? [['Population ciblée', `${plural(c.targeted, 'destinataire prévu', 'destinataires prévus')}, ${plural(c.sent, 'e-mail envoyé', 'e-mails envoyés')}${c.failed ? `, ${plural(c.failed, 'échec', 'échecs')} d’envoi` : ''}`] as Fact] : []),
          ['Périmètre des chiffres', overview.restrictedToGroups ? scopeLabel : 'Les destinataires de cette campagne (et non l’ensemble de l’organisation)'],
        ]
      : [
          ['Période', periodText],
          ['Campagnes retenues', `${overview.measurement?.mode === 'final' ? `Envoyées pendant la période, dont les résultats sont définitifs (fenêtre d’observation de ${observationDays} jours terminée)` : 'Envoyées pendant la période et retenues par les filtres'}${suppressed ? '' : ` : ${int(k.campaignCount.value)}`}`],
          ['Population', suppressed ? 'Masquée : sous le seuil de confidentialité' : `${plural(overview.people?.distinct ?? k.participantCount.value, 'personne distincte', 'personnes distinctes')}, ${plural(c.sent, 'envoi', 'envois')}`],
          ['Périmètre des chiffres', scopeLabel],
          ...(overview.filters.status ? [['Filtre de statut', STATUS_LABELS[overview.filters.status] ?? overview.filters.status] as Fact] : []),
          ...(overview.comparison?.available ? [['Période de comparaison', `${longDate(overview.period.comparisonFrom, tz)} – ${longDate(lastDayOf(overview.period.comparisonTo), tz)} (même durée, juste avant)`] as Fact] : []),
        ];
    return base.map(([a, b]) => [a, typeset(b)] as Fact);
  }

  function definitions(): Fact[] {
    const org = !isCampaign;
    const scoreFacts: Fact[] = [['Score de sensibilisation', overview.scoreExplanation]];
    if (overview.scoreModel) {
      const gap = overview.scoreModel.ignoringOpens - k.awarenessScore.value;
      scoreFacts.push(['Conventions du score', `Barème ${overview.scoreModel.version}. Score d’une campagne : moyenne des scores de ses envois. Score d’une période, d’un groupe ou de l’organisation : moyenne des scores de tous les envois du périmètre, soit les scores de campagne pondérés par leur nombre d’envois, jamais leur moyenne simple. Évolution : écart de points entre deux scores du même barème, à partir de ${SAMPLE_POLICY.insufficientBelow} envois de chaque côté.`]);
      scoreFacts.push(['Sensibilité à l’ouverture', `Une ouverture détectée vaut 75, aucune interaction mesurée vaut 90, alors que l’ouverture n’est détectée que si la messagerie charge le pixel de suivi. Si une ouverture détectée comptait comme une absence d’interaction mesurée, le score serait de ${overview.scoreModel.ignoringOpens} au lieu de ${k.awarenessScore.value}${gap === 0 ? ' (aucun écart)' : ` (${gap > 0 ? '+' : '−'}${Math.abs(gap)}${NBSP}pt${Math.abs(gap) > 1 ? 's' : ''})`}. Ce chiffre mesure la dépendance du score à ce pixel ; il ne remplace pas le score.`]);
    }
    return [
      ['Envoi', org ? 'Un e-mail de simulation reçu par une personne pour une campagne : trois campagnes pour la même personne font trois envois et une personne distincte.' : 'Un e-mail de simulation accepté par le serveur d’envoi pour un destinataire.'],
      ['Taux', `Rapportés aux envois ; chaque envoi compte une fois, même après plusieurs clics.${org ? ' Pour une période : somme des réactions sur somme des envois, jamais une moyenne de pourcentages de campagnes.' : ''} Le taux de saisie n’est rapporté qu’aux envois comportant une page de simulation.`],
      ['Clic, saisie, signalement', 'Clic : requête sur le lien unique du destinataire, hors clics automatiques écartés. Saisie : formulaire de la page de simulation validé, sans valeur collectée. Signalement : enregistré par Humely, avant ou après une erreur ; le taux de signalement les compte tous.'],
      ...scoreFacts,
      ['Seuils de vigilance', `Seuils fixes de Humely, pas une moyenne de référence du secteur : clic au-delà de ${pct(THRESHOLDS.HIGH_CLICK_RATE)}, saisie au-delà de ${pct(THRESHOLDS.HIGH_SUBMISSION_RATE)}, signalement en dessous de ${pct(THRESHOLDS.LOW_REPORT_RATE)}, écart de groupe d’au moins ${Math.round(THRESHOLDS.GROUP_DEVIATION * 100)} points, variation de score d’au moins ${THRESHOLDS.SCORE_CHANGE} points.`],
      ['Fiabilité de l’échantillon', `Selon le nombre d’envois : moins de ${SAMPLE_POLICY.insufficientBelow}, aucun constat, comparaison ni recommandation n’en est tiré ; de ${SAMPLE_POLICY.insufficientBelow} à ${SAMPLE_POLICY.reliableFrom - 1}, résultat indicatif ; à partir de ${SAMPLE_POLICY.reliableFrom}, résultat comparable aux seuils. C’est une règle statistique, distincte du seuil de confidentialité (${minGroup} personnes), qui protège les personnes.`],
    ].map(([a, b]) => [a, typeset(b)] as Fact);
  }

  function limits(): string[] {
    const out: string[] = [];
    if (c.openedDetected !== undefined || overview.funnel.length > 0) out.push('Ouvertures indicatives : certaines messageries bloquent le pixel de suivi, d’autres préchargent les images sans que personne n’ait lu le message. Un clic sans ouverture détectée est compté comme une ouverture déduite.');
    out.push('Clics : les clics identifiés comme automatiques (outils de sécurité de messagerie) sont écartés ; un outil non identifié peut encore être compté comme un clic.');
    out.push('Un envoi est un e-mail accepté par le serveur d’envoi ; sa remise en boîte de réception n’est pas confirmée.');
    out.push('Aucune valeur saisie sur la page de simulation n’est collectée ni conservée : seul le fait de valider le formulaire est enregistré.');
    out.push('Signalements : seuls ceux enregistrés par Humely sont comptés. Un message signalé uniquement auprès d’un service interne n’y figure pas, et Humely ne sait pas si le canal de signalement est déployé chez le client.');
    if (!isCampaign && overview.submissionMeasurable !== undefined && overview.submissionMeasurable !== null && overview.submissionMeasurable < c.sent) out.push(`La saisie d’identifiants ne se mesure que sur les campagnes comportant une page de simulation (${int(overview.submissionMeasurable)} envois sur ${int(c.sent)}).`);
    if (isCampaign && campaign && !campaign.hasLandingPage) out.push('Cette campagne n’a pas de page de simulation : aucune saisie n’y est possible, son absence n’est donc pas une mesure.');
    if (c.visited !== undefined && c.visited > c.clicked) out.push(typeset(`${plural(c.visited - c.clicked, 'visite', 'visites')} de la page de simulation sans clic enregistré sur le lien : comptées dans « Clic ou visite » de la répartition, pas dans le taux de clic.`));
    if (isCampaign) out.push('La comparaison avec la campagne précédente, lorsqu’elle existe, porte sur la dernière campagne terminée de l’organisation, quels que soient son scénario et ses destinataires.');
    out.push(`Groupes : seuls ceux qui comptent au moins ${minGroup} personnes ayant reçu une simulation sont détaillés (seuil de confidentialité).`);
    out.push('Le score de sensibilisation est un indicateur pédagogique de comparaison, pas une mesure du risque réel.');
    return out;
  }

  function evidence(): Fact[] {
    const rows: Fact[] = [
      ['Document', isCampaign ? 'Rapport de campagne de simulation de phishing' : 'Rapport d’organisation : simulations de phishing'],
      ['Organisation', overview.organization.name],
      ...(isCampaign
        ? [['Campagne', overview.campaignName ?? '—'] as Fact, ...(campaign ? [['Identifiant de la campagne', campaign.id] as Fact, ['Statut', STATUS_LABELS[campaign.status] ?? campaign.status] as Fact] : [])]
        : [['Période', periodText] as Fact, ['Campagnes incluses', suppressed ? 'Masqué : sous le seuil de confidentialité' : int(k.campaignCount.value)] as Fact]),
      ['Périmètre des chiffres', scopeLabel],
      ['Version de méthode', overview.methodVersion ? `Méthode ${overview.methodVersion}${overview.scoreModel ? ` · barème ${overview.scoreModel.version}` : ''}` : 'Méthode d’origine (version 1)'],
      ['Origine des chiffres', ctx.snapshot ? `Rapport archivé « ${ctx.snapshot.name} », figé le ${dateTime(ctx.snapshot.createdAt, tz)} : chiffres et conclusions de l’archive, non recalculés` : 'Calculés au moment de la génération à partir des événements enregistrés par Humely'],
      ...(ctx.snapshot ? [['Identifiant de l’archive', ctx.snapshot.id] as Fact] : []),
      ['Généré le', dateTime(ctx.generatedAt, tz)],
      ['Données personnelles', `Résultats agrégés uniquement, aucun nom. Groupes de moins de ${minGroup} personnes non détaillés.`],
    ];
    return rows.map(([a, b]) => [a, typeset(b)] as Fact);
  }
}

const COLOR_POSITIVE = '#047857';
const COLOR_ATTENTION = '#b45309';

export const INTEGRITY_NOTE = 'Document généré automatiquement à partir des données enregistrées dans Humely. Il n’est pas signé et son intégrité n’est garantie par aucun mécanisme cryptographique.';

/** The scenario of a campaign row, without repeating the campaign's own name. */
function lureShort(scenario: { name: string; category?: string; difficulty?: string } | null | undefined, campaignName: string): string | null {
  if (!scenario) return null;
  const sameName = scenario.name.trim().toLowerCase() === campaignName.trim().toLowerCase();
  return [sameName ? null : scenario.name, categoryLabel(scenario.category), scenario.difficulty ? `difficulté ${difficultyLabel(scenario.difficulty)}` : null].filter(Boolean).join(' · ') || null;
}

/** "le 20 octobre 2026" when the sending started and ended the same day, "du 3 au 5 octobre 2026" otherwise. */
function sendSpan(startedAt: string, completedAt: string | null, tz?: string): string {
  if (!completedAt) return `depuis le ${longDate(startedAt, tz)}`;
  const from = longDate(startedAt, tz);
  const to = longDate(completedAt, tz);
  return from === to ? `le ${from}` : `du ${from} au ${to}`;
}

function signedInt(n: number): string {
  return n > 0 ? `+${int(n)}` : n < 0 ? `−${int(Math.abs(n))}` : '0';
}

/** Every string leaves the model typeset (no-break spaces, curly apostrophes, guillemets). */
function typesetBlock(block: Block): Block {
  const t = typeset;
  switch (block.kind) {
    case 'verdict': case 'note': case 'paragraph': return { ...block, text: t(block.text) };
    case 'heading': return { ...block, text: t(block.text) };
    case 'bullets': return { ...block, items: block.items.map(t) };
    case 'facts': return { ...block, rows: block.rows.map(([a, b]) => [a, t(b)] as Fact) };
    case 'table': return { ...block, caption: block.caption ? t(block.caption) : undefined };
    default: return block;
  }
}

// --- file names ---------------------------------------------------------------------------------------------------------

const isoDay = (value: string | Date, tz?: string) => new Date(value).toLocaleDateString('en-CA', { timeZone: tz ?? 'UTC' });

/** A name a person can recognise in their downloads, unique per scope, ASCII, with no personal data (organisation and group names only). */
export function reportFileName(overview: ReportOverview, ctx: { generatedAt: Date; snapshot?: { name: string } | null }): string {
  const tz = overview.timeZone;
  if (ctx.snapshot) return `rapport-archive-${slug(ctx.snapshot.name, 60)}.pdf`;
  if (overview.scope === 'campaign') return `rapport-campagne-${slug(overview.campaignName ?? 'campagne')}-${isoDay(ctx.generatedAt, tz)}.pdf`;
  const range = `${isoDay(overview.period.from, tz)}_${isoDay(lastDayOf(overview.period.to), tz)}`;
  return `rapport-simulations-${slug(overview.organization.name, 32)}-${range}${overview.groupName ? `-groupe-${slug(overview.groupName, 24)}` : ''}.pdf`;
}
