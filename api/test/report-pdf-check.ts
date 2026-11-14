// Real-PDF verification of the report documents: renders the whole case matrix with the real engine, then inspects each file the way a
// reader's tool would — page count, embedded fonts, metadata, bookmarks and links, extracted text (expected and forbidden phrases, French
// characters), words outside the margins, nearly empty pages, headings left alone at the bottom of a page. Optionally writes PNG renders
// of every page for a visual review. Needs poppler (pdftotext, pdfinfo, pdffonts, pdftoppm); without it only the rendering is checked,
// and it SAYS so — a skipped check is never reported as a passed one.
//
//   cd api && TS_NODE_COMPILER_OPTIONS='{"module":"commonjs","moduleResolution":"node10","ignoreDeprecations":"6.0"}' \
//     npx ts-node --transpile-only test/report-pdf-check.ts [outDir] [--images]
//   POPPLER_BIN=/path/to/bin POPPLER_LIB=/path/to/lib  to use a poppler that is not on the PATH.
import { execFileSync } from 'node:child_process';
import { mkdirSync, writeFileSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { buildReportModel, type Block } from '../src/reports/pdf/report-content';
import { buildOverviewFixture, LURES, referenceOrganisation, type FixtureCampaign, type FixtureInput } from '../src/reports/pdf/fixtures';
import { renderReport } from '../src/reports/pdf/render';
import { renderRiskReport } from '../src/risk/risk-export-render';
import { buildBehaviorCards, buildCoverageBlock, buildEffectsBlock, buildMaturityBlock } from '../src/risk/risk-presentation';

const out = resolve(process.argv[2] && !process.argv[2].startsWith('--') ? process.argv[2] : join(process.cwd(), 'tmp-report-pdfs'));
const wantImages = process.argv.includes('--images');
mkdirSync(out, { recursive: true });

const bin = process.env.POPPLER_BIN ?? '';
const env = { ...process.env, ...(process.env.POPPLER_LIB ? { LD_LIBRARY_PATH: process.env.POPPLER_LIB } : {}) };
const tool = (name: string) => (bin ? join(bin, name) : name);
let poppler = true;
try { execFileSync(tool('pdfinfo'), ['-v'], { env, stdio: 'ignore' }); } catch { poppler = false; }
const run = (name: string, args: string[]) => execFileSync(tool(name), args, { env, encoding: 'utf8', maxBuffer: 64 * 1024 * 1024 });

const generatedAt = new Date('2026-11-14T15:21:00Z');
const ref = referenceOrganisation();
type Case = { name: string; input: FixtureInput; snapshot?: { id: string; name: string; createdAt: string }; pages: [number, number]; must: RegExp[]; mustNot?: RegExp[]; /** An archive of the original method keeps its own frozen sentences. */ legacy?: boolean };

const bigCampaigns: FixtureCampaign[] = Array.from({ length: 30 }, (_, i) => ({
  id: `c${i}`, name: i % 5 === 0 ? `Campagne trimestrielle très longue « Mise à jour obligatoire de la politique de mots de passe — filiale Île-de-France » n°${i + 1}` : `Campagne ${i + 1}`,
  startedAt: new Date(Date.UTC(2026, 8, 1 + i, 9)).toISOString(), landing: i % 3 !== 0, recipients: 30 + (i % 7) * 5, scenario: { ...LURES.facture, name: `Scénario ${i % 4}` },
  groups: Array.from({ length: 8 }, (_, g) => [g === 1 ? 'Ressources humaines et relations sociales — site de Villeneuve-d’Ascq' : `Groupe ${g}`]),
  spread: { reportedFirst: 3 + (i % 4), clicked: 4 + (i % 9), clickedThenReported: i % 3, submitted: i % 2, openedOnly: 8 },
}));

const FORBIDDEN = [/reconnue ou abandonnée/, /particulièrement élevé/, /Il est important de noter/, /ont conduit à/, /Suivre l’évolution du taux/, /undefined/, /NaN/, /\[object/];

const cases: Case[] = [
  { name: 'org-reference', input: ref, pages: [8, 14], must: [/Synthèse/, /Résultats par campagne/, /Analyse par groupe/, /Plan d’action/, /Signalé avant tout clic/, /Facture fournisseur à régler/, /Méthodologie et limites/, /barème AWS_V1/, /Marge à 95/, /Effet attendu/, /Comparer les campagnes/, /taux de clic de l’ensemble/, /Au moins un signalement/, /Meilleur score/i, /œ|é|è|ç|à/] },
  { name: 'org-with-comparison', input: { ...ref, previous: { sent: 60, participants: 30, campaigns: 2, clickRate: 0.3, submissionRate: 0.05, reportRate: 0.1, awarenessScore: 70 }, followUp: [{ title: 'Repérer un hameçonnage', assigned: 12, completed: 5 }] }, pages: [8, 15], must: [/Évolution et comparaison/, /Formation et accompagnement/, /Repérer un hameçonnage/, /Relancer les|Affecter une formation/] },
  { name: 'org-empty', input: { campaigns: [] }, pages: [2, 3], must: [/Aucun résultat/], mustNot: [/Plan d’action/, /Taux de clic/, /Définitions/] },
  { name: 'org-group-below-threshold', input: { ...ref, groupFilter: 'Direction', belowThreshold: true }, pages: [5, 14], must: [/Périmètre inférieur au seuil de confidentialité/, /ne pas diffuser/] },
  { name: 'org-archive', input: ref, snapshot: { id: 'snap-1', name: 'Rapport mensuel – août 2026', createdAt: '2026-10-02T08:00:00Z' }, pages: [8, 14], must: [/Rapport archivé/, /ne sont pas recalculés/, /snap-1/] },
  { name: 'org-legacy-archive', input: { ...ref, legacy: true }, snapshot: { id: 'snap-0', name: 'Ancien rapport', createdAt: '2026-01-02T08:00:00Z' }, pages: [4, 10], legacy: true, must: [/méthode\s+d’origine/, /Méthode\s+d’origine/], mustNot: [/Plan d’action/] },
  { name: 'org-no-landing-only', input: { campaigns: [ref.campaigns[2]] }, pages: [4, 10], must: [/non mesuré|Non mesuré/] },
  { name: 'campaign-reference', input: { ...ref, scope: 'campaign', campaigns: [ref.campaigns[0]] }, pages: [6, 12], must: [/Analyse pédagogique du scénario/, /Facture n° 2026-0412/, /Comptabilité fournisseurs/, /Urgence de paiement/, /Résultats détaillés/, /Plan d’action/] },
  { name: 'campaign-pilot-3-people', input: { ...ref, scope: 'campaign', campaigns: [ref.campaigns[3]] }, pages: [3, 7], must: [/n = 3 · insuffisant/, /insuffisant/], mustNot: [/Échantillon trop réduit pour conclure/, /Plan d’action/, /Actions proposées/, /Taux de clic au-dessus/] },
  { name: 'campaign-draft', input: { scope: 'campaign', campaigns: [{ ...ref.campaigns[0], status: 'DRAFT', recipients: 0, spread: {} }] }, pages: [2, 3], must: [/Aucun résultat : cette campagne n’a encore envoyé aucun e-mail/], mustNot: [/partiels/] },
  { name: 'campaign-no-landing', input: { ...ref, scope: 'campaign', campaigns: [ref.campaigns[2]] }, pages: [4, 11], must: [/Aucune page de simulation : non mesurable|n’a pas de page de simulation/] },
  { name: 'org-long-names', input: { ...ref, organization: 'Société d’Exploitation des Établissements Lefèvre-Duchêne & Associés (SEELD)', campaigns: ref.campaigns.map((c, i) => (i === 0 ? { ...c, name: `Campagne « très longue » — Île-de-France ${'mot '.repeat(25)}` } : c)) }, pages: [8, 15], must: [/Île-de-France/, /Lefèvre-Duchêne/] },
  { name: 'org-load-30-campaigns', input: { campaigns: bigCampaigns }, pages: [10, 30], must: [/Sommaire/, /Résultats par campagne/, /Villeneuve/] },
];

const checks: Array<{ name: string; ok: boolean; detail?: string }> = [];
const check = (name: string, ok: boolean, detail?: string) => { checks.push({ name, ok, detail }); if (!ok) console.error(`  ✗ ${name}${detail ? ` — ${detail}` : ''}`); };

const headingsOf = (blocks: Block[][]): Set<string> => new Set(blocks.flat().filter((b): b is Extract<Block, { kind: 'heading' }> => b.kind === 'heading').map((b) => b.text.replace(/ /g, ' ')));

function inspect(name: string, pdf: Buffer, c: { pages: [number, number]; must: RegExp[]; mustNot?: RegExp[]; legacy?: boolean }, headings: Set<string>, isReport = true) {
  const raw = pdf.toString('latin1');
  check(`${name}: PDF header`, raw.startsWith('%PDF-'));
  check(`${name}: bookmarks (outline) present`, /\/Outlines \d+ 0 R/.test(raw) || !isReport);
  if (!poppler) return;
  const info = run('pdfinfo', [join(out, `${name}.pdf`)]);
  const pages = Number(/Pages:\s+(\d+)/.exec(info)?.[1] ?? 0);
  check(`${name}: ${pages} pages within ${c.pages[0]}–${c.pages[1]}`, pages >= c.pages[0] && pages <= c.pages[1], `${pages} pages`);
  check(`${name}: metadata (title, author Humely, keywords)`, /Title:\s+\S/.test(info) && /Author:\s+Humely/.test(info) && /Keywords:\s+\S/.test(info), info.split('\n').filter((l) => /Title|Author|Keywords/.test(l)).join(' | '));
  check(`${name}: page size A4`, /595\.\d+ x 841\.\d+/.test(info));
  const fonts = run('pdffonts', [join(out, `${name}.pdf`)]).split('\n').slice(2).filter(Boolean);
  check(`${name}: every font is embedded`, fonts.length > 0 && fonts.every((l) => /\byes\s+yes\s+yes\b|\byes\s+yes\b/.test(l)), fonts.filter((l) => !/\byes\s+yes\b/.test(l)).join(' | '));
  const text = run('pdftotext', ['-layout', join(out, `${name}.pdf`), '-']);
  for (const re of c.must) check(`${name}: contains ${re}`, re.test(text));
  for (const re of [...(c.legacy || !isReport ? FORBIDDEN.filter((x) => !/particulièrement|ont conduit/.test(x.source)) : FORBIDDEN), ...(c.mustNot ?? [])]) check(`${name}: does not contain ${re}`, !re.test(text));
  check(`${name}: French characters extracted intact (no replacement character)`, !/�/.test(text) && !/\?{3,}/.test(text));
  // Geometry from the word boxes.
  const bbox = run('pdftotext', ['-bbox', join(out, `${name}.pdf`), '-']);
  const pageChunks = bbox.split('<page ').slice(1);
  pageChunks.forEach((chunk, index) => {
    const words = [...chunk.matchAll(/<word xMin="([\d.]+)" yMin="([\d.]+)" xMax="([\d.]+)" yMax="([\d.]+)">([^<]*)<\/word>/g)].map((m) => ({ x0: +m[1], y0: +m[2], x1: +m[3], y1: +m[4], t: m[5] }));
    const outside = words.filter((w) => w.x1 > 595.28 - 56 || w.x0 < 56 - 2);
    check(`${name} p${index + 1}: no word outside the margins`, outside.length === 0 || index === 0, outside.slice(0, 3).map((w) => w.t).join(' '));
    const body = words.filter((w) => w.y0 > 58 && w.y1 < 790);
    const bottom = Math.max(0, ...body.map((w) => w.y1));
    const isLast = index === pageChunks.length - 1;
    // Every major title opens a page of its own (by design), so a short SECTION may legitimately fill little of its page; a page that only
    // continues something (no section number at its top) must still hold real content.
    const first = [...body].sort((a, b) => a.y0 - b.y0 || a.x0 - b.x0)[0]?.t ?? '';
    // (the synthesis' second page, by design, opens on its findings or its actions)
    const opensSection = /^(0[1-9]|[1-9]\d|A|Enseignements|Actions|Priorités)$/.test(first);
    if (index > 0 && !isLast) check(`${name} p${index + 1}: not nearly empty (fills ${Math.round(((bottom - 60) / 730) * 100)} %${opensSection ? ', opens a section' : ''})`, opensSection ? bottom - 60 >= 730 * 0.12 : bottom - 60 >= 730 * 0.3, `text ends at y=${Math.round(bottom)}`);
    // A heading left alone at the bottom: the last text line of the page is one of the model's headings.
    if (index > 0 && body.length > 0 && !isLast) {
      const lastLine = body.filter((w) => w.y1 >= bottom - 2).sort((a, b) => a.x0 - b.x0).map((w) => w.t).join(' ');
      check(`${name} p${index + 1}: does not end on a lone heading`, ![...headings].some((h) => lastLine.length > 3 && lastLine === h), lastLine);
    }
  });
  if (/Sommaire/.test(text)) check(`${name}: table of contents carries working links`, (raw.match(/\/Subtype \/Link/g) ?? []).length >= 5);
  if (wantImages) run('pdftoppm', ['-r', '75', '-png', join(out, `${name}.pdf`), join(out, name)]);
}

(async () => {
  console.log(`Writing the PDFs to ${out}${poppler ? '' : '  (poppler not found: text, font, geometry and metadata checks are SKIPPED)'}`);
  for (const c of cases) {
    const overview = buildOverviewFixture(c.input);
    const model = buildReportModel(overview, { generatedAt, snapshot: c.snapshot ?? null });
    const started = Date.now();
    const pdf = await renderReport(model, { logo: null, generatedAt, timeZone: overview.timeZone, organizationName: overview.organization.name });
    const ms = Date.now() - started;
    writeFileSync(join(out, `${c.name}.pdf`), pdf);
    console.log(`- ${c.name}: ${pdf.length} bytes, ${ms} ms`);
    check(`${c.name}: rendered in under 8 s`, ms < 8000, `${ms} ms`);
    inspect(c.name, pdf, c, headingsOf(model.sections.map((s) => s.blocks)));
  }

  // The Risk "Rapport direction".
  const dims = { phishing: 23, credential: 16, reporting: 71, trainingEngagement: null, improvement: null };
  const rates = { clickRate90: 0.2, reportRate90: 0.24, credentialRate90: 0.02, trainingCompletionRate: null };
  const measuredBy = { recognize: 36, credentials: 36, report: 36, learn: 0 };
  const risk = await renderRiskReport({
    scope: 'ORGANIZATION', period: '90d', minGroupSize: 5, model: { name: 'Modèle HRM v1' }, calculatedAt: '2026-11-14T00:00:00Z',
    executiveSummary: 'La maturité cyber humaine est « À pratiquer » (69/100).',
    maturity: buildMaturityBlock({ riskIndex: 31, previousRiskIndex: 36, confidence: 60, previousConfidence: 50, dataState: 'MEASURED' }),
    behaviors: buildBehaviorCards({ dimensions: dims, previousDimensions: null, previousReliable: false, currentReliable: true, rates, total: 36, measuredBy, minGroupSize: 5 }),
    coverage: buildCoverageBlock({ total: 36, measured: 36, measuredBy, minGroupSize: 5, confidence: 60, daysSinceLastExposure: 3 }),
    series: [{ date: '2026-09-01T00:00:00Z', maturity: 64, confidence: 50 }, { date: '2026-11-14T00:00:00Z', maturity: 69, confidence: 60 }],
    actions: [{ title: 'Encourager le signalement', reason: '16 personnes signalent rarement.', expectedOutcome: 'Davantage de signalements.', howToKnow: 'Le taux de signalement augmente.', affectedText: '16 personnes' }],
    effects: buildEffectsBlock({ measured: 2, improved: 1, averageReduction: 5, periodDays: 365, minGroupSize: 5 }),
  }, 'Delmas Ingénierie');
  writeFileSync(join(out, 'risk-direction.pdf'), risk);
  console.log(`- risk-direction: ${risk.length} bytes`);
  inspect('risk-direction', risk, { pages: [1, 3], must: [/Rapport direction/, /Les quatre comportements/, /Rapports de simulation/, /Effet attendu/], mustNot: [/dimension « signalement » d’au moins/] }, new Set(), false);

  const failed = checks.filter((x) => !x.ok);
  console.log(`\n${checks.length - failed.length} checks passed, ${failed.length} failed${poppler ? '' : ' (poppler checks skipped)'}`);
  process.exit(failed.length > 0 ? 1 : 0);
})();
