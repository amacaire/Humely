// Generates the data of the guided tour of /produits/simulation (« Visite guidée »), shown in /demo/simulation.
//
// A visitor of the public site has no account: the tour never asks the API for anything. Instead, everything it shows is produced HERE,
// once, by the product's own pure engines, from REAL library scenarios and a FICTIONAL organisation:
//   - the scenarios: the platform library's definitions (api/src/library/templates), materialised as the seed does (library-content.ts),
//     their e-mail previewed as POST /templates/preview renders it and their page as GET /page-templates/:id/preview does;
//   - what the person who clicks sees: buildTeachableMoment (learning/engine) + buildReplayHtml, as GET /scenarios/:id/learning-preview;
//   - the campaign report: synthetic recipients aggregated by campaigns/campaign-funnel.ts, analysed by reports/report-analysis.ts, as
//     GET /campaigns/:id/report and /report/analysis assemble them; and the PDF by the real report renderer.
// Nothing the product would compute is typed in by hand: only who did what (the spread of a fictional campaign) is chosen.
//
// Run after changing a library scenario, the learning engine, the report rules or the renderers (from the repository root):
//   npx tsx web/scripts/simulation-tour-data.ts

process.env.API_URL = 'https://app.humely.fr';

import { mkdirSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { buildLibrary } from '../../api/src/library/registry';
import { materialize } from '../../api/src/library/library-content';
import { DEFAULT_SIMULATION_DOMAIN } from '../../api/src/library/simulation-domain';
import { wrapLandingDocument } from '../../api/src/library/landing-css';
import type { LibraryTemplateDefinition } from '../../api/src/library/types';
import { ensureSubmittable, neuterFormActions, sanitizeTemplateHtml, sanitizeTemplateHtmlAllowingStyle } from '../../api/src/common/html-sanitizer';
import { compileEmailHtml } from '../../api/src/common/template-compiler/email-compiler';
import { formatCampaignDate, renderTemplate, SAMPLE_TEMPLATE_VARIABLES } from '../../api/src/common/template-renderer';
import { escapeHtml } from '../../api/src/common/text-escape';
import { buildTeachableMoment } from '../../api/src/learning/engine/builder';
import { sanitizeLearningSettings } from '../../api/src/learning/engine/settings';
import { buildReplayHtml } from '../../api/src/learning/replay-html';
import { buildFunnel, buildKpis, computeBehaviorBreakdown, computeTimingStats, submissionMeasurableSends } from '../../api/src/campaigns/campaign-funnel';
import { scenarioFactsOf } from '../../api/src/campaigns/campaign-analytics.service';
import { buildOverviewFixture, recipientsOf, type FixtureCampaign, type Spread } from '../../api/src/reports/pdf/fixtures';
import { analyseOverview, REPORT_METHOD_VERSION } from '../../api/src/reports/report-analysis';
import { THRESHOLDS } from '../../api/src/reports/thresholds';
import { SAMPLE_POLICY } from '../../api/src/reports/reliability';
import { buildReportModel } from '../../api/src/reports/pdf/report-content';
import { renderReport } from '../../api/src/reports/pdf/render';

/** The fictional organisation of the tour: an obviously sample name, like the product's own previews (« Exemple SAS »). */
const ORGANIZATION = 'Exemple SAS';
const RECIPIENT = { firstName: 'Camille', lastName: 'Laurent' };

/** The fictional campaign: who did what. Six real scenarios of the library, each with its own plausible spread (easier = fewer clicks). */
type Pick = { slug: string; spread: Spread; previousSpread: Spread };
const PICKS: Pick[] = [
  { slug: 'document-partage-collaboratif', spread: { reportedFirst: 12, clickedThenReported: 2, clicked: 6, submitted: 2, openedOnly: 15 }, previousSpread: { reportedFirst: 7, clicked: 11, submitted: 4, openedOnly: 14 } },
  { slug: 'cloud-session-a-valider', spread: { reportedFirst: 9, clickedThenReported: 1, clicked: 9, submitted: 4, openedOnly: 14 }, previousSpread: { reportedFirst: 6, clicked: 12, submitted: 5, openedOnly: 13 } },
  { slug: 'signature-electronique-avenant', spread: { reportedFirst: 10, clickedThenReported: 2, clicked: 8, submitted: 3, openedOnly: 13 }, previousSpread: { reportedFirst: 6, clicked: 11, submitted: 4, openedOnly: 14 } },
  { slug: 'rh-document-disponible', spread: { reportedFirst: 6, clickedThenReported: 1, clicked: 11, submitted: 5, openedOnly: 13 }, previousSpread: { reportedFirst: 7, clicked: 9, submitted: 3, openedOnly: 15 } },
  { slug: 'facture-fournisseur-portail', spread: { reportedFirst: 7, clickedThenReported: 2, clicked: 10, submitted: 4, openedOnly: 14 }, previousSpread: { reportedFirst: 5, clicked: 12, submitted: 6, openedOnly: 12 } },
  { slug: 'reunion-visio-invitation', spread: { reportedFirst: 8, clickedThenReported: 1, clicked: 10, submitted: 3, openedOnly: 15 }, previousSpread: { reportedFirst: 6, clicked: 10, submitted: 4, openedOnly: 14 } },
];

/** Groups of the fictional organisation (48 people). The order of the people follows the spread (reporters first, then clickers…):
 * groups are interleaved so that each holds a mix, with the sales team a little more exposed — a realistic, readable gap. */
const GROUP_PATTERN = ['Commercial', 'Comptabilité', 'Support client', 'Commercial', 'Bureau d’études', 'Direction', 'Support client', 'Bureau d’études'];
const groupsFor = (n: number, shift: number) => Array.from({ length: n }, (_, i) => [GROUP_PATTERN[(i + shift) % GROUP_PATTERN.length]]);
const RECIPIENTS = 48;

const ctx = { domain: DEFAULT_SIMULATION_DOMAIN };
const library = buildLibrary(ctx);
const bySlug = new Map(library.map((d) => [d.slug, d]));

const DAY = 86_400_000;
// Dates are stored relative to a fixed reference; the tour moves them so that the campaign always ended a few days before the visit.
const REFERENCE = Date.UTC(2026, 10, 16, 8, 30);
const iso = (ms: number) => new Date(ms).toISOString();

/** The e-mail as « Aperçu » shows it in the product: POST /templates/preview with the sample variables. */
function emailPreview(bodyHtml: string): string {
  return renderTemplate(compileEmailHtml(sanitizeTemplateHtmlAllowingStyle(bodyHtml)), SAMPLE_TEMPLATE_VARIABLES);
}

/** The page shown after the click, as GET /page-templates/:id/preview renders it: forms inert. */
function landingPreview(def: LibraryTemplateDefinition, vars: typeof SAMPLE_TEMPLATE_VARIABLES): string {
  const rendered = renderTemplate(sanitizeTemplateHtml(def.landing.body), vars);
  return wrapLandingDocument({ title: def.landing.name, body: neuterFormActions(ensureSubmittable(rendered, '#'), '#') });
}

const outDir = join(__dirname, '../src/components/marketing/tour/data');
const pdfDir = join(__dirname, '../public/marketing');
mkdirSync(outDir, { recursive: true });

const catalog: Record<string, unknown>[] = [];
const modules: string[] = [];

async function main() {
for (const [index, pick] of PICKS.entries()) {
  const def = bySlug.get(pick.slug);
  if (!def) throw new Error(`Unknown library scenario: ${pick.slug}`);
  const m = materialize(def, ctx);
  const bodyHtml = sanitizeTemplateHtml(m.emailHtml);
  const id = pick.slug;
  const campaignName = `${def.name} — novembre 2026`;
  const campaignDate = formatCampaignDate(new Date(REFERENCE));

  // ---- what the recipient receives, and what they see after the click --------------------------------------------------------------
  const replayVars = { firstName: RECIPIENT.firstName, lastName: RECIPIENT.lastName, companyName: ORGANIZATION, campaignName, campaignDate: new Date(REFERENCE) };
  const inbox = buildReplayHtml({ subject: def.email.subject, senderName: def.sender.name, bodyHtml, contentType: 'HTML' } as never, replayVars);
  if (!inbox) throw new Error(`${id}: the replay of the e-mail is empty`);
  const recipientVars = { ...SAMPLE_TEMPLATE_VARIABLES, first_name: RECIPIENT.firstName, last_name: RECIPIENT.lastName, email: '', company_name: ORGANIZATION, campaign_name: campaignName, campaign_date: campaignDate, link: '#' };
  const moments: Record<string, unknown> = {};
  for (const path of ['CLICKED', 'CREDENTIAL'] as const) {
    const { moment, keys } = buildTeachableMoment({
      scenario: { hasScenario: true, name: def.name, category: def.category, difficulty: def.difficulty, senderName: def.sender.name, senderEmail: m.senderEmail, subject: def.email.subject, bodyHtml, authorRedFlags: def.curated.redFlags.map((f) => f.label), hasLandingPage: true },
      path,
      locale: 'fr',
      organizationName: ORGANIZATION,
      firstName: RECIPIENT.firstName,
      lastName: RECIPIENT.lastName,
      campaignName,
      campaignDate,
      curated: (m.library as { teachable?: never }).teachable ?? null,
      settings: sanitizeLearningSettings({}).settings,
      securityContact: null,
    });
    moments[path] = { moment: { ...moment, scenario: { ...moment.scenario, html: inbox } }, keys };
  }

  // ---- the campaign report -------------------------------------------------------------------------------------------------------------------
  const scenarioFacts = scenarioFactsOf({ name: def.name, category: def.category, difficulty: def.difficulty, subject: def.email.subject, senderName: def.sender.name, redFlags: def.curated.redFlags.map((f) => f.label) });
  const startedAt = REFERENCE;
  const completedAt = REFERENCE + 7 * DAY;
  const campaign: FixtureCampaign = {
    id: `demo-${index + 1}`, name: campaignName, startedAt: iso(startedAt), completedAt: iso(completedAt), status: 'COMPLETED', scenario: scenarioFacts, landing: true,
    recipients: RECIPIENTS, spread: pick.spread, groups: groupsFor(RECIPIENTS, index),
    clickDelays: [3, 7, 12, 18, 26, 41, 55, 75, 120, 190, 260, 400], reportDelays: [4, 9, 15, 22, 35, 60, 90, 140],
  };
  const previous: FixtureCampaign = { id: `demo-${index + 1}-previous`, name: 'Colis en attente de livraison — septembre 2026', startedAt: iso(REFERENCE - 56 * DAY), completedAt: iso(REFERENCE - 49 * DAY), status: 'COMPLETED', landing: true, recipients: 46, spread: pick.previousSpread };

  // GET /campaigns/:id/report, from the same recipients (campaign-analytics.service.ts getReport).
  const rows = recipientsOf(campaign);
  const kpis = buildKpis(rows);
  const previousRows = recipientsOf(previous);
  const previousSent = previousRows.filter((r) => r.sent).length;
  const previousKpis = buildKpis(previousRows);
  const previousCampaign = { name: previous.name, sent: previousSent, score: previousKpis.awarenessScore };
  // Its line in the campaign list (Campaign.metrics): the same unique counts the list's API returns.
  const previousRow = { recipientCount: previous.recipients, sent: previousSent, delivered: previousSent, opened: previousKpis.openDetectedUnique + previousKpis.openInferredUnique, clicked: previousKpis.clickedUnique, submitted: previousKpis.submittedUnique, reported: previousKpis.reportedUnique };
  const report = {
    campaign: { id: campaign.id, name: campaignName, status: 'COMPLETED', objective: 'REDUCE_CLICKS', startedAt: iso(startedAt), completedAt: iso(completedAt), observationDays: 7, scenario: scenarioFacts },
    funnel: buildFunnel(rows).steps,
    kpis,
    behaviorBreakdown: computeBehaviorBreakdown(rows),
    timing: computeTimingStats(rows),
    submissionMeasurable: submissionMeasurableSends(rows),
    previousCampaign,
    previousRow,
    privacy: { suppressed: false, minGroupSize: null },
    excludedInteractions: { automated: 0, late: 0, afterReveal: 0 },
    restrictedToGroups: null,
  };

  // GET /campaigns/:id/report/analysis (reports.service.ts getCampaignAnalysis): the overview of the campaign, analysed by the rules engine.
  const fixture = buildOverviewFixture({ scope: 'campaign', organization: ORGANIZATION, campaigns: [campaign], minGroupSize: 5 });
  const overview = { ...fixture, campaign: fixture.campaign ? { ...fixture.campaign, previous: previousCampaign } : fixture.campaign, analysis: null };
  const analysis = analyseOverview(overview);
  if (!analysis) throw new Error(`${id}: no analysis`);
  const analysisPayload = { analysis, groups: overview.population, hasLandingPage: true, thresholds: THRESHOLDS, samplePolicy: SAMPLE_POLICY, methodVersion: REPORT_METHOD_VERSION };
  if (overview.population.length < 2) throw new Error(`${id}: fewer than two groups above the confidentiality threshold`);

  // The PDF the « Télécharger le rapport PDF » button gives: the real renderer, the same overview.
  const generatedAt = new Date(completedAt + 2 * 3_600_000);
  const pdf = await renderReport(buildReportModel({ ...overview, analysis }, { generatedAt }), { logo: null, generatedAt, timeZone: 'Europe/Paris', organizationName: ORGANIZATION });
  const pdfName = `exemple-rapport-${id}.pdf`;
  writeFileSync(join(pdfDir, pdfName), pdf);

  catalog.push({
    id,
    name: def.name,
    category: def.category,
    difficulty: def.difficulty,
    description: def.description,
    subject: def.email.subject,
    senderName: def.sender.name,
    senderEmail: m.senderEmail,
    isRecommended: Boolean(def.recommended),
    landingName: def.landing.name,
    emailPreview: emailPreview(bodyHtml),
    subjectPreview: renderTemplate(escapeHtml(def.email.subject), SAMPLE_TEMPLATE_VARIABLES),
  });

  const data = {
    id,
    campaignName,
    landingPreview: landingPreview(def, SAMPLE_TEMPLATE_VARIABLES),
    landingForRecipient: landingPreview(def, recipientVars),
    inbox: { html: inbox, subject: renderTemplate(def.email.subject, { first_name: RECIPIENT.firstName, company_name: ORGANIZATION }), preheader: def.email.preheader },
    moments,
    report,
    analysis: analysisPayload,
    pdf: `/marketing/${pdfName}`,
  };
  const file = `${id}.ts`;
  writeFileSync(join(outDir, file), `// GENERATED by web/scripts/simulation-tour-data.ts — do not edit by hand (run the script again).\n// Typed by TourApp.tsx (Detail): a plain value here keeps the type checker fast on this large literal.\nconst data: unknown = ${JSON.stringify(data)};\nexport default data;\n`);
  modules.push(id);
}

writeFileSync(join(outDir, 'catalog.ts'), `// GENERATED by web/scripts/simulation-tour-data.ts — do not edit by hand (run the script again).
// Real library scenarios (api/src/library), rendered by the product's own pipeline; a fictional organisation (${ORGANIZATION}).

export const TOUR_ORGANIZATION = ${JSON.stringify(ORGANIZATION)};
export const TOUR_RECIPIENT = ${JSON.stringify(RECIPIENT)};
/** The day the generated campaign ended: the tour moves every date so that it ended a few days before the visit. */
export const TOUR_REFERENCE_END = ${JSON.stringify(iso(REFERENCE + 7 * DAY))};

export type TourScenario = { id: string; name: string; category: string; difficulty: string; description: string; subject: string; senderName: string; senderEmail: string; isRecommended: boolean; landingName: string; emailPreview: string; subjectPreview: string };

export const TOUR_SCENARIOS: TourScenario[] = ${JSON.stringify(catalog)};

/** Each scenario's heavy part (page, inbox, lesson, report), loaded only once it is chosen. */
export const TOUR_LOADERS: Record<string, () => Promise<{ default: unknown }>> = {
${modules.map((id) => `  ${JSON.stringify(id)}: () => import('./${id}'),`).join('\n')}
};
`);

}

main().then(() => console.log(`wrote ${PICKS.length} scenarios to ${outDir} and their PDF reports to ${pdfDir}`));
