// Pure editorial model of the PDF reports (Jest-testable, no pdfkit, no database): what the report SAYS, built only from the
// ReportOverview the API already computed — the same object the Reports page renders. Nothing here computes a business
// metric: rates come from `overview.kpis` (so the PDF and the page round them identically), counts from `overview.counts`
// (buildKpis, campaigns/campaign-funnel.ts). Every sentence is deterministic and traceable to a figure of the overview.
import { THRESHOLDS } from '../thresholds';
import { COMPARISON_REASON_LABELS } from '../comparison';
import type { ReportCounts, ReportOverview } from '../reports.service';
import { dateTime, int, lastDayOf, longDate, OBJECTIVE_LABELS, pct, plural, ptsDelta, shortDate, STATUS_LABELS, typeset } from './format';

export type Tone = 'neutral' | 'attention' | 'positive';
/** What kind of statement a line is — printed next to it, so an observed fact is never read as an interpretation. */
export type Nature = 'observed' | 'calculated' | 'interpretation' | 'proposed' | 'recorded';
export const NATURE_LABELS: Record<Nature, string> = {
  observed: 'Observé', calculated: 'Calculé', interpretation: 'Interprétation', proposed: 'Action proposée', recorded: 'Enregistré dans Humely',
};

export type OutcomeKey = 'REPORTED' | 'IGNORED' | 'OPENED_ONLY' | 'CLICKED_OR_VISITED' | 'SUBMITTED';
export type Outcome = { key: OutcomeKey; label: string; hint: string; count: number };
export type KeyFigure = { label: string; value: string; detail: string; delta?: { text: string; tone: Tone } };
/** `routine`: proposed whatever the results (the follow-up measurement) — kept out of the synthesis, which lists only priorities
 * drawn from the findings. */
export type Statement = { nature: Nature; text: string; tone: Tone; basis?: string; routine?: boolean };
export type MetricRow = { label: string; definition: string; count: number | null; base: number | null; rate: string | null; nature: Nature };
export type Fact = [label: string, value: string];
export type GroupRow = { name: string; people: number; sent: number; clickRate: number; submissionRate: number; reportRate: number };
export type CampaignRow = { id: string; name: string; launched: string; status: string; sent: number; click: string; submission: string; report: string };
export type ComparisonRow = { label: string; previous: string; current: string; delta: string; tone: Tone };

export type ReportModel = {
  family: 'campaign' | 'organization';
  eyebrow: string;
  title: string;
  /** Under the title: organisation, period or dates, scope. */
  meta: Fact[];
  state: 'ok' | 'no-data' | 'suppressed';
  stateMessage: string | null;
  /** Results that may still move (observation window not over, campaign still sending, campaigns left out). */
  caveats: string[];
  headline: string | null;
  outcomes: Outcome[];
  outcomeTotal: number;
  /** Under the outcome bar, when page visits without a recorded click would otherwise contradict the click rate. */
  outcomeNote: string | null;
  keyFigures: KeyFigure[];
  comparisonNote: string | null;
  findings: Statement[];
  analysis: Statement[];
  priorities: Statement[];
  followUp: Statement[];
  scope: Fact[];
  definitions: Fact[];
  limits: string[];
  metrics: MetricRow[];
  groups: GroupRow[];
  groupNote: string;
  averageClickRate: number | null;
  comparison: ComparisonRow[] | null;
  comparisonPeriod: string | null;
  scoreSeries: { name: string; score: number }[];
  trend: { date: string; clickRate: number; submissionRate: number; reportRate: number }[];
  campaigns: CampaignRow[];
  pending: string[];
  evidence: Fact[];
  /** Factual limits of the document itself (generation, signature, integrity) — no compliance statement. */
  integrityNote: string;
  /** Running header of every page after the first. */
  runningTitle: string;
};

export type RenderContext = {
  generatedAt: Date;
  /** Set when the PDF renders an archived snapshot (report_snapshots): its figures are frozen, not recomputed. */
  snapshot?: { id: string; name: string; createdAt: string | Date } | null;
};

const OUTCOME_LABELS: Record<OutcomeKey, { label: string; hint: string }> = {
  REPORTED: { label: 'Signalé', hint: 'y compris après un clic' },
  IGNORED: { label: 'Aucune réaction', hint: 'ni ouverture ni clic mesurés' },
  OPENED_ONLY: { label: 'Ouvert, sans clic', hint: 'ouverture détectée, rien d’autre' },
  CLICKED_OR_VISITED: { label: 'Clic ou visite', hint: 'lien cliqué ou page ouverte, sans saisie' },
  SUBMITTED: { label: 'Identifiants saisis', hint: 'formulaire validé, sans signalement' },
};
const OUTCOME_ORDER: OutcomeKey[] = ['REPORTED', 'IGNORED', 'OPENED_ONLY', 'CLICKED_OR_VISITED', 'SUBMITTED'];

/** Counts behind the rates; reports archived before `counts` existed fall back on the funnel's unique counts. */
export function countsOf(overview: ReportOverview): Partial<ReportCounts> & { sent: number; clicked: number; submitted: number; reported: number } {
  if (overview.counts) return overview.counts;
  const step = (key: string) => overview.funnel.find((s) => s.key === key)?.unique ?? 0;
  return { sent: step('sent'), clicked: step('clicked'), visited: step('visited'), submitted: step('submitted'), reported: step('reported') };
}

function headlineOf(overview: ReportOverview): string | null {
  if (!overview.hasData) return null;
  const c = countsOf(overview);
  const { clickRate, submissionRate, reportRate } = overview.kpis;
  // The three rates of the sentence are the KPI values themselves (same rounding as the page), counts alongside; the verb
  // agrees with the count ("1 a conduit", "6 ont conduit").
  const part = (n: number, rate: number, what: string) => (n === 0 ? `aucun n’a conduit à ${what} (${pct(rate)})` : `${int(n)} ${n > 1 ? 'ont' : 'a'} conduit à ${what} (${pct(rate)})`);
  return typeset(`Sur ${plural(c.sent, 'e-mail envoyé', 'e-mails envoyés')}, ${part(c.clicked, clickRate.value, 'un clic sur le lien')}, ${part(c.submitted, submissionRate.value, 'une saisie d’identifiants')} et ${part(c.reported, reportRate.value, 'un signalement')}.`);
}

function deltaOf(delta: number | null, higherIsBetter: boolean, previousLabel: string): KeyFigure['delta'] | undefined {
  if (delta === null) return undefined;
  const tone: Tone = Math.round(delta * 100) === 0 ? 'neutral' : (delta > 0) === higherIsBetter ? 'positive' : 'attention';
  return { text: `${ptsDelta(delta)}${previousLabel}`, tone };
}

/** The recommendation's observation, so a priority is never generic — matched on the fixed wording of buildRecommendations. */
function basisOf(recommendation: string, overview: ReportOverview): string | undefined {
  const k = overview.kpis;
  if (recommendation.includes('simulation ciblée')) return `Clic ${pct(k.clickRate.value)} (seuil ${pct(THRESHOLDS.HIGH_CLICK_RATE)}), saisie ${pct(k.submissionRate.value)} (seuil ${pct(THRESHOLDS.HIGH_SUBMISSION_RATE)})`;
  if (recommendation.includes('procédure de signalement')) return `Signalement ${pct(k.reportRate.value)}, sous le seuil de ${pct(THRESHOLDS.LOW_REPORT_RATE)}`;
  if (recommendation.includes('groupes identifiés')) return `Groupe(s) dont le taux de clic dépasse la moyenne d’au moins ${Math.round(THRESHOLDS.GROUP_DEVIATION * 100)} points`;
  if (recommendation.includes('Suivre l’évolution')) return 'Mesure de suivi, quel que soit le résultat';
  return undefined;
}

const toneOfInsight = (text: string): Tone => (/progresse|Amélioration/.test(text) ? 'positive' : 'attention');

function analysisOf(overview: ReportOverview): Statement[] {
  if (!overview.hasData) return [];
  const c = countsOf(overview);
  const k = overview.kpis;
  const out: Statement[] = [];
  if (c.submitted > 0) {
    out.push({ nature: 'interpretation', tone: 'attention', text: typeset(`${plural(c.submitted, 'saisie', 'saisies')} d’identifiants sur la page de simulation : lors d’une attaque réelle comparable, ces comptes auraient pu être exposés. C’est le comportement à traiter en premier.`) });
  } else if (c.clicked > 0) {
    out.push({ nature: 'interpretation', tone: 'neutral', text: 'Des liens ont été cliqués, mais aucun identifiant n’a été saisi : la page de simulation a été reconnue ou abandonnée avant la saisie.' });
  }
  if (k.reportRate.value < THRESHOLDS.LOW_REPORT_RATE) {
    out.push({ nature: 'interpretation', tone: 'attention', text: typeset(`Le signalement reste rare (${pct(k.reportRate.value)}) : la plupart des destinataires n’ont pas alerté via les moyens de signalement suivis par Humely. Un message suspect non signalé ne peut pas être traité par l’équipe sécurité.`) });
  } else {
    out.push({ nature: 'interpretation', tone: 'positive', text: typeset(`Le réflexe de signalement est présent (${pct(k.reportRate.value)}, au-dessus du seuil de ${pct(THRESHOLDS.LOW_REPORT_RATE)}).`) });
  }
  if (c.sent < 20) {
    out.push({ nature: 'interpretation', tone: 'neutral', text: typeset(`L’échantillon est réduit (${plural(c.sent, 'envoi', 'envois')}) : une seule réaction fait varier un taux de ${Math.round(100 / Math.max(1, c.sent))} points. Ces résultats décrivent cette simulation ; ils ne se généralisent pas à l’ensemble du personnel.`) });
  }
  out.push({ nature: 'interpretation', tone: 'neutral', text: 'Un clic isolé ne mesure ni le niveau de vigilance d’une personne ni le risque global de l’organisation : ces résultats se lisent dans la durée, d’une simulation à l’autre.' });
  return out;
}

function limitsOf(overview: ReportOverview): string[] {
  const c = countsOf(overview);
  const limits = [
    'Ouvertures indicatives : certaines messageries bloquent le pixel de suivi, d’autres préchargent les images sans que personne n’ait lu le message. Un clic sans ouverture détectée est compté comme une ouverture déduite.',
    'Clics non filtrés : un outil de sécurité de messagerie qui ouvre automatiquement les liens peut être compté comme un clic.',
    'Un envoi est un e-mail accepté par le serveur d’envoi ; sa remise en boîte de réception n’est pas confirmée.',
    'Aucune valeur saisie sur la page de simulation n’est collectée ni conservée : seul le fait de valider le formulaire est enregistré.',
  ];
  if (c.visited !== undefined && c.visited > c.clicked) {
    limits.push(typeset(`${plural(c.visited - c.clicked, 'visite', 'visites')} de la page de simulation sans clic enregistré sur le lien : comptées dans « Clic ou visite » de la répartition des réactions, pas dans le taux de clic.`));
  }
  if (overview.insights.some((i) => i.includes('campagne précédente'))) {
    limits.push('« Campagne précédente » désigne la dernière campagne terminée de l’organisation, quels que soient son scénario et sa population : l’écart de score n’est pas une comparaison à périmètre identique.');
  }
  limits.push(`Groupes : seuls ceux qui comptent au moins ${overview.privacy?.minGroupSize ?? 5} personnes ayant reçu une simulation sont détaillés (seuil de confidentialité de l’organisation).`);
  limits.push('Le score de sensibilisation est un indicateur pédagogique de comparaison entre campagnes, pas une mesure du risque réel.');
  return limits;
}

function definitionsOf(overview: ReportOverview): Fact[] {
  const org = overview.scope === 'organization';
  return [
    ['Envoi', org ? 'Un e-mail de simulation reçu par une personne pour une campagne. Une personne ciblée par trois campagnes compte trois envois.' : 'Un e-mail de simulation accepté par le serveur d’envoi pour un destinataire.'],
    ['Taux', `Rapportés aux envois. Chaque envoi compte une fois, même après plusieurs clics.${org ? ' Les taux de la période sont la somme des réactions divisée par la somme des envois, jamais une moyenne de pourcentages de campagnes.' : ''}`],
    ['Ouverture', 'Pixel de suivi chargé, ou ouverture déduite d’un clic.'],
    ['Clic sur le lien', 'Requête enregistrée sur le lien unique du destinataire.'],
    ['Identifiants saisis', 'Formulaire de la page de simulation validé. Aucune valeur n’est collectée.'],
    ['Signalement', 'Signalement de l’e-mail de simulation enregistré par Humely.'],
    ['Réaction la plus avancée', 'Chaque envoi est classé une seule fois : signalé avant tout clic, puis identifiants saisis, puis clic ou visite, puis ouverture, sinon aucune réaction. Signaler après un clic compte comme un signalement.'],
    ['Score de sensibilisation', overview.scoreExplanation],
    ['Seuils de vigilance', `Seuils fixes de Humely, pas une moyenne de référence du secteur : clic au-delà de ${pct(THRESHOLDS.HIGH_CLICK_RATE)}, saisie au-delà de ${pct(THRESHOLDS.HIGH_SUBMISSION_RATE)}, signalement en dessous de ${pct(THRESHOLDS.LOW_REPORT_RATE)}.`],
  ].map(([a, b]) => [a, typeset(b)] as Fact);
}

function metricsOf(overview: ReportOverview): MetricRow[] {
  if (!overview.hasData) return [];
  const c = countsOf(overview);
  const k = overview.kpis;
  const sent = c.sent;
  const share = (n: number) => pct(sent > 0 ? n / sent : 0);
  const rows: MetricRow[] = [];
  if (c.targeted !== undefined) rows.push({ label: 'Destinataires prévus', definition: 'Envois préparés par la campagne', count: c.targeted, base: null, rate: null, nature: 'observed' });
  rows.push({ label: 'E-mails envoyés', definition: 'Acceptés par le serveur d’envoi', count: sent, base: c.targeted ?? null, rate: c.targeted ? pct(sent / c.targeted) : null, nature: 'observed' });
  if (c.failed !== undefined && c.failed > 0) rows.push({ label: 'Échecs d’envoi', definition: 'Refusés par le serveur d’envoi', count: c.failed, base: c.targeted ?? null, rate: c.targeted ? pct(c.failed / c.targeted) : null, nature: 'observed' });
  if (c.openedDetected !== undefined && c.openedInferred !== undefined) {
    rows.push({ label: 'Ouvertures détectées', definition: 'Pixel de suivi chargé', count: c.openedDetected, base: sent, rate: share(c.openedDetected), nature: 'observed' });
    rows.push({ label: 'Ouvertures déduites', definition: 'Clic sans ouverture détectée', count: c.openedInferred, base: sent, rate: share(c.openedInferred), nature: 'calculated' });
  }
  const opened = overview.funnel.find((s) => s.key === 'opened')?.unique ?? null;
  rows.push({ label: 'Taux d’ouverture (indicatif)', definition: 'Détectées et déduites', count: opened, base: sent, rate: pct(k.openRate.value), nature: 'calculated' });
  rows.push({ label: 'Clic sur le lien', definition: 'Taux de clic', count: c.clicked, base: sent, rate: pct(k.clickRate.value), nature: 'observed' });
  const showVisits = overview.campaign ? overview.campaign.hasLandingPage : c.visited !== undefined && c.visited !== c.clicked;
  if (showVisits && c.visited !== undefined) rows.push({ label: 'Page de simulation visitée', definition: 'Page affichée après le clic', count: c.visited, base: sent, rate: share(c.visited), nature: 'observed' });
  rows.push({ label: 'Identifiants saisis', definition: 'Taux de saisie', count: c.submitted, base: sent, rate: pct(k.submissionRate.value), nature: 'observed' });
  rows.push({ label: 'Signalements', definition: 'Taux de signalement', count: c.reported, base: sent, rate: pct(k.reportRate.value), nature: 'observed' });
  return rows;
}

const INTEGRITY_NOTE = 'Document généré automatiquement à partir des données enregistrées dans Humely. Il n’est pas signé et son intégrité n’est garantie par aucun mécanisme cryptographique.';

export function buildReportModel(overview: ReportOverview, ctx: RenderContext): ReportModel {
  const tz = overview.timeZone;
  const isCampaign = overview.scope === 'campaign';
  const k = overview.kpis;
  const c = countsOf(overview);
  const suppressed = Boolean(overview.privacy?.suppressedGroup);
  const state: ReportModel['state'] = suppressed ? 'suppressed' : overview.hasData ? 'ok' : 'no-data';
  const pendingAll = overview.measurement?.mode === 'final' ? overview.measurement.pending : [];
  const observationDays = overview.measurement?.observationDays ?? 7;

  const scopeLabel = overview.groupName ? `Groupe « ${overview.groupName} »` : overview.restrictedToGroups ? `Vos groupes : ${overview.restrictedToGroups.join(', ') || 'aucun'}` : overview.filters.campaignIds.length > 0 && !isCampaign ? `${plural(overview.filters.campaignIds.length, 'campagne sélectionnée', 'campagnes sélectionnées')}` : 'Toute l’organisation';
  const periodText = `${longDate(overview.period.from, tz)} – ${longDate(lastDayOf(overview.period.to), tz)}`;
  const campaign = overview.campaign;

  const meta: Fact[] = isCampaign
    ? [
        ['Organisation', overview.organization.name],
        ...(campaign?.startedAt ? [['Envoi', sendSpan(campaign.startedAt, campaign.completedAt, tz)] as Fact] : [['Clôture', longDate(overview.period.to, tz)] as Fact]),
        ...(campaign?.scenario ? [['Scénario', campaign.scenario.name] as Fact] : []),
        ...(overview.restrictedToGroups ? [['Périmètre', scopeLabel] as Fact] : []),
      ]
    : [['Organisation', overview.organization.name], ['Période', periodText], ['Périmètre', scopeLabel]];

  const caveats: string[] = [];
  if (isCampaign && campaign) {
    if (campaign.status !== 'COMPLETED') caveats.push(`Campagne ${STATUS_LABELS[campaign.status]?.toLowerCase() ?? campaign.status} : les résultats sont partiels.`);
    else if (campaign.measuredAt && new Date(campaign.measuredAt).getTime() > ctx.generatedAt.getTime()) caveats.push(`Résultats provisoires : la fenêtre d’observation de ${observationDays} jours se termine le ${longDate(campaign.measuredAt, tz)}. Des réactions tardives peuvent encore modifier ces chiffres.`);
  }
  if (pendingAll.length > 0) caveats.push(`${plural(pendingAll.length, 'campagne de la période est', 'campagnes de la période sont')} encore en cours de mesure et ${pendingAll.length > 1 ? 'ne sont pas comptées' : 'n’est pas comptée'} : leurs chiffres seront intégrés ${observationDays} jours après leur dernier envoi.`);

  const stateMessage = suppressed
    ? `Résultats masqués : ce périmètre compte moins de ${overview.privacy?.minGroupSize ?? 5} personnes ayant reçu une simulation. Afficher ses chiffres reviendrait à montrer des résultats individuels.`
    : !overview.hasData
      ? isCampaign ? 'Aucun résultat : cette campagne n’a encore envoyé aucun e-mail.'
        : overview.measurement?.mode === 'final' ? 'Aucun résultat sur cette période : aucune campagne aux résultats définitifs n’y a été envoyée.' : 'Aucun résultat sur cette période : aucune simulation retenue n’y a été envoyée.'
      : null;

  const outcomes = OUTCOME_ORDER.map((key) => ({ key, ...OUTCOME_LABELS[key], count: overview.behaviorBreakdown[key] ?? 0 }));
  const outcomeTotal = outcomes.reduce((s, o) => s + o.count, 0);

  const previousLabel = '';
  const keyFigures: KeyFigure[] = state === 'ok' ? [
    { label: 'Taux de clic', value: pct(k.clickRate.value), detail: `${int(c.clicked)} sur ${plural(c.sent, 'envoi', 'envois')}`, delta: deltaOf(k.clickRate.delta, false, previousLabel) },
    { label: 'Identifiants saisis', value: pct(k.submissionRate.value), detail: `${int(c.submitted)} sur ${plural(c.sent, 'envoi', 'envois')}`, delta: deltaOf(k.submissionRate.delta, false, previousLabel) },
    { label: 'Signalement', value: pct(k.reportRate.value), detail: `${int(c.reported)} sur ${plural(c.sent, 'envoi', 'envois')}`, delta: deltaOf(k.reportRate.delta, true, previousLabel) },
    {
      label: 'Score', value: `${k.awarenessScore.value}/100`, detail: 'de sensibilisation, sur 100',
      delta: k.awarenessScore.delta === null ? undefined : { text: `${k.awarenessScore.delta > 0 ? '+' : k.awarenessScore.delta < 0 ? '−' : ''}${Math.abs(k.awarenessScore.delta)} point${Math.abs(k.awarenessScore.delta) > 1 ? 's' : ''}`, tone: k.awarenessScore.delta === 0 ? 'neutral' : k.awarenessScore.delta > 0 ? 'positive' : 'attention' },
    },
  ] : [];

  const comparisonNote = isCampaign || state !== 'ok' || !overview.comparison ? null
    : overview.comparison.available
      ? `Écarts par rapport à la période précédente de même durée (${shortDate(overview.period.comparisonFrom, tz)} – ${shortDate(lastDayOf(overview.period.comparisonTo), tz)}), en points de pourcentage.`
      : overview.comparison.reason ? `Pas de comparaison avec la période précédente : ${COMPARISON_REASON_LABELS[overview.comparison.reason]}.` : null;

  const findings: Statement[] = [];
  if (state === 'ok') {
    for (const insight of overview.insights) findings.push({ nature: 'observed', tone: toneOfInsight(insight), text: typeset(insight) });
    if (findings.length === 0) findings.push({ nature: 'observed', tone: 'positive', text: 'Aucun indicateur ne franchit un seuil de vigilance de Humely sur ce périmètre.' });
  }
  const priorities: Statement[] = state === 'ok' ? overview.recommendations.map((r) => ({ nature: 'proposed' as const, tone: 'neutral' as const, text: typeset(r), basis: basisOf(r, overview), routine: r.includes('Suivre l’évolution') })) : [];
  const followUp: Statement[] = (overview.followUp ?? []).map((f) => ({ nature: 'recorded' as const, tone: 'neutral' as const, text: typeset(`Formation « ${f.title} » : ${plural(f.assigned, 'affectation', 'affectations')} après un clic, ${int(f.completed)} ${f.completed > 1 ? 'terminées' : 'terminée'}.`) }));

  const scope: Fact[] = isCampaign
    ? [
        ['Campagne', overview.campaignName ?? '—'],
        ...(campaign?.objective ? [['Objectif', OBJECTIVE_LABELS[campaign.objective] ?? campaign.objective] as Fact] : []),
        ...(campaign?.scenario ? [['Scénario', campaign.scenario.name] as Fact] : []),
        ...(campaign?.startedAt ? [['Lancement', dateTime(campaign.startedAt, tz)] as Fact] : []),
        ...(campaign?.completedAt ? [['Fin des envois', dateTime(campaign.completedAt, tz)] as Fact] : []),
        ...(campaign?.measuredAt ? [['Fin de l’observation', `${dateTime(campaign.measuredAt, tz)} (${plural(campaign.observationDays ?? observationDays, 'jour', 'jours')} après le dernier envoi)`] as Fact] : []),
        ...(c.targeted !== undefined ? [['Population', `${plural(c.targeted, 'destinataire prévu', 'destinataires prévus')}, ${plural(c.sent, 'e-mail envoyé', 'e-mails envoyés')}${c.failed ? `, ${plural(c.failed, 'échec', 'échecs')} d’envoi` : ''}`] as Fact] : []),
        ...(campaign ? [['Page de simulation', campaign.hasLandingPage ? 'Oui : page factice avec formulaire, puis page pédagogique' : 'Non : le lien mène directement à la page pédagogique'] as Fact] : []),
        ['Périmètre des chiffres', scopeLabel],
      ]
    : [
        ['Période', periodText],
        // Blanked figures (group under the confidentiality threshold) are zeros in the overview: never printed as counts.
        ['Campagnes retenues', `${overview.measurement?.mode === 'final'
          ? `Envoyées pendant la période, dont les résultats sont définitifs (fenêtre d’observation de ${observationDays} jours terminée)`
          : 'Envoyées pendant la période et retenues par les filtres'}${suppressed ? '' : ` : ${int(k.campaignCount.value)}`}`],
        ['Population', suppressed ? 'Masquée : sous le seuil de confidentialité' : `${plural(k.participantCount.value, 'personne distincte', 'personnes distinctes')}, ${plural(c.sent, 'envoi', 'envois')}`],
        ['Périmètre des chiffres', scopeLabel],
        ...(overview.filters.status ? [['Filtre de statut', STATUS_LABELS[overview.filters.status] ?? overview.filters.status] as Fact] : []),
        ...(overview.comparison?.available ? [['Période de comparaison', `${longDate(overview.period.comparisonFrom, tz)} – ${longDate(lastDayOf(overview.period.comparisonTo), tz)} (même durée, juste avant)`] as Fact] : []),
      ];

  const comparison: ComparisonRow[] | null = !isCampaign && state === 'ok' && overview.comparison?.available ? [
    { label: 'Campagnes', previous: int(k.campaignCount.previous ?? 0), current: int(k.campaignCount.value), delta: signedInt((k.campaignCount.value) - (k.campaignCount.previous ?? 0)), tone: 'neutral' },
    { label: 'Personnes ciblées', previous: int(k.participantCount.previous ?? 0), current: int(k.participantCount.value), delta: signedInt(k.participantCount.value - (k.participantCount.previous ?? 0)), tone: 'neutral' },
    { label: 'Envois', previous: int(k.sent.previous ?? 0), current: int(k.sent.value), delta: signedInt(k.sent.value - (k.sent.previous ?? 0)), tone: 'neutral' },
    rateRow('Taux de clic', k.clickRate, false),
    rateRow('Identifiants saisis', k.submissionRate, false),
    rateRow('Signalement', k.reportRate, true),
    { label: 'Score de sensibilisation', previous: `${k.awarenessScore.previous}/100`, current: `${k.awarenessScore.value}/100`, delta: signedInt(k.awarenessScore.delta ?? 0), tone: (k.awarenessScore.delta ?? 0) === 0 ? 'neutral' : (k.awarenessScore.delta ?? 0) > 0 ? 'positive' : 'attention' },
  ] : null;

  const campaigns: CampaignRow[] = overview.campaigns.map((row) => ({
    id: row.campaignId, name: row.name, launched: row.startedAt ? shortDate(row.startedAt, tz) : '—', status: STATUS_LABELS[row.status] ?? row.status,
    sent: row.kpis.sent, click: pct(row.kpis.clickRate), submission: pct(row.kpis.submissionRate), report: pct(row.kpis.reportRate),
  }));

  const evidence: Fact[] = [
    ['Document', isCampaign ? 'Rapport de campagne de simulation de phishing' : 'Rapport d’organisation : simulations de phishing'],
    ['Organisation', overview.organization.name],
    ...(isCampaign ? [['Campagne', overview.campaignName ?? '—'] as Fact, ...(campaign ? [['Identifiant de la campagne', campaign.id] as Fact, ['Statut', STATUS_LABELS[campaign.status] ?? campaign.status] as Fact] : [])] : [['Période', periodText] as Fact, ['Campagnes incluses', suppressed ? 'Masqué : sous le seuil de confidentialité' : `${int(k.campaignCount.value)}${overview.campaigns.length > 0 ? ' (inventaire ci-dessous)' : ''}`] as Fact]),
    ['Périmètre des chiffres', scopeLabel],
    ['Origine des chiffres', ctx.snapshot
      ? `Rapport archivé « ${ctx.snapshot.name} », figé le ${dateTime(ctx.snapshot.createdAt, tz)} : chiffres de l’archive, non recalculés`
      : 'Calculés au moment de la génération à partir des événements enregistrés par Humely'],
    ...(ctx.snapshot ? [['Identifiant de l’archive', ctx.snapshot.id] as Fact] : []),
    ['Généré le', dateTime(ctx.generatedAt, tz)],
    ['Données personnelles', `Résultats agrégés uniquement, aucun nom. Groupes de moins de ${overview.privacy?.minGroupSize ?? 5} personnes non détaillés.`],
  ];

  return {
    family: isCampaign ? 'campaign' : 'organization',
    eyebrow: isCampaign ? 'Rapport de campagne · Simulation de phishing' : 'Rapport d’organisation · Simulations de phishing',
    title: isCampaign ? overview.campaignName ?? 'Campagne' : overview.groupName ? `Résultats des simulations · ${overview.groupName}` : 'Résultats des simulations de phishing',
    meta: meta.map(([a, b]) => [a, typeset(b)] as Fact),
    state,
    stateMessage,
    caveats: caveats.map(typeset),
    headline: state === 'ok' ? headlineOf(overview) : null,
    outcomes,
    outcomeTotal,
    outcomeNote: state === 'ok' && c.visited !== undefined && c.visited > c.clicked
      ? typeset(`Dont ${plural(c.visited - c.clicked, 'visite', 'visites')} de la page de simulation sans clic enregistré sur le lien : comptées dans « Clic ou visite », pas dans le taux de clic.`) : null,
    keyFigures,
    comparisonNote,
    findings,
    analysis: state === 'ok' ? analysisOf(overview) : [],
    priorities,
    followUp: state === 'ok' ? followUp : [],
    scope: scope.map(([a, b]) => [a, typeset(b)] as Fact),
    definitions: definitionsOf(overview),
    limits: limitsOf(overview),
    metrics: metricsOf(overview),
    // Highest click rate first: the question this block answers is "which groups click the most".
    groups: state === 'ok' ? overview.population.map((g) => ({ name: g.name, people: g.people, sent: g.sent, clickRate: g.clickRate, submissionRate: g.submissionRate, reportRate: g.reportRate })).sort((a, b) => b.clickRate - a.clickRate || b.sent - a.sent) : [],
    groupNote: `Groupes d’au moins ${overview.privacy?.minGroupSize ?? 5} personnes, du taux de clic le plus élevé au plus faible. Une personne membre de plusieurs groupes compte dans chacun.`,
    averageClickRate: state === 'ok' ? k.clickRate.value : null,
    comparison,
    comparisonPeriod: overview.comparison?.available ? `${shortDate(overview.period.comparisonFrom, tz)} – ${shortDate(lastDayOf(overview.period.comparisonTo), tz)}` : null,
    scoreSeries: state === 'ok' ? overview.scoreTrend.map((s) => ({ name: s.name, score: s.score })) : [],
    // `date` is a calendar day already cut in the organisation's time zone (dashboard/trend.ts): only reformatted.
    trend: state === 'ok' ? overview.trend.map((t) => ({ date: t.date.split('-').reverse().join('/'), clickRate: t.clickRate, submissionRate: t.submissionRate, reportRate: t.reportRate })) : [],
    campaigns: state === 'ok' ? campaigns : [],
    pending: pendingAll.map((p) => typeset(`${p.name} : ${p.measuredAt ? `résultats définitifs le ${longDate(p.measuredAt, tz)}` : 'envoi en cours'}`)),
    evidence: evidence.map(([a, b]) => [a, typeset(b)] as Fact),
    integrityNote: INTEGRITY_NOTE,
    runningTitle: isCampaign ? `Rapport de campagne · ${overview.campaignName ?? ''}` : `Rapport d’organisation · ${periodText}`,
  };

  function rateRow(label: string, kpiValue: ReportOverview['kpis']['clickRate'], higherIsBetter: boolean): ComparisonRow {
    const delta = kpiValue.delta ?? 0;
    const n = Math.round(delta * 100);
    return { label, previous: pct(kpiValue.previous ?? 0), current: pct(kpiValue.value), delta: ptsDelta(delta), tone: n === 0 ? 'neutral' : (n > 0) === higherIsBetter ? 'positive' : 'attention' };
  }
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
