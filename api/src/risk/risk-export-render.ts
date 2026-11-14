import { Canvas } from '../reports/pdf/canvas';
import { drawChrome } from '../reports/pdf/chrome';
import { COLOR, CONTENT_WIDTH, MARGIN } from '../reports/pdf/theme';
import { dateTime, longDate, shortDate, slug, typeset } from '../reports/pdf/format';
import { THRESHOLDS } from '../reports/thresholds';
import { METHOD_NOTE, PERIOD_LABELS, PRIVACY_NOTE, unavailableReason, type RiskExportOverview } from './risk-export';

// « Rapport direction »: readable by a general management — what the maturity is, which behaviours carry it, where it is going, how far to trust it, what to do first.
// Aggregate only: this class receives no person and draws none.
//
// It is a document of its own (it needs the Risk module, its own permission and its own audit entry), but it speaks the same visual language as the simulation
// reports — the same Canvas, fonts, palette, header and footer — and states how its measure relates to theirs, so a reader holding both is never left to reconcile them.
const BAND_COLOR: Record<string, string> = { SOLID: '#0b8a3e', PRACTICE: '#d97706', REINFORCE: '#d03b3b', NOT_MEASURED: '#c9d1dc' };

export async function renderRiskReport(overview: RiskExportOverview, organizationName: string): Promise<Buffer> {
  const generatedAt = new Date();
  const scopeLabel = overview.scope === 'GROUP' ? `Groupe${overview.groupName ? ` « ${overview.groupName} »` : ''}` : 'Organisation';
  const title = `Rapport direction · ${organizationName}`;
  const c = new Canvas({ title, subject: 'Maturité cyber humaine', generatedAt, keywords: `rapport direction, maturité cyber humaine, ${scopeLabel}` });
  c.addPage();
  masthead(c, overview, organizationName, scopeLabel);

  const unavailable = unavailableReason(overview);
  if (unavailable) {
    c.note(`${unavailable.title}. ${unavailable.text}`, 'neutral');
  } else {
    const maturity = overview.maturity!;
    const tone = maturity.band === 'SOLID' ? 'positive' : maturity.band === 'REINFORCE' ? 'attention' : 'neutral';
    c.verdict(typeset(overview.executiveSummary), tone);
    const measured = overview.coverage ? (overview.coverage.measured === null ? `moins de ${overview.minGroupSize ?? 5}` : `${overview.coverage.measured} sur ${overview.coverage.total}`) : '—';
    c.keyFigures([
      { label: 'Maturité', value: `${maturity.value}/100`, detail: 'de 0 à 100, plus haut = mieux', note: { text: maturity.bandLabel, tone } },
      { label: 'Évolution', value: maturity.change === null ? '—' : `${maturity.change > 0 ? '+' : maturity.change < 0 ? '−' : ''}${Math.abs(maturity.change)} pt${Math.abs(maturity.change) > 1 ? 's' : ''}`, detail: 'sur la période', note: { text: maturity.evolutionLabel, tone: 'neutral' } },
      { label: 'Confiance', value: maturity.reliability.label.replace('Fiabilité ', ''), detail: 'du modèle' },
      { label: 'Personnes', value: measured.replace(' sur ', ' / '), detail: overview.coverage?.measured === null ? 'sous le seuil' : 'mesurées sur le total' },
    ]);

    c.h2('Les quatre comportements', 120);
    c.paragraph('Chaque comportement est noté de 0 à 100 (plus haut = mieux) et lu avec les mêmes seuils que la maturité.', { size: 8.4, color: COLOR.muted, gap: 8 });
    c.masteryBars((overview.behaviors ?? []).map((b) => ({
      label: b.label, value: b.mastery, color: BAND_COLOR[b.band] ?? BAND_COLOR.NOT_MEASURED,
      caption: b.band === 'NOT_MEASURED' ? 'Pas encore mesuré' : `${b.bandLabel} · ${b.mastery}/100`,
      finding: typeset(`${b.finding}${b.evolution !== 'INSUFFICIENT_DATA' ? ` ${b.evolutionLabel}.` : ''}`),
    })));

    const points = overview.series.filter((p): p is { date: string | Date; maturity: number; confidence: number } => p.maturity !== null);
    c.h2('Évolution de la maturité', 130);
    if (points.length >= 2) {
      c.seriesLine(points.map((p) => ({ label: shortDate(p.date), value: p.maturity })));
      c.paragraph('Une même mesure (même modèle) à plusieurs dates : plus la courbe est haute, mieux c’est.', { size: 8.4, color: COLOR.muted });
    } else {
      c.paragraph(points.length === 0 ? 'Pas encore de mesures sur cette période.' : 'Une seule mesure disponible : pas de courbe.', { color: COLOR.muted });
    }

    c.h2('Limites de la mesure', 60);
    c.bullets(overview.coverage?.limits ?? [], { size: 8.6 });

    c.h2('Actions recommandées', 160);
      c.paragraph('Les premières actions du centre d’actions, formulées sans désigner personne.', { size: 8.4, color: COLOR.muted, gap: 8 });
    if (!overview.actions?.length) c.paragraph('Aucune action prioritaire pour le moment.', { color: COLOR.muted });
    else {
      c.actionPlan(overview.actions.map((a) => ({
        action: typeset(a.title),
        rows: [
          ['Pourquoi', typeset(`${a.reason}${a.affectedText && !a.reason.includes(a.affectedText) ? ` (${a.affectedText})` : ''}`)],
          ['Effet attendu, non garanti', typeset(a.expectedOutcome)],
          ['Comment le vérifier', typeset(a.howToKnow)],
        ] as Array<[string, string]>,
      })));
    }

    c.h2('Effets observés après intervention', 70);
    const effects = overview.effects;
    if (effects?.visible) {
      c.paragraph(`${effects.cases} cas mesurés sur ${effects.periodDays} jours : évolution moyenne de ${effects.averageChange !== null && effects.averageChange > 0 ? '+' : ''}${effects.averageChange} points de maturité.`);
      c.paragraph(effects.limits, { size: 8.4, color: COLOR.muted });
    } else {
      c.paragraph('Pas encore assez de cas mesurés pour afficher un effet.', { color: COLOR.muted });
    }
  }

  c.h2('Lire ce rapport', 200);
  c.facts([
    ['Échelle', typeset(METHOD_NOTE.replace(/^Lecture : /, ''))],
    ['Rapports de simulation', typeset(`Les rapports de simulation comptent des événements (clics, saisies, signalements) sur des envois et les comparent à des seuils de vigilance fixes de Humely : clic au-delà de ${Math.round(THRESHOLDS.HIGH_CLICK_RATE * 100)} %, saisie au-delà de ${Math.round(THRESHOLDS.HIGH_SUBMISSION_RATE * 100)} %, signalement en dessous de ${Math.round(THRESHOLDS.LOW_REPORT_RATE * 100)} %. La maturité ci-dessus note, personne par personne, à partir de ces simulations et des formations, puis se lit avec ses propres seuils (75 et 50). Un même comportement peut donc dépasser le seuil de vigilance d’un rapport de simulation et être « à renforcer » ici : deux lectures de nature différente, non une contradiction.`)],
    ['Confidentialité', typeset(PRIVACY_NOTE)],
    ['Modèle', `${overview.model.name} · calculé le ${dateTime(overview.calculatedAt ?? generatedAt)}`],
  ], { labelWidth: 120, compact: true });

  drawChrome(c, { runningTitle: `Rapport direction · ${PERIOD_LABELS[overview.period] ?? overview.period}`, organizationName, generatedAt, skipFirst: false });
  return c.end();
}


/** `rapport-direction-<organisation>[-groupe-<groupe>]-<date>.pdf`: ASCII, recognisable, no personal data. */
export function riskReportFileName(overview: RiskExportOverview, organizationName: string): string {
  return `rapport-direction-${slug(organizationName, 32)}${overview.scope === 'GROUP' && overview.groupName ? `-groupe-${slug(overview.groupName, 24)}` : ''}-${new Date().toISOString().slice(0, 10)}.pdf`;
}


function masthead(c: Canvas, overview: RiskExportOverview, organizationName: string, scopeLabel: string) {
  c.label('Rapport direction · Maturité cyber humaine', MARGIN.left, c.y, { color: COLOR.brandMid, size: 7.4 });
  c.font('serifBold', 24);
  const h = c.textAt(organizationName, MARGIN.left, c.y + 14, { width: CONTENT_WIDTH, lineGap: 1, color: COLOR.ink });
  c.font('sans', 9.2);
  const meta = `${scopeLabel} · Période analysée : ${PERIOD_LABELS[overview.period] ?? overview.period} · Calculé le ${longDate(overview.calculatedAt ?? new Date())}`;
  const mh = c.textAt(meta, MARGIN.left, c.y + 14 + h + 5, { width: CONTENT_WIDTH, color: COLOR.muted });
  const y = c.y + 14 + h + 5 + mh + 8;
  c.doc.save().rect(MARGIN.left, y, 24, 2).fill(COLOR.brand).restore();
  c.y = y + 18;
}
