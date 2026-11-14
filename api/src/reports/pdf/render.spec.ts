import { buildReportModel } from './report-content';
import { buildOverviewFixture, LURES, referenceOrganisation, type FixtureCampaign, type FixtureInput } from './fixtures';
import { renderReport, TOC_FROM_PAGES } from './render';

// Real PDFs, rendered by the real engine (pdfkit, embedded fonts) — text extraction, page images and per-page checks live in
// api/test/report-pdf-check.ts (they need poppler). Here: it renders, how long it is, that it stays fast under load.
const generatedAt = new Date('2026-11-14T15:21:00Z');
const ref = referenceOrganisation();
const render = async (input: FixtureInput, snapshot: { id: string; name: string; createdAt: string } | null = null) => {
  const overview = buildOverviewFixture(input);
  return renderReport(buildReportModel(overview, { generatedAt, snapshot }), { logo: null, generatedAt, timeZone: overview.timeZone, organizationName: overview.organization.name });
};
const pagesOf = (pdf: Buffer) => (pdf.toString('latin1').match(/\/Type \/Page\b(?!s)/g) ?? []).length;

// Each test renders several complete PDFs (6 in the matrix one): the 5 s default is the machine's mood, not a requirement. The speed requirement is asserted explicitly below.
jest.setTimeout(30000);

describe('report PDFs render', () => {
  it('produces a genuine PDF for the reference organisation and campaign, of a length the content justifies', async () => {
    const org = await render(ref);
    expect(org.subarray(0, 5).toString()).toBe('%PDF-');
    expect(pagesOf(org)).toBeGreaterThanOrEqual(6);
    expect(pagesOf(org)).toBeLessThanOrEqual(14);
    const campaign = await render({ ...ref, scope: 'campaign', campaigns: [ref.campaigns[0]] });
    expect(pagesOf(campaign)).toBeLessThanOrEqual(12);
  });

  it('the length follows the data: an empty organisation and a 3-person pilot are far shorter than the reference', async () => {
    const empty = pagesOf(await render({ campaigns: [] }));
    const pilot = pagesOf(await render({ ...ref, scope: 'campaign', campaigns: [ref.campaigns[3]] }));
    const full = pagesOf(await render(ref));
    expect(empty).toBeLessThanOrEqual(4);
    expect(pilot).toBeLessThanOrEqual(8);
    expect(empty).toBeLessThan(full);
    expect(pilot).toBeLessThan(full);
  });

  it('draws the table of contents only when the document is long enough to need one', async () => {
    const short = await render({ ...ref, scope: 'campaign', campaigns: [ref.campaigns[3]] });
    expect(pagesOf(short)).toBeLessThan(TOC_FROM_PAGES);
    const campaigns: FixtureCampaign[] = Array.from({ length: 14 }, (_, i) => ({
      id: `t${i}`, name: `Campagne ${i + 1}`, startedAt: new Date(Date.UTC(2026, 8, 1 + i, 9)).toISOString(), landing: true, recipients: 40, scenario: LURES.facture,
      groups: [['Groupe A'], ['Groupe B']], spread: { reportedFirst: 4, clicked: 8, openedOnly: 10 },
    }));
    const long = await render({ campaigns });
    expect(pagesOf(long)).toBeGreaterThanOrEqual(TOC_FROM_PAGES);
    // The table of contents carries working links to the sections.
    expect((long.toString('latin1').match(/\/Subtype \/Link/g) ?? []).length).toBeGreaterThanOrEqual(5);
    expect((short.toString('latin1').match(/\/Subtype \/Link/g) ?? []).length).toBe(0);
  });

  it('every major title opens a page of its own: at least one page per section, after the cover', async () => {
    const overview = buildOverviewFixture(ref);
    const model = buildReportModel(overview, { generatedAt });
    const pdf = await render(ref);
    expect(pagesOf(pdf)).toBeGreaterThanOrEqual(model.sections.length + 1);
  });

  it('renders every unusual case without throwing: draft, no data, archive, legacy archive, below-threshold, no landing page, accents and long names', async () => {
    const cases: Array<[string, FixtureInput, { id: string; name: string; createdAt: string } | null?]> = [
      ['draft', { scope: 'campaign', campaigns: [{ ...ref.campaigns[0], status: 'DRAFT', recipients: 0, spread: {} }] }],
      ['no landing', { scope: 'campaign', campaigns: [{ ...ref.campaigns[2] }] }],
      ['archive', ref, { id: 'snap', name: 'Rapport mensuel – août 2026', createdAt: '2026-10-02T08:00:00Z' }],
      ['legacy archive', { ...ref, legacy: true }, { id: 'snap', name: 'Ancien', createdAt: '2026-01-02T08:00:00Z' }],
      ['below threshold', { ...ref, groupFilter: 'Direction', belowThreshold: true }],
      ['long names', { ...ref, organization: 'Société d’Exploitation des Établissements Lefèvre-Duchêne & Associés (SEELD)', campaigns: ref.campaigns.map((c, i) => (i === 0 ? { ...c, name: `Campagne « très longue » — Île-de-France ${'mot '.repeat(30)}` } : c)) }],
    ];
    for (const [, input, snapshot] of cases) {
      const pdf = await render(input, snapshot ?? null);
      expect(pdf.subarray(0, 5).toString()).toBe('%PDF-');
      expect(pdf.length).toBeGreaterThan(5000);
    }
  });

  it('stays fast and stable under load: 30 campaigns, 8 groups large enough to be published, long scenario texts', async () => {
    const campaigns: FixtureCampaign[] = Array.from({ length: 30 }, (_, i) => ({
      id: `c${i}`, name: i % 5 === 0 ? `Campagne trimestrielle très longue « Mise à jour obligatoire de la politique de mots de passe — filiale Île-de-France » n°${i + 1}` : `Campagne ${i + 1}`,
      startedAt: new Date(Date.UTC(2026, 8, 1 + i, 9)).toISOString(), landing: i % 3 !== 0, recipients: 30 + (i % 7) * 5,
      scenario: { ...LURES.facture, name: `Scénario ${i % 4}`, subject: 'Objet très long '.repeat(8), redFlags: Array.from({ length: 6 }, (_, k) => `Signe d’alerte numéro ${k + 1} assez détaillé pour occuper la ligne`) },
      groups: Array.from({ length: 8 }, (_, g) => [`Groupe ${g}`]), spread: { reportedFirst: 3 + (i % 4), clicked: 4 + (i % 9), clickedThenReported: i % 3, submitted: i % 2, openedOnly: 8 },
    }));
    const started = Date.now();
    const pdf = await render({ campaigns });
    expect(Date.now() - started).toBeLessThan(8000);
    expect(pagesOf(pdf)).toBeGreaterThan(8);
    expect(pagesOf(pdf)).toBeLessThan(40);
  });
});
