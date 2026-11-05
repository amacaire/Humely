// Composition of the two report families from the editorial model (report-content.ts). Framework-free: the Nest service only
// fetches the logo and calls renderReport, so fixtures can be rendered and inspected without the application.
//
// Page plan: 1 cover · 2 table of contents (filled last, with the real page numbers) · then one major section per page
// opening (Synthèse, Résultats détaillés, Analyse et suivi, Périmètre et méthode, Éléments de preuve). Short sections are
// grouped under one level-1 heading so that "a new page for every major section" never leaves a page almost empty.
import { Canvas, type Column } from './canvas';
import { COLOR, CONTENT_WIDTH, MARGIN, OUTCOME_COLOR, PAGE, SERIES_COLOR, SPACE, TYPE } from './theme';
import { NATURE_LABELS, type ReportModel, type Statement, type Tone } from './report-content';
import { dateTime, pct, shortDate } from './format';

const toneColor = (tone: Tone) => (tone === 'positive' ? COLOR.positive : tone === 'attention' ? COLOR.attention : COLOR.ink2);
const asItems = (list: Statement[]) => list.map((s) => ({ text: s.text, tag: NATURE_LABELS[s.nature], tone: s.tone, basis: s.basis }));

type RenderOptions = { logo: Buffer | null; generatedAt: Date; timeZone?: string; organizationName: string; snapshotName?: string | null };

export async function renderReport(model: ReportModel, o: RenderOptions): Promise<Buffer> {
  const c = new Canvas({ title: `${model.title} · ${o.organizationName}`, subject: model.eyebrow, generatedAt: o.generatedAt });
  cover(c, model, o);
  c.addPage(); // page 2: the table of contents, drawn once every heading has its page
  const tocPage = c.pageNumber();
  c.addPage();

  let n = 0;
  const next = () => String(++n).padStart(2, '0');
  const ok = model.state === 'ok';
  synthesis(c, model, next());
  if (ok) results(c, model, next());
  if (ok) analysis(c, model, next());
  method(c, model, next());
  evidence(c, model, next());

  contents(c, tocPage);
  chrome(c, model, o.generatedAt, o.timeZone, o.organizationName);
  return c.end();
}

// --- cover ------------------------------------------------------------------------------------------------------------

function cover(c: Canvas, model: ReportModel, o: RenderOptions) {
  const doc = c.doc;
  c.addPage();
  const W = PAGE.width;
  const bandH = Math.round(PAGE.height * 0.6);
  const gradient = doc.linearGradient(0, 0, W, bandH);
  gradient.stop(0, '#2e1065').stop(0.55, '#4c1d95').stop(1, '#6d28d9');
  doc.save().rect(0, 0, W, bandH).fill(gradient).restore();
  // A quiet motif: concentric arcs bleeding off the top-right corner, clipped to the band.
  doc.save().rect(0, 0, W, bandH).clip();
  for (const r of [90, 150, 210, 270, 330, 390]) doc.circle(W + 20, 70, r).lineWidth(0.8).strokeOpacity(0.16).strokeColor('#c4b5fd').stroke();
  doc.restore();

  c.font('sansBold', 11);
  c.textAt('HUMELY', MARGIN.left, 64, { characterSpacing: 3.2, lineBreak: false, color: COLOR.white });
  doc.save().rect(MARGIN.left, 84, 30, 2).fill('#c4b5fd').restore();

  // Title block anchored to the bottom of the band.
  const subtitle = model.family === 'campaign' ? `Simulation de phishing · ${o.organizationName}` : o.organizationName;
  c.font('serifBold', TYPE.cover);
  const titleH = c.heightOf(model.title, { width: CONTENT_WIDTH, lineGap: 2 });
  c.font('sans', 12.5);
  const subH = c.heightOf(subtitle, { width: CONTENT_WIDTH, lineGap: 2 });
  const titleTop = bandH - 58 - subH - 16 - titleH;
  c.label(model.eyebrow, MARGIN.left, titleTop - 26, { color: '#c4b5fd', size: 8 });
  c.font('serifBold', TYPE.cover);
  c.textAt(model.title, MARGIN.left, titleTop, { width: CONTENT_WIDTH, lineGap: 2, color: COLOR.white });
  c.font('sans', 12.5);
  c.textAt(subtitle, MARGIN.left, titleTop + titleH + 16, { width: CONTENT_WIDTH, lineGap: 2, color: '#ddd6fe' });

  // Identification: four facts, nothing secondary.
  const right = MARGIN.left + CONTENT_WIDTH;
  let gridTop = bandH + 48;
  if (o.logo) {
    try { doc.image(o.logo, right - 150, bandH + 34, { fit: [150, 40], align: 'right' }); gridTop = bandH + 96; } catch { /* unreadable image: the organisation's name is in the facts */ }
  }
  const facts: Array<[string, string]> = [...model.meta.slice(0, 3), ['Généré le', dateTime(o.generatedAt, o.timeZone)]];
  if (o.snapshotName) facts[3] = ['Rapport archivé', o.snapshotName];
  const colW = CONTENT_WIDTH / 2;
  facts.forEach(([label, value], i) => {
    const x = MARGIN.left + (i % 2) * colW;
    const y = gridTop + Math.floor(i / 2) * 62;
    c.label(label, x, y, { width: colW - 24 });
    c.font('sansMedium', 10.5);
    c.textAt(value, x, y + 13, { width: colW - 24, lineGap: 2.5, color: COLOR.ink });
  });

  c.rule(PAGE.height - 70, COLOR.rule, 0.6);
  c.font('sans', TYPE.caption);
  c.textAt('Confidentiel · usage interne', MARGIN.left, PAGE.height - 58, { lineBreak: false, color: COLOR.muted });
  c.textAt('Document généré automatiquement par Humely', MARGIN.left, PAGE.height - 58, { width: CONTENT_WIDTH, align: 'right', lineBreak: false, color: COLOR.faint });
}

// --- table of contents --------------------------------------------------------------------------------------------------

function contents(c: Canvas, page: number) {
  const doc = c.doc;
  const range = doc.bufferedPageRange();
  doc.switchToPage(range.start + page - 1);
  const right = MARGIN.left + CONTENT_WIDTH;
  c.font('serifBold', TYPE.h1);
  c.textAt('Sommaire', MARGIN.left, MARGIN.top + 18, { lineBreak: false, color: COLOR.ink });
  doc.save().rect(MARGIN.left, MARGIN.top + 60, 28, 2.5).fill(COLOR.brand).restore();

  const leader = (x1: number, x2: number, y: number, color: string) => {
    for (let x = x1; x < x2; x += 4) doc.save().circle(x, y, 0.55).fill(color).restore();
  };
  let y = MARGIN.top + 96;
  c.headings.forEach((h, i) => {
    if (h.level === 1) {
      if (i > 0) y += 16;
      c.font('serif', 12);
      c.textAt(h.number ?? '', MARGIN.left, y + 1, { lineBreak: false, color: COLOR.brandMid });
      c.font('serifBold', 13.5);
      const title = c.fit(h.title, CONTENT_WIDTH - 110);
      c.textAt(title, MARGIN.left + 38, y, { lineBreak: false, color: COLOR.ink });
      const end = MARGIN.left + 38 + c.widthOf(title) + 8;
      c.font('sansSemi', 10.5);
      const pageText = String(h.page);
      const pw = c.widthOf(pageText);
      leader(end, right - pw - 8, y + 11, COLOR.ruleStrong);
      c.textAt(pageText, right - 40, y + 1.5, { width: 40, align: 'right', lineBreak: false, color: COLOR.brand });
      doc.goTo(MARGIN.left, y - 2, CONTENT_WIDTH, 20, h.dest);
      y += 26;
    } else {
      c.font('sans', 9.6);
      const title = c.fit(h.title, CONTENT_WIDTH - 120);
      c.textAt(title, MARGIN.left + 38, y, { lineBreak: false, color: COLOR.ink2 });
      const end = MARGIN.left + 38 + c.widthOf(title) + 8;
      c.font('sans', 9.2);
      const pageText = String(h.page);
      const pw = c.widthOf(pageText);
      leader(end, right - pw - 8, y + 8.5, COLOR.rule);
      c.textAt(pageText, right - 40, y + 0.5, { width: 40, align: 'right', lineBreak: false, color: COLOR.muted });
      doc.goTo(MARGIN.left + 38, y - 2, CONTENT_WIDTH - 38, 16, h.dest);
      y += 19;
    }
  });
}

// --- sections -------------------------------------------------------------------------------------------------------

function synthesis(c: Canvas, model: ReportModel, number: string) {
  const doc = c.doc;
  // No intro under this heading: the headline sentence below is the introduction, and the whole synthesis fits one page.
  c.h1(number, 'Synthèse');
  if (model.state !== 'ok') {
    // No figure to show: the page says why, then what the report covers (instead of in "Périmètre et méthode").
    if (model.stateMessage) c.note(model.stateMessage, 'neutral');
    for (const caveat of model.caveats) c.note(caveat, 'attention');
    c.h2('Ce que couvre ce rapport', Math.min(240, c.factsHeight(model.scope)));
    c.facts(model.scope);
    return;
  }
  if (model.headline) {
    c.font('serif', TYPE.headline - 1);
    const h = c.textAt(model.headline, MARGIN.left, c.y, { width: CONTENT_WIDTH, lineGap: 3.2, color: COLOR.ink });
    c.y += h + 16;
  }
  for (const caveat of model.caveats) c.note(caveat, 'attention', { slim: true });

  if (model.outcomeTotal > 0) {
    c.ensure(110);
    c.label('Réaction la plus avancée, pour chaque e-mail envoyé', MARGIN.left, c.y);
    c.y += 14;
    c.outcomeBar(model.outcomes.map((x) => ({ label: x.label, hint: x.hint, count: x.count, color: OUTCOME_COLOR[x.key] })), model.outcomeTotal);
    if (model.outcomeNote) {
      c.font('sans', TYPE.caption);
      c.y += c.textAt(model.outcomeNote, MARGIN.left, c.y - 2, { width: CONTENT_WIDTH, lineGap: 2, color: COLOR.muted }) + 6;
    }
  }

  // Key figures: four columns between hairlines, no boxes.
  c.ensure(84);
  const top = c.y + 4;
  c.rule(top, COLOR.rule, 0.6);
  const kw = CONTENT_WIDTH / model.keyFigures.length;
  model.keyFigures.forEach((f, i) => {
    const x = MARGIN.left + i * kw + (i === 0 ? 0 : 12);
    const w = kw - (i === 0 ? 12 : 24);
    if (i > 0) doc.save().moveTo(MARGIN.left + i * kw, top + 9).lineTo(MARGIN.left + i * kw, top + 62).lineWidth(0.6).strokeColor(COLOR.rule).stroke().restore();
    c.label(f.label, x, top + 10, { width: w });
    c.font('sansSemi', TYPE.figure);
    c.textAt(f.value, x, top + 21, { width: w, oneLine: true, color: COLOR.ink });
    c.font('sans', 7.6);
    c.textAt(f.detail, x, top + 46, { width: w, oneLine: true, color: COLOR.muted });
    if (f.delta) {
      c.font('sansSemi', 7.6);
      c.textAt(f.delta.text, x, top + 56, { width: w, oneLine: true, color: toneColor(f.delta.tone) });
    }
  });
  c.y = top + (model.keyFigures.some((f) => f.delta) ? 70 : 62);
  c.rule(c.y, COLOR.rule, 0.6);
  c.y += 8;
  if (model.comparisonNote) {
    c.font('sans', TYPE.caption);
    c.y += c.textAt(model.comparisonNote, MARGIN.left, c.y, { width: CONTENT_WIDTH, lineGap: 2, color: COLOR.muted }) + 4;
  }

  c.h2('Constats', 60);
  c.statements(asItems(model.findings), { compact: true });
  const priorities = synthesisPriorities(model);
  if (priorities.length > 0) {
    c.h2('Priorités proposées', 70);
    c.statements(asItems(priorities), { numbered: true, compact: true });
  }
}

function results(c: Canvas, model: ReportModel, number: string) {
  c.h1(number, 'Résultats détaillés', 'Les nombres derrière chaque taux : chaque envoi compte une fois, et chaque taux est rapporté aux e-mails envoyés.');
  const columns: Column[] = [
    { label: 'Indicateur', width: 0.25 },
    { label: 'Ce qui est compté', width: 0.31 },
    { label: 'Nombre', width: 0.11, align: 'right' },
    { label: 'Sur', width: 0.11, align: 'right' },
    { label: 'Taux', width: 0.09, align: 'right' },
    { label: 'Nature', width: 0.13, align: 'right' },
  ];
  const metricRows = model.metrics.map((m) => [
    { text: m.label, bold: true },
    { text: m.definition, color: COLOR.muted },
    m.count === null ? '—' : String(m.count),
    m.base === null ? '—' : String(m.base),
    m.rate ?? '—',
    { text: NATURE_LABELS[m.nature], color: COLOR.muted },
  ]);
  const metricOpts = { caption: 'Observé : événement enregistré. Calculé : valeur déduite d’autres événements.' };
  // Blocks without enough data get no heading of their own: one note says what is not shown, and why.
  const absent: string[] = [];
  if (model.family === 'organization' && model.trend.length < 2) absent.push(model.trend.length === 1 ? 'l’évolution par jour d’envoi (un seul jour d’envoi sur la période)' : 'l’évolution par jour d’envoi (aucun jour d’envoi)');
  if (model.groups.length === 0) absent.push(`les résultats par groupe (aucun groupe n’atteint le seuil de confidentialité : ${model.groupNote.split(',')[0].toLowerCase()})`);
  const absentNote = absent.length > 0 ? `Non affichés faute de données suffisantes : ${absent.join(' ; ')}.` : null;
  c.h2('Indicateurs mesurés', keepFor(c.tableHeight(columns, metricRows, metricOpts) + (absentNote ? 50 : 0)));
  c.table(columns, metricRows, metricOpts);
  if (absentNote) c.note(absentNote);

  // A chart keeps its caption and its heading: the heading reserves their measured height, no more.
  const captionHeight = (text: string) => { c.font('sans', TYPE.small); return c.heightOf(text, { width: CONTENT_WIDTH, lineGap: SPACE.lineGap }) + 4; };
  if (model.family === 'organization' && model.scoreSeries.length >= 2) {
    const caption = `${model.scoreSeries.length} campagnes terminées, de la plus ancienne à la plus récente. Échelle de 0 à 100 : plus le score est haut, meilleur est le résultat. La ligne pointillée indique la moyenne des campagnes.`;
    const height = model.scoreSeries.length <= 4 ? 90 : 120; // a few columns read as well in less height
    c.h2('Score de sensibilisation par campagne', captionHeight(caption) + height + 42);
    c.paragraph(caption, { size: TYPE.small, color: COLOR.muted, gap: 4 });
    c.scoreColumns(model.scoreSeries, { height });
  }

  if (model.family === 'organization') {
    if (model.trend.length >= 2) {
      const caption = 'Pour chaque jour d’envoi, part des destinataires de ce jour qui ont ensuite cliqué, saisi leurs identifiants ou signalé.';
      const height = model.trend.length <= 4 ? 84 : 110;
      c.h2('Clics, saisies et signalements par jour d’envoi', captionHeight(caption) + height + 48);
      c.paragraph(caption, { size: TYPE.small, color: COLOR.muted, gap: 4 });
      c.lines(model.trend.map((t) => ({ date: t.date, values: [t.clickRate, t.submissionRate, t.reportRate] })), [
        { label: 'Clic', color: SERIES_COLOR.click }, { label: 'Saisie', color: SERIES_COLOR.submission }, { label: 'Signal.', color: SERIES_COLOR.report },
      ], { height });
    }
  }

  const groupColumns: Column[] = [
    { label: 'Groupe', width: 0.3 },
    { label: 'Personnes', width: 0.14, align: 'right' },
    { label: 'Envois', width: 0.14, align: 'right' },
    { label: 'Clic', width: 0.13, align: 'right' },
    { label: 'Saisie', width: 0.13, align: 'right' },
    { label: 'Signalement', width: 0.16, align: 'right' },
  ];
  const groupRows = model.groups.map((g) => [g.name, String(g.people), String(g.sent), pct(g.clickRate), pct(g.submissionRate), pct(g.reportRate)]);
  const withBars = model.groups.length >= 2 && model.averageClickRate !== null;
  // Chart and table read together: kept on one page whenever they fit on one.
  if (model.groups.length > 0) {
    const groupBlock = (withBars ? 30 + model.groups.length * 17 + 28 : 0) + c.tableHeight(groupColumns, groupRows, { caption: model.groupNote });
    c.h2('Résultats par groupe', groupBlock <= 560 ? groupBlock : 140);
    if (withBars && model.averageClickRate !== null) {
      c.paragraph('Taux de clic par groupe. Le trait vertical marque le taux de clic de l’ensemble du rapport.', { size: TYPE.small, color: COLOR.muted, gap: 6 });
      c.hbars(model.groups.map((g) => ({ label: g.name, value: g.clickRate, caption: pct(g.clickRate) })), { reference: { value: model.averageClickRate, label: `ensemble ${pct(model.averageClickRate)}` }, color: SERIES_COLOR.click });
      c.y += 6;
    }
    c.table(groupColumns, groupRows, { caption: model.groupNote });
  }

  if (model.comparison) {
    const cmpColumns: Column[] = [
      { label: 'Indicateur', width: 0.4 },
      { label: 'Période précédente', width: 0.2, align: 'right' },
      { label: 'Cette période', width: 0.2, align: 'right' },
      { label: 'Écart', width: 0.2, align: 'right' },
    ];
    const cmpRows = model.comparison.map((r) => [{ text: r.label, bold: true }, r.previous, r.current, { text: r.delta, color: toneColor(r.tone), bold: r.tone !== 'neutral' }]);
    c.h2('Évolution par rapport à la période précédente', keepFor(c.tableHeight(cmpColumns, cmpRows) + 30));
    c.paragraph(`Période précédente : ${model.comparisonPeriod}, de même durée. Les écarts de taux sont en points de pourcentage ; ils décrivent une évolution, pas sa cause.`, { size: TYPE.small, color: COLOR.muted, gap: 6 });
    c.table(cmpColumns, cmpRows);
  }
}

/** What a heading keeps with it: the whole table when it is short, else its header and first rows (long tables split). */
const keepFor = (height: number) => (height <= 300 ? height : 110);

/** The synthesis lists the priorities drawn from the findings; the routine follow-up measurement goes to "Analyse et suivi"
 * (unless it is the only proposal). */
function synthesisPriorities(model: ReportModel): Statement[] {
  const drawn = model.priorities.filter((p) => !p.routine);
  return drawn.length > 0 ? drawn : model.priorities;
}

function analysis(c: Canvas, model: ReportModel, number: string) {
  c.h1(number, 'Analyse et suivi', 'Ce que les résultats suggèrent, ce qu’ils n’établissent pas, et ce qui a effectivement été engagé.');
  c.h2('Lecture des résultats', 70);
  c.statements(asItems(model.analysis));
  const routine = model.priorities.filter((p) => p.routine && !synthesisPriorities(model).includes(p));
  if (routine.length > 0) {
    c.h2('Mesure de suivi proposée', 50);
    c.statements(asItems(routine));
  }
  c.h2('Suivi enregistré dans Humely', 50);
  c.paragraph('Seules les actions enregistrées dans Humely figurent ici. Les priorités de la synthèse restent des propositions tant qu’elles n’y apparaissent pas.', { size: TYPE.small, color: COLOR.muted, gap: 10 });
  if (model.followUp.length > 0) c.statements(asItems(model.followUp));
  else c.paragraph(model.family === 'campaign' ? 'Aucune formation de suivi n’est enregistrée pour cette campagne.' : 'Aucune formation de suivi n’est enregistrée pour les campagnes de ce rapport.', { color: COLOR.ink2 });
}

function method(c: Canvas, model: ReportModel, number: string) {
  const withScope = model.state === 'ok'; // otherwise the scope is already on the synthesis page
  c.h1(number, withScope ? 'Périmètre et méthode' : 'Méthode', withScope ? 'Ce que couvrent les chiffres, comment chaque indicateur est mesuré, et les limites de cette mesure.' : 'Comment chaque indicateur est mesuré, et les limites de cette mesure.');
  if (withScope) {
    c.h2('Périmètre', Math.min(240, c.factsHeight(model.scope)));
    c.facts(model.scope);
  }
  c.h2('Définitions des indicateurs', 120);
  c.facts(model.definitions, { labelWidth: 122 });
  c.h2('Limites de la mesure', 60);
  c.bullets(model.limits, { size: TYPE.body - 0.6 });
}

function evidence(c: Canvas, model: ReportModel, number: string) {
  const mono = { monoLabels: ['Identifiant de la campagne', 'Identifiant de l’archive'] };
  c.h1(number, 'Éléments de preuve', 'Pour identifier, retrouver et vérifier ce rapport : origine des chiffres, horodatage et identifiants.');
  c.h2('Identification du rapport', Math.min(240, c.factsHeight(model.evidence, mono)));
  c.facts(model.evidence, mono);
  c.y += 4;
  c.note(model.integrityNote);

  if (model.campaigns.length > 0) {
    const invColumns: Column[] = [
      { label: 'Campagne et identifiant', width: 0.4 },
      { label: 'Lancée le', width: 0.13, align: 'right' },
      { label: 'Statut', width: 0.11 },
      { label: 'Envois', width: 0.09, align: 'right' },
      { label: 'Clic', width: 0.09, align: 'right' },
      { label: 'Saisie', width: 0.09, align: 'right' },
      { label: 'Signal.', width: 0.09, align: 'right' },
    ];
    const invRows = model.campaigns.map((r) => [{ text: r.name, sub: r.id }, r.launched, r.status, String(r.sent), r.click, r.submission, r.report]);
    c.h2('Inventaire des campagnes incluses', keepFor(c.tableHeight(invColumns, invRows, { size: 7.9 })));
    c.table(invColumns, invRows, { size: 7.9 });
  }
  if (model.pending.length > 0) {
    c.h2('Campagnes de la période non comptées', 40);
    c.paragraph('Encore en cours de mesure à la date du rapport : leurs chiffres ne figurent dans aucun indicateur.', { size: TYPE.small, color: COLOR.muted, gap: 6 });
    c.bullets(model.pending, { size: TYPE.body - 0.6 });
  }
}

// --- running header and footer ------------------------------------------------------------------------------------

function chrome(c: Canvas, model: ReportModel, generatedAt: Date, timeZone: string | undefined, organizationName: string) {
  const doc = c.doc;
  const range = doc.bufferedPageRange();
  const right = MARGIN.left + CONTENT_WIDTH;
  for (let i = 1; i < range.count; i += 1) { // the cover carries neither
    doc.switchToPage(range.start + i);
    c.font('sansBold', 6.6);
    c.textAt('HUMELY', MARGIN.left, 40, { characterSpacing: 1.8, lineBreak: false, color: COLOR.brand });
    c.font('sans', 7);
    c.textAt(model.runningTitle, MARGIN.left + 46, 40, { width: CONTENT_WIDTH * 0.6 - 46, oneLine: true, color: COLOR.muted });
    c.textAt(organizationName, MARGIN.left + CONTENT_WIDTH * 0.6 + 12, 40, { width: CONTENT_WIDTH * 0.4 - 12, align: 'right', oneLine: true, color: COLOR.muted });
    c.rule(54, COLOR.rule, 0.5);
    const fy = PAGE.height - 46;
    c.rule(fy - 9, COLOR.rule, 0.5);
    c.font('sans', 6.8);
    c.textAt(`Confidentiel · usage interne · Généré le ${shortDate(generatedAt, timeZone)}`, MARGIN.left, fy, { width: CONTENT_WIDTH * 0.7, lineBreak: false, color: COLOR.faint });
    c.font('sansMedium', 6.8);
    c.textAt(`${i + 1} / ${range.count}`, right - 60, fy, { width: 60, align: 'right', lineBreak: false, color: COLOR.muted });
  }
}
