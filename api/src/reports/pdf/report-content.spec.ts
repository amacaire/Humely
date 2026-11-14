import { buildReportModel, reportFileName, slug, type Block, type ReportModel } from './report-content';
import { buildOverviewFixture, LURES, referenceOrganisation, type FixtureCampaign, type FixtureInput } from './fixtures';
import { NBSP, typeset } from './format';
import { REACTION_COLOR } from './theme';
import type { ReportOverview } from '../reports.service';

const at = new Date('2026-11-14T15:21:00Z');
const flat = (s: string) => s.replace(/ /g, ' ');
const model = (input: FixtureInput, ctx: Parameters<typeof buildReportModel>[1] = { generatedAt: at }) => buildReportModel(buildOverviewFixture(input), ctx);
const ref = referenceOrganisation();
const camp = (over: Partial<FixtureCampaign> = {}): FixtureCampaign => ({ id: 'k', name: 'Campagne test', startedAt: '2026-10-01T10:00:00Z', landing: true, scenario: LURES.facture, recipients: 40, spread: { reportedFirst: 4, clicked: 8, openedOnly: 10 }, ...over });
const ids = (m: ReportModel) => m.sections.map((s) => s.id);
const blocks = (m: ReportModel, kind: Block['kind']) => m.sections.flatMap((s) => s.blocks).filter((b) => b.kind === kind);
const textOf = (m: ReportModel): string => flat(JSON.stringify([m.cover, m.sections]));

describe('typesetting', () => {
  it('is idempotent: typesetting twice never doubles a space (the guillemet bug)', () => {
    for (const s of ['« Commercial »', 'taux de 12 %', 'l\'outil', `«${NBSP}Finance${NBSP}»`, '12%', (1234).toLocaleString('fr-FR')]) expect(typeset(typeset(s))).toBe(typeset(s));
    expect(typeset('« Finance »')).toBe(`«${NBSP}Finance${NBSP}»`);
  });
});

describe('report model — which sections exist (a section without data does not exist)', () => {
  it('an organisation with no campaign: the synthesis says so, then the annex — no method to define, nothing else', () => {
    const m = model({ campaigns: [] });
    expect(m.state).toBe('no-data');
    expect(ids(m)).toEqual(['synthese', 'annexe']);
    expect(blocks(m, 'keyFigures')).toHaveLength(0);
    expect(textOf(m)).toContain('Aucun résultat');
  });

  it('a campaign in draft (nobody sent): same compact document, no results, no contradiction ("partiels" with "aucun")', () => {
    const m = model({ scope: 'campaign', campaigns: [camp({ status: 'DRAFT', recipients: 0, spread: {} })] });
    expect(m.state).toBe('no-data');
    expect(ids(m)).toEqual(['synthese', 'annexe']);
    expect(textOf(m)).toContain('Aucun résultat');
    expect(textOf(m)).not.toContain('partiels');
  });

  it('a campaign of 3 people: figures shown as indicative, no finding, no action, no group, no plan, no TOC-worthy bulk', () => {
    const m = model({ scope: 'campaign', campaigns: [camp({ recipients: 3, spread: { clicked: 1 } })] });
    expect(m.reliability).toBe('insufficient');
    expect(ids(m)).not.toContain('plan');
    expect(ids(m)).not.toContain('groupes');
    // No headline sentence for a sample too small to conclude: the figures carry their own « insuffisant » mark instead.
    expect(blocks(m, 'verdict')).toHaveLength(0);
    expect(textOf(m)).not.toContain('Échantillon trop réduit pour conclure');
    expect(blocks(m, 'statements')).toHaveLength(0);
    const figs = (blocks(m, 'keyFigures')[0] as Extract<Block, { kind: 'keyFigures' }>).figures;
    expect(figs.every((f) => f.note === undefined || f.note.text.includes('insuffisant') || f.label === 'Identifiants saisis')).toBe(true);
    expect(textOf(m)).not.toMatch(/particulièrement|élevé|Baisse|Amélioration/);
  });

  it('fewer than 5 people per group: groups are not detailed (confidentiality), and the report says so', () => {
    const m = model({ campaigns: [camp({ recipients: 40, groups: [['A'], ['B'], ['C'], ['D']].map((g) => g), spread: { clicked: 8 } })], minGroupSize: 11 });
    expect(ids(m)).not.toContain('groupes');
    expect(textOf(m)).toContain('au moins 11 personnes');
  });

  it('the reference organisation holds every section the data supports, in the documented order', () => {
    const m = model({ ...ref, previous: { sent: 60, participants: 30, campaigns: 2, clickRate: 0.3, submissionRate: 0.05, reportRate: 0.1, awarenessScore: 70 }, followUp: [{ title: 'Repérer un hameçonnage', assigned: 12, completed: 5 }] });
    expect(ids(m)).toEqual(['synthese', 'campagnes', 'evolution', 'groupes', 'comportements', 'formation', 'plan', 'methode', 'annexe']);
  });

  it('a campaign report has the lure analysis and no per-campaign or evolution section', () => {
    const m = model({ ...ref, scope: 'campaign', campaigns: [ref.campaigns[0]] });
    expect(ids(m)).toEqual(['synthese', 'groupes', 'comportements', 'scenario', 'plan', 'methode', 'annexe']);
    expect(m.sections.find((s) => s.id === 'comportements')!.title).toBe('Résultats détaillés');
  });

  it('no section is empty and no heading is left without the block it introduces', () => {
    for (const input of [ref, { campaigns: [] as FixtureCampaign[] }, { ...ref, scope: 'campaign' as const, campaigns: [ref.campaigns[3]] }]) {
      const m = model(input);
      for (const s of m.sections) {
        expect(s.blocks.length).toBeGreaterThan(0);
        s.blocks.forEach((b, i) => { if (b.kind === 'heading') expect(s.blocks[i + 1]).toBeDefined(); });
      }
    }
  });

  it('a campaign still in observation, and campaigns left out of the period, are said up front and listed in the annex', () => {
    const m = model({ ...ref, pending: [{ campaignId: 'p1', name: 'Campagne récente', status: 'COMPLETED', measuredAt: '2026-11-18T10:00:00Z' }] });
    expect(textOf(m)).toContain('encore en cours de mesure');
    expect(textOf(m)).toContain('Campagne récente');
  });
});

describe('report model — no contradiction between the numbers', () => {
  const o = buildOverviewFixture(ref);
  const m = buildReportModel(o, { generatedAt: at });
  const bar = blocks(m, 'reactionBar')[0] as Extract<Block, { kind: 'reactionBar' }>;
  const sentTotal = o.counts!.sent;

  it('the bar partitions exactly the sends of the scope', () => {
    expect(bar.total).toBe(sentTotal);
    expect(bar.segments.reduce((s, x) => s + x.count, 0)).toBe(sentTotal);
  });

  it('the reports of the bar (before + after a click or a submission) are the reports of the headline indicator', () => {
    const reported = bar.segments.filter((s) => ['REPORTED_FIRST', 'CLICKED_THEN_REPORTED', 'SUBMITTED_THEN_REPORTED'].includes(s.key)).reduce((s, x) => s + x.count, 0);
    expect(reported).toBe(o.counts!.reported);
    expect(textOf(m)).toContain(`Signalements : ${o.counts!.reported} = `);
  });

  it('the key figures and the indicator table state the same counts and rates', () => {
    const figs = (blocks(m, 'keyFigures')[0] as Extract<Block, { kind: 'keyFigures' }>).figures;
    const table = blocks(m, 'table').find((b) => (b as Extract<Block, { kind: 'table' }>).columns[0].label === 'Indicateur' && (b as Extract<Block, { kind: 'table' }>).columns[1].label === 'Nombre') as Extract<Block, { kind: 'table' }>;
    const row = (label: string) => table.rows.find((r) => (typeof r[0] === 'string' ? r[0] : r[0].text) === label)!;
    const cell = (c: unknown) => flat(typeof c === 'string' ? c : (c as { text: string }).text);
    expect(flat(figs.find((f) => f.label === 'Taux de clic')!.value)).toBe(cell(row('Clic sur le lien')[3]));
    expect(flat(figs.find((f) => f.label === 'Signalement')!.value)).toBe(cell(row('Signalements')[3]));
    expect(flat(figs.find((f) => f.label === 'Identifiants saisis')!.value)).toBe(cell(row('Identifiants saisis')[3]));
  });

  it('the score is one number everywhere: the key figure and the campaign table agree with the weighted mean, with its pondération written out', () => {
    const figs = (blocks(m, 'keyFigures')[0] as Extract<Block, { kind: 'keyFigures' }>).figures;
    const score = figs.find((f) => f.label === 'Score')!;
    expect(score.value).toBe(`${o.kpis.awarenessScore.value}/100`);
    expect(flat(score.detail)).toBe(`moyenne de ${sentTotal} envois`);
    expect(textOf(m)).toContain('pondérés par leur nombre d’envois, jamais leur moyenne simple');
    expect(textOf(m)).not.toMatch(/moy\. \d/);
  });

  it('the submission rate is stated on the sends that could produce a submission, and says so', () => {
    const figs = (blocks(m, 'keyFigures')[0] as Extract<Block, { kind: 'keyFigures' }>).figures;
    const submission = figs.find((f) => f.label === 'Identifiants saisis')!;
    expect(flat(submission.detail)).toBe(`2 sur ${o.submissionMeasurable} envois avec page`);
    expect(o.submissionMeasurable).toBeLessThan(sentTotal);
  });

  it('a campaign without a page to type on shows "non mesuré", never a reassuring 0 %', () => {
    const noPage = model({ scope: 'campaign', campaigns: [camp({ landing: false, spread: { clicked: 6, reportedFirst: 3 } })] });
    const fig = (blocks(noPage, 'keyFigures')[0] as Extract<Block, { kind: 'keyFigures' }>).figures.find((f) => f.label === 'Identifiants saisis')!;
    expect(fig.value).toBe('—');
    expect(flat(fig.detail)).toContain('non mesuré');
    expect(textOf(noPage)).toContain('Aucune page de simulation : non mesurable');
    expect(textOf(noPage)).not.toMatch(/reconnue ou abandonnée/);
  });

  it('inconsistent data (a breakdown that does not match the counts) does not crash and still draws a bar that adds up', () => {
    const broken: ReportOverview = { ...o, behaviorBreakdown: { REPORTED: 5, IGNORED: 5 }, counts: { ...o.counts!, sent: 999 }, analysis: null };
    const mm = buildReportModel(broken, { generatedAt: at });
    const b = blocks(mm, 'reactionBar')[0] as Extract<Block, { kind: 'reactionBar' }>;
    expect(b.segments.reduce((s, x) => s + x.count, 0)).toBe(b.total);
  });

  it('missing optional data (an old overview without counts, people, timing, follow-up) renders without those blocks', () => {
    const bare: ReportOverview = { ...o, counts: null, people: undefined, timing: undefined, followUp: undefined, excluded: undefined, analysis: null, methodVersion: undefined };
    expect(() => buildReportModel(bare, { generatedAt: at })).not.toThrow();
  });
});

describe('report model — wording', () => {
  const texts = [model(ref), model({ ...ref, scope: 'campaign', campaigns: [ref.campaigns[0]] }), model({ ...ref, scope: 'campaign', campaigns: [ref.campaigns[3]] })].map(textOf).join(' ');
  it('contains none of the formulas the audit condemned', () => {
    expect(texts).not.toMatch(/reconnue ou abandonnée|particulièrement élevé|Il est important de noter|ont conduit à|réflexe de signalement est présent|équipe sécurité|Suivre l’évolution du taux/);
  });
  it('separates what was observed, calculated and interpreted with the nature of each statement', () => {
    expect(texts).toMatch(/Observé/);
    expect(texts).toMatch(/Calculé/);
    expect(texts).toMatch(/Interprétation/);
    expect(texts).toMatch(/Action proposée/);
  });
  it('writes every recommendation as expected and not guaranteed, and every timing as a suggestion', () => {
    expect(texts).toContain('Effet attendu, non garanti');
    expect(texts).toContain('Échéance suggérée');
  });
});

describe('report model — the lure (campaign report)', () => {
  const m = model({ ...ref, scope: 'campaign', campaigns: [ref.campaigns[0]] });
  const scenario = m.sections.find((s) => s.id === 'scenario')!;
  it('gives the subject, the displayed sender, the category and the difficulty, and states what the events cannot prove', () => {
    const t = flat(JSON.stringify(scenario));
    expect(t).toContain('Facture n° 2026-0412 en attente de validation');
    expect(t).toContain('Comptabilité fournisseurs');
    expect(t).toContain('Facturation');
    expect(t).toContain('moyenne (attribuée par le concepteur du scénario ; non mesurée sur vos destinataires)');
    expect(t).toContain('ne permettent pas de savoir lesquels ont été remarqués');
  });
  it('lists the red flags of the scenario, and says so when there are none', () => {
    expect(flat(JSON.stringify(scenario))).toContain('Urgence de paiement');
    const none = model({ ...ref, scope: 'campaign', campaigns: [{ ...ref.campaigns[2], scenario: LURES.m365 }] });
    expect(flat(JSON.stringify(none.sections.find((s) => s.id === 'scenario')))).toContain('Aucun signe d’alerte n’est renseigné');
  });
  it('a campaign with no recorded scenario has no lure section rather than an empty one', () => {
    expect(ids(model({ ...ref, scope: 'campaign', campaigns: [{ ...ref.campaigns[0], scenario: null }] }))).not.toContain('scenario');
  });
});

describe('report model — organisation: campaigns, groups, evolution', () => {
  const m = model({ ...ref, previous: { sent: 60, participants: 30, campaigns: 2, clickRate: 0.3, submissionRate: 0.05, reportRate: 0.1, awarenessScore: 70 } });
  const cards = () => (blocks(m, 'campaignCards')[0] as Extract<Block, { kind: 'campaignCards' }>).cards;
  it('names every campaign, with its scenario and difficulty, on its card and in the table', () => {
    const table = blocks(m, 'table')[0] as Extract<Block, { kind: 'table' }>;
    expect(table.rows).toHaveLength(4);
    expect(cards().map((c) => c.name)).toEqual(['Facture fournisseur à régler', 'Colis en attente de livraison', 'Mise à jour de votre messagerie', 'Test pilote : équipe projet']);
    expect(flat(JSON.stringify(cards()))).toContain('difficulté moyenne');
    expect(flat(JSON.stringify(table.rows))).toContain('difficulté moyenne');
  });
  it('each card has the three indicators with their count, and a status that follows the vigilance thresholds', () => {
    for (const card of cards()) expect(card.bars.map((b) => b.key)).toEqual(['click', 'submission', 'report']);
    const first = cards()[0]; // 33 % of clicks: above the 25 % mark
    expect(first.status.tone).toBe('alert');
    expect(first.status.label).toContain('Clic élevé');
    expect(first.bars[0].marker).toBe(0.25);
    expect(first.bars[0].caption).toMatch(/12.sur.36/);
    const second = cards()[1]; // 6 % clicks, 22 % reports, no submission: inside every mark
    expect(second.status).toEqual({ label: 'Dans les repères de vigilance', tone: 'ok' });
  });
  it('flags a small campaign as insufficient on its card, in the table and nowhere else: no score, no status colour, no heat tint', () => {
    const small = cards().find((c) => c.name.startsWith('Test pilote'))!;
    expect(small.reliability).toBe('insufficient');
    expect(small.score).toBeNull();
    expect(small.status.tone).toBe('muted');
    expect(small.status.label).toContain('insuffisant');
    const table = blocks(m, 'table')[0] as Extract<Block, { kind: 'table' }>;
    const smallRow = table.rows.find((r) => typeof r[0] !== 'string' && r[0].text.startsWith('Test pilote'))!;
    expect(smallRow.slice(3).every((cell) => typeof cell === 'string' || !cell.fill)).toBe(true);
    const bigRow = table.rows[0];
    expect(bigRow.slice(3).every((cell) => typeof cell !== 'string' && cell.fill !== undefined)).toBe(true);
    expect(flat(JSON.stringify(m.sections.find((s) => s.id === 'campagnes')))).toContain('moins de 10 envois');
  });
  it('shows a campaign without a landing page as « non mesuré » (no bar), never as a 0 % submission, and never flags its submissions', () => {
    const noPage = cards().find((c) => c.name.startsWith('Mise à jour'))!;
    expect(noPage.bars[1].value).toBeNull();
    expect(noPage.status.label).not.toContain('Saisies');
  });
  it('highlights who stands out (best score, highest click rate, best reporting) among campaigns with enough sends only', () => {
    const tiles = (blocks(m, 'highlights')[0] as Extract<Block, { kind: 'highlights' }>).items;
    expect(tiles.map((t) => t.key)).toEqual(['score', 'click', 'report']);
    expect(tiles.some((t) => t.name.startsWith('Test pilote'))).toBe(false);
  });
  it('presents cards, not a progression: nothing links the campaigns, and the text says so', () => {
    expect(flat(JSON.stringify(m.sections.find((s) => s.id === 'campagnes')))).toContain('pas une progression');
    expect(blocks(m, 'dotPlot' as never)).toHaveLength(0);
  });
  it('compares the groups on one chart against the whole population’s click rate', () => {
    const chart = blocks(m, 'groupedColumns').find((b) => (b as Extract<Block, { kind: 'groupedColumns' }>).reference) as Extract<Block, { kind: 'groupedColumns' }>;
    expect(chart.reference!.value).toBeCloseTo(0.2, 1);
    expect(chart.groups.map((g) => g.label)).toEqual(expect.arrayContaining(['Commercial', 'Comptabilité']));
  });
  it('compares with the previous period only when both samples hold, and says the figures are not calculated otherwise', () => {
    const evolution = (mm: ReportModel) => flat(JSON.stringify(mm.sections.find((s) => s.id === 'evolution')));
    expect(evolution(m)).not.toContain('ne sont pas calculés');
    const thin = model({ ...ref, previous: { sent: 4, participants: 4, campaigns: 1, clickRate: 0.5, submissionRate: 0, reportRate: 0, awarenessScore: 50 } });
    expect(evolution(thin)).toContain('ne sont pas calculés');
    const keyNotes = (blocks(thin, 'keyFigures')[0] as Extract<Block, { kind: 'keyFigures' }>).figures.map((f) => f.note?.text ?? '').join(' ');
    expect(keyNotes).not.toContain('vs période préc.');
  });
  it('without any previous period, says why there is no comparison instead of showing a zero', () => {
    const none = model(ref);
    expect(ids(none)).not.toContain('evolution');
    expect(textOf(none)).toContain('Pas de comparaison avec la période précédente');
  });
  it('analyses groups without ranking people, flags the gap only on groups with enough sends', () => {
    const groupes = m.sections.find((s) => s.id === 'groupes')!;
    const t = flat(JSON.stringify(groupes));
    expect(t).toContain('pas un classement des personnes');
    expect(t).toContain('seuil de confidentialité');
  });
  it('a group-filtered report says whose results they are, in its title and file name', () => {
    const g = model({ ...ref, groupFilter: 'Commercial' });
    expect(g.title).toContain('Commercial');
  });
});

describe('report model — privacy and archives', () => {
  it('a scope under the confidentiality threshold shown to a reader with the individual right carries a notice on the cover', () => {
    const m = model({ ...ref, groupFilter: 'Direction', belowThreshold: true });
    const notice = m.cover.notices.find((n) => n.tone === 'attention')!;
    expect(flat(notice.text)).toContain('Périmètre inférieur au seuil de confidentialité');
    expect(flat(notice.text)).toContain('ne pas diffuser');
  });
  it('a blanked scope (under the threshold, no right) shows no figure at all', () => {
    const o = buildOverviewFixture({ ...ref, groupFilter: 'Direction' });
    const blank: ReportOverview = { ...o, privacy: { minGroupSize: 5, suppressedGroup: true }, hasData: false, counts: null, analysis: null };
    const m = buildReportModel(blank, { generatedAt: at });
    expect(m.state).toBe('suppressed');
    expect(blocks(m, 'keyFigures')).toHaveLength(0);
    expect(blocks(m, 'reactionBar')).toHaveLength(0);
    expect(flat(JSON.stringify(m.sections))).toContain('Résultats masqués');
  });
  it('the document carries no personal name', () => {
    expect(textOf(model(ref))).not.toMatch(/Nom\d+|@example\.com|Prénom/);
  });
  it('an archived report made before method 2 is rendered from ITS OWN sentences, labelled as such — never re-concluded', () => {
    const legacy = buildOverviewFixture({ ...ref, legacy: true });
    const m = buildReportModel(legacy, { generatedAt: at, snapshot: { id: 'snap-1', name: 'Rapport trimestriel T3 2026', createdAt: '2026-10-02T08:00:00Z' } });
    expect(m.legacy).toBe(true);
    const t = textOf(m);
    expect(t).toContain('méthode d’origine (version 1)');
    expect(t).toContain('ne sont pas recalculés');
    expect(t).toContain('Taux de clic particulièrement élevé'); // the archive's own frozen sentence, untouched
    expect(t).toContain('Méthode d’origine (version 1)');
    expect(ids(m)).not.toContain('plan');
    const bar = blocks(m, 'reactionBar')[0] as Extract<Block, { kind: 'reactionBar' }>;
    expect(bar.segments.reduce((s, x) => s + x.count, 0)).toBe(bar.total);
    expect(bar.segments.every((s) => !s.hatched)).toBe(true); // it cannot distinguish the later reports, and does not pretend to
  });
  it('a current archive is rendered from its frozen conclusions, with the id of the archive for traceability', () => {
    const m = model(ref, { generatedAt: at, snapshot: { id: 'snap-9', name: 'Mensuel', createdAt: '2026-10-02T08:00:00Z' } });
    expect(m.cover.notices[0].text).toContain('ne sont pas recalculés');
    expect(flat(JSON.stringify(m.sections.find((s) => s.id === 'annexe')))).toContain('snap-9');
  });
});

describe('report model — scenery of unusual data', () => {
  it('very long names and special characters are carried whole (the renderer wraps them), typeset, never cut in the model', () => {
    const long = `Campagne trimestrielle très longue « Mise à jour obligatoire de la politique de mots de passe — filiale Île-de-France » n°1 — Œuvres & Associés (R&D) ${'x'.repeat(60)}`;
    const m = model({ ...ref, organization: 'Société d’Exploitation des Établissements Lefèvre-Duchêne & Associés (SEELD)', campaigns: ref.campaigns.map((c, i) => (i === 0 ? { ...c, name: long } : c)) });
    const t = textOf(m);
    expect(t).toContain('Île-de-France');
    expect(t).toContain('Œuvres & Associés');
    expect(t).toContain(long.slice(-30));
  });
  it('a group name with quotation marks and accents is stated whole in a finding', () => {
    const groups = [...Array(8).fill(['Bureau d’études « R&D »']), ...Array(20).fill(['Autres'])] as string[][];
    const m = model({ campaigns: [camp({ recipients: 28, groups, spread: { clicked: 8 } })] });
    expect(flat(JSON.stringify(m.sections))).toContain('Bureau d’études « R&D »');
  });
});

describe('colours of the reaction bar read in greyscale', () => {
  const lum = (hex: string) => { const [r, g, b] = [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16) / 255).map((c) => (c <= 0.03928 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4)); return 0.2126 * r + 0.7152 * g + 0.0722 * b; };
  it('neighbouring segments of a different colour are separated by at least 0.12 of relative luminance; same colour neighbours are told apart by hatching', () => {
    const order = ['REPORTED_FIRST', 'NO_ACTION', 'CLICKED_THEN_REPORTED', 'CLICKED', 'SUBMITTED_THEN_REPORTED', 'SUBMITTED'] as const;
    for (let i = 1; i < order.length; i += 1) {
      const a = REACTION_COLOR[order[i - 1]];
      const b = REACTION_COLOR[order[i]];
      if (a === b) expect(order[i - 1].includes('THEN_REPORTED') || order[i].includes('THEN_REPORTED')).toBe(true);
      else expect(Math.abs(lum(a) - lum(b))).toBeGreaterThan(0.12);
    }
  });
});

describe('file names', () => {
  const o = buildOverviewFixture(ref);
  it('keeps the accents as letters instead of dropping them, and is plain ASCII', () => {
    expect(slug('Rapport mensuel – août 2026')).toBe('rapport-mensuel-aout-2026');
    expect(slug('Bureau d’études « R&D »')).toBe('bureau-detudes-r-d');
    expect(reportFileName(o, { generatedAt: at, snapshot: { name: 'Rapport mensuel – août 2026' } })).toBe('rapport-archive-rapport-mensuel-aout-2026.pdf');
  });
  it('is recognisable and unique per scope: organisation and period, group, or campaign and day', () => {
    expect(reportFileName(o, { generatedAt: at })).toBe('rapport-simulations-delmas-ingenierie-2026-08-17_2026-11-14.pdf');
    expect(reportFileName(buildOverviewFixture({ ...ref, groupFilter: 'Commercial' }), { generatedAt: at })).toContain('-groupe-commercial.pdf');
    const c = buildOverviewFixture({ ...ref, scope: 'campaign', campaigns: [ref.campaigns[0]] });
    expect(reportFileName(c, { generatedAt: at })).toBe('rapport-campagne-facture-fournisseur-a-regler-2026-11-14.pdf');
  });
  it('is never an identifier and never longer than a sane download name', () => {
    const name = reportFileName(buildOverviewFixture({ ...ref, organization: 'x'.repeat(200), groupFilter: 'y'.repeat(200) }), { generatedAt: at });
    expect(name.length).toBeLessThan(140);
    expect(name).toMatch(/^[a-z0-9_.-]+$/);
    expect(slug('')).toBe('rapport');
  });
});

describe('report model — what the graphics are fed with', () => {
  const m = model(ref);
  const figures = () => (blocks(m, 'keyFigures')[0] as Extract<Block, { kind: 'keyFigures' }>).figures;

  it('the key figures carry their indicator and their share of the natural scale, so each gauge is drawn on an honest 0–100 axis', () => {
    expect(figures().map((f) => f.accent)).toEqual(['click', 'submission', 'report', 'score']);
    const [click, , report, score] = figures();
    expect(click.ratio).toBeGreaterThan(0);
    expect(click.ratio).toBeLessThanOrEqual(1);
    expect(report.ratio).toBeGreaterThan(0);
    expect(score.ratio).toBeCloseTo(Number(score.value.split('/')[0]) / 100, 5);
  });

  it('an unmeasurable indicator has no gauge fill (ratio null), not an empty-looking 0 %', () => {
    const noPage = model({ scope: 'campaign', campaigns: [camp({ landing: false, spread: { clicked: 6, reportedFirst: 3 } })] });
    const fig = (blocks(noPage, 'keyFigures')[0] as Extract<Block, { kind: 'keyFigures' }>).figures.find((f) => f.accent === 'submission')!;
    expect(fig.ratio).toBeNull();
  });

  it('the ring is fed by the exclusive partition: its segments add up to the total, each with its own chart colour', () => {
    const ring = blocks(m, 'reactionBar')[0] as Extract<Block, { kind: 'reactionBar' }>;
    expect(ring.segments.reduce((sum, s) => sum + s.count, 0)).toBe(ring.total);
    for (const s of ring.segments) expect(REACTION_COLOR[s.key]).toMatch(/^#[0-9a-f]{6}$/);
  });

  it('the partition table carries the same colour key and a share bar proportional to each category', () => {
    const table = blocks(m, 'table').find((b) => (b as Extract<Block, { kind: 'table' }>).columns[0]?.label === 'Catégorie') as Extract<Block, { kind: 'table' }>;
    const total = (blocks(m, 'reactionBar')[0] as Extract<Block, { kind: 'reactionBar' }>).total;
    const shares = table.rows.map((r) => (typeof r[3] !== 'string' ? r[3].fill?.share ?? 0 : 0));
    expect(shares.reduce((a, b) => a + b, 0)).toBeCloseTo(1, 5);
    expect(table.rows.every((r) => typeof r[0] !== 'string' && r[0].swatch !== undefined)).toBe(true);
    expect(total).toBeGreaterThan(0);
  });

  it('people are shown as shares of the people concerned (no name), one bar per behaviour', () => {
    const bars = blocks(m, 'shareBars')[0] as Extract<Block, { kind: 'shareBars' }>;
    expect(bars.rows.map((r) => r.key)).toEqual(['click', 'submission', 'report']);
    for (const r of bars.rows) { expect(r.value).toBeGreaterThanOrEqual(0); expect(r.value).toBeLessThanOrEqual(1); }
  });

  it('a campaign too small to conclude is drawn dashed and carries no score or tint', () => {
    const tiny = model({ scope: 'campaign', campaigns: [camp({ recipients: 3, spread: { clicked: 1 } })] });
    expect(blocks(tiny, 'reactionBar')).toHaveLength(1);
    expect(textOf(tiny)).toContain('insuffisant');
  });
});

describe('report model — no finding is silently dropped', () => {
  it('every finding of the analysis appears in the document: the first ones in the synthesis, the others in the detailed results', () => {
    const overview = buildOverviewFixture(ref);
    const m = buildReportModel(overview, { generatedAt: at });
    const all = (overview.analysis?.findings ?? []).filter((f) => f.key);
    expect(all.length).toBeGreaterThan(3);
    const body = textOf(m);
    for (const f of all) expect(body.includes(flat(typeset(f.short ?? f.text))) || body.includes(flat(typeset(f.text)))).toBe(true);
    const detailed = m.sections.find((s) => s.id === 'comportements')!;
    expect(detailed.blocks.some((b) => b.kind === 'heading' && b.text === 'Autres enseignements')).toBe(true);
  });
});
