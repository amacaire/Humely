// The rules that turn a report's figures into findings, a verdict and recommendations — explicit, deterministic, pure.
//
// One implementation for every surface: the PDF (reports/pdf/report-content.ts), the web page's "points d'attention" and the
// campaign report read these functions. Same thresholds (reports/thresholds.ts), same sample policy (reports/reliability.ts).
//
// Principles, each locked by report-rules.spec.ts:
//   1. A statement states what the data show, with its figure and its scope. It never explains a behaviour by a cause the events do
//      not prove ("reconnue ou abandonnée" is not a data point).
//   2. A rate rests on its sends: below SAMPLE_POLICY.insufficientBelow no finding, comparison or recommendation is drawn (the figures
//      are still shown, as indicative). Between that and `reliableFrom` a statement carries "indicatif". Not the confidentiality
//      threshold: that one protects people and is applied elsewhere.
//   3. A recommendation exists only when a rule fires on a figure the report carries, and says which one. No figure, no action.
//   4. An action's outcome is "attendu, non garanti"; a delay is a suggestion. Neither is presented as a result.
//   5. The vigilance thresholds are Humely's own, fixed and disclosed — never an industry benchmark.
import { THRESHOLDS } from './thresholds';
import { reliabilityOf, isUsable, SAMPLE_POLICY, type Reliability } from './reliability';
import type { ReactionPartition } from './reactions';
import type { PeopleStats, TimingStats } from '../campaigns/campaign-funnel';
import { delayLabel, difficultyLabel } from './labels';
import { int, NBSP, pct, plural, ptsDelta, typeset } from './pdf/format';

export type Nature = 'observed' | 'calculated' | 'interpretation' | 'proposed' | 'recorded';
export type Tone = 'neutral' | 'attention' | 'positive';

export type Finding = {
  id: string;
  tone: Tone;
  nature: Nature;
  text: string;
  /** The same finding in one line, for the executive summary (the full `text` stays in the web page and the detailed sections). */
  short?: string;
  /** Importance, for ordering; `key` findings are the ones the executive summary may carry. */
  weight: number;
  key: boolean;
};

export type ReportAction = {
  id: string;
  /** 1 = first. */
  priority: number;
  /** What to do — one sentence, imperative. */
  action: string;
  /** The finding that fires the rule, and the figure that justifies it. */
  trigger: string;
  figure: string;
  /** Who or what it concerns. Never a name. */
  scope: string;
  /** The expected outcome, written as expected and not guaranteed. */
  expected: string;
  /** How the client will know whether it worked. */
  measure: string;
  /** What the report cannot establish about this action's premise, when relevant. */
  caveat?: string;
  /** An indicative timing, offered as a suggestion; null when none is relevant. */
  horizon: string | null;
};

export type RulesInput = {
  scope: 'organization' | 'campaign';
  /** "de l'organisation", "du groupe « X »", "de la campagne": how the scope reads in a sentence. */
  scopeLabel: string;
  sent: number;
  persons: number | null;
  counts: { clicked: number; submitted: number; reported: number };
  /** Sends that could produce a submission (campaigns with a page to type on). Null when unknown (an archive): all sends. */
  submissionBase: number | null;
  rates: { click: number; submission: number; report: number };
  reactions: ReactionPartition | null;
  people: PeopleStats | null;
  timing: TimingStats | null;
  excluded: { automated: number; late: number; afterReveal: number } | null;
  groups: Array<{ name: string; people: number; sent: number; clickRate: number }>;
  campaigns: Array<{ name: string; sent: number; clickRate: number; score: number; scenario: string | null; difficulty: string | null }>;
  /** The campaign (campaign report) or the period (organisation report) the score is compared with. */
  comparison: { label: string; previousSent: number; previousScore: number; score: number; sameScope: boolean } | null;
  followUp: { assigned: number; completed: number } | null;
  /** Campaign report: did the campaign have a page to type on? Null for an organisation report or an archive. */
  hasLandingPage: boolean | null;
  /** Organisation report: how many of the retained campaigns had a page to type on, out of how many. */
  landingCampaigns: { with: number; total: number } | null;
  redFlags: string[];
};

const signed = (n: number) => (n > 0 ? `+${n}` : n < 0 ? `−${Math.abs(n)}` : '0');
const list = (items: string[]) => (items.length <= 1 ? items.join('') : `${items.slice(0, -1).join(', ')} et ${items[items.length - 1]}`);

const submissionDenominator = (i: RulesInput) => (i.submissionBase ?? i.sent);

const indicativeSuffix = (reliability: Reliability, sent: number) => (reliability === 'indicative' ? ` Résultat indicatif (${plural(sent, 'envoi', 'envois')}).` : '');

export function deriveFindings(i: RulesInput): Finding[] {
  const out: Finding[] = [];
  const reliability = reliabilityOf(i.sent);
  const base = submissionDenominator(i);
  const submitted = i.counts.submitted;

  if (reliability === 'insufficient') {
    out.push({
      id: 'sample', tone: 'neutral', nature: 'observed', weight: 100, key: false,
      text: `Échantillon trop réduit : ${plural(i.sent, 'envoi', 'envois')}. Les chiffres sont fournis à titre indicatif ; aucun constat, comparaison ni recommandation n’en est tiré.`,
    });
    if (submitted > 0) out.push({ id: 'credentials-fact', tone: 'neutral', nature: 'observed', weight: 90, key: true, text: `${plural(submitted, 'saisie', 'saisies')} d’identifiants enregistrée${submitted > 1 ? 's' : ''} sur la page de simulation.` });
    return finish(out);
  }

  // Credentials: the strongest signal a simulation gives, stated first; the rate threshold is added when it is crossed AND measurable.
  if (submitted > 0) {
    const measurable = isUsable(base);
    const over = measurable && submitted / Math.max(1, base) > THRESHOLDS.HIGH_SUBMISSION_RATE;
    out.push({
      id: 'credentials', tone: 'attention', nature: 'observed', weight: 95, key: true,
      short: `${plural(submitted, 'saisie', 'saisies')} d’identifiants (${int(submitted)} sur ${int(base)} envois avec page de saisie, ${pct(submitted / Math.max(1, base))}).`,
      text: `${plural(submitted, 'saisie', 'saisies')} d’identifiants enregistrée${submitted > 1 ? 's' : ''} (${int(submitted)} sur ${plural(base, 'envoi', 'envois')} comportant une page de simulation, ${pct(submitted / Math.max(1, base))})${over ? `, au-dessus du seuil de vigilance de ${pct(THRESHOLDS.HIGH_SUBMISSION_RATE)}` : ''}.`,
    });
  } else if (i.hasLandingPage === false || (i.landingCampaigns && i.landingCampaigns.with === 0)) {
    out.push({
      id: 'no-landing', tone: 'neutral', nature: 'observed', weight: 45, key: false,
      text: i.scope === 'campaign'
        ? 'Cette campagne ne comportait pas de page de saisie : seuls le clic et le signalement sont mesurés. L’absence de saisie n’est pas une mesure.'
        : 'Aucune campagne retenue ne comportait de page de saisie : seuls le clic et le signalement sont mesurés. L’absence de saisie n’est pas une mesure.',
    });
  }

  // Click rate against the vigilance threshold.
  if (i.rates.click > THRESHOLDS.HIGH_CLICK_RATE) {
    out.push({
      id: 'click-over', tone: 'attention', nature: 'calculated', weight: 80, key: true,
      short: `Taux de clic de ${pct(i.rates.click)} (${int(i.counts.clicked)} sur ${int(i.sent)}), au-dessus du seuil de ${pct(THRESHOLDS.HIGH_CLICK_RATE)}.${reliability === 'indicative' ? ' Indicatif.' : ''}`,
      text: `Le taux de clic (${pct(i.rates.click)}, ${int(i.counts.clicked)} sur ${int(i.sent)}) dépasse le seuil de vigilance de ${pct(THRESHOLDS.HIGH_CLICK_RATE)} fixé par Humely.${indicativeSuffix(reliability, i.sent)}`,
    });
  } else {
    out.push({
      id: 'click-under', tone: 'positive', nature: 'calculated', weight: 30, key: false,
      text: `Le taux de clic (${pct(i.rates.click)}, ${int(i.counts.clicked)} sur ${int(i.sent)}) reste sous le seuil de vigilance de ${pct(THRESHOLDS.HIGH_CLICK_RATE)}.${indicativeSuffix(reliability, i.sent)}`,
    });
  }

  // Reporting.
  if (i.rates.report < THRESHOLDS.LOW_REPORT_RATE) {
    out.push({
      id: 'report-low', tone: 'attention', nature: 'calculated', weight: 70, key: true,
      short: `Taux de signalement de ${pct(i.rates.report)} (${int(i.counts.reported)} sur ${int(i.sent)}), sous le seuil de ${pct(THRESHOLDS.LOW_REPORT_RATE)}.${reliability === 'indicative' ? ' Indicatif.' : ''}`,
      text: `Le taux de signalement (${pct(i.rates.report)}, ${int(i.counts.reported)} sur ${int(i.sent)}) est inférieur au seuil de vigilance de ${pct(THRESHOLDS.LOW_REPORT_RATE)}.${indicativeSuffix(reliability, i.sent)}`,
    });
  } else {
    out.push({
      id: 'report-ok', tone: 'positive', nature: 'calculated', weight: 35, key: i.counts.submitted === 0 && i.rates.click <= THRESHOLDS.HIGH_CLICK_RATE,
      short: `Taux de signalement de ${pct(i.rates.report)} (${int(i.counts.reported)} sur ${int(i.sent)}), au-dessus du seuil de ${pct(THRESHOLDS.LOW_REPORT_RATE)}.${reliability === 'indicative' ? ' Indicatif.' : ''}`,
      text: `Le taux de signalement (${pct(i.rates.report)}, ${int(i.counts.reported)} sur ${int(i.sent)}) est supérieur au seuil de vigilance de ${pct(THRESHOLDS.LOW_REPORT_RATE)}.${indicativeSuffix(reliability, i.sent)}`,
    });
  }
  const after = i.reactions && !i.reactions.legacy
    ? i.reactions.categories.filter((c) => c.key === 'CLICKED_THEN_REPORTED' || c.key === 'SUBMITTED_THEN_REPORTED').reduce((s, c) => s + c.count, 0) : 0;
  if (after > 0 && i.counts.reported > 0) {
    out.push({
      id: 'report-after', tone: 'neutral', nature: 'observed', weight: 50, key: false,
      text: `${plural(after, 'signalement', 'signalements')} sur ${int(i.counts.reported)} ${after > 1 ? 'sont intervenus' : 'est intervenu'} après un clic ou une saisie : le message a bien été signalé, mais après l’erreur.`,
    });
  }

  // Groups: only those with enough sends to be compared at all.
  const comparable = i.groups.filter((g) => isUsable(g.sent));
  const worse = comparable.filter((g) => g.clickRate - i.rates.click >= THRESHOLDS.GROUP_DEVIATION).sort((a, b) => b.clickRate - a.clickRate);
  if (worse.length > 0) {
    const gap = Math.round(THRESHOLDS.GROUP_DEVIATION * 100);
    out.push({
      id: 'groups-over', tone: 'attention', nature: 'calculated', weight: 75, key: true,
      short: worse.length === 1 ? `Groupe « ${worse[0].name} » : taux de clic de ${pct(worse[0].clickRate)} contre ${pct(i.rates.click)} pour l’ensemble (${ptsDelta(worse[0].clickRate - i.rates.click)}).` : `${worse.length} groupes à au moins ${gap}${NBSP}points au-dessus du taux de clic de l’ensemble : ${list(worse.slice(0, 3).map((g) => `« ${g.name} »`))}${worse.length > 3 ? '…' : ''}.`,
      text: worse.length === 1
        ? `Le groupe « ${worse[0].name} » (${plural(worse[0].people, 'personne', 'personnes')}, ${plural(worse[0].sent, 'envoi', 'envois')}) affiche un taux de clic de ${pct(worse[0].clickRate)} contre ${pct(i.rates.click)} pour l’ensemble, soit ${ptsDelta(worse[0].clickRate - i.rates.click)}.`
        : `${worse.length} groupes affichent un taux de clic supérieur d’au moins ${gap}${NBSP}points à l’ensemble (${pct(i.rates.click)}) : ${list(worse.map((g) => `« ${g.name} » (${pct(g.clickRate)})`))}.`,
    });
  }
  const tooSmall = i.groups.length - comparable.length;
  if (tooSmall > 0) {
    out.push({
      id: 'groups-thin', tone: 'neutral', nature: 'observed', weight: 20, key: false,
      text: `${plural(tooSmall, 'groupe compte', 'groupes comptent')} moins de ${SAMPLE_POLICY.insufficientBelow} envois : ${tooSmall > 1 ? 'leurs résultats sont affichés à titre indicatif et ne sont pas comparés' : 'ses résultats sont affichés à titre indicatif et ne sont pas comparés'}.`,
    });
  }

  // Campaigns of an organisation report.
  const usableCampaigns = i.campaigns.filter((c) => isUsable(c.sent));
  if (i.scope === 'organization' && usableCampaigns.length >= 2) {
    const sorted = [...usableCampaigns].sort((a, b) => b.clickRate - a.clickRate);
    const high = sorted[0];
    const low = sorted[sorted.length - 1];
    if (high.clickRate - low.clickRate >= THRESHOLDS.GROUP_DEVIATION) {
      const lure = (c: (typeof sorted)[number]) => [c.scenario, c.difficulty ? `difficulté ${difficultyLabel(c.difficulty)}` : null].filter(Boolean).join(', ');
      out.push({
        id: 'campaign-spread', tone: 'neutral', nature: 'calculated', weight: 55, key: true,
      short: `Taux de clic de ${pct(low.clickRate)} (« ${low.name} ») à ${pct(high.clickRate)} (« ${high.name} ») selon la campagne : à lire avec le scénario.`,
        text: `Le taux de clic varie de ${pct(low.clickRate)} (« ${low.name} »${lure(low) ? ` : ${lure(low)}` : ''}) à ${pct(high.clickRate)} (« ${high.name} »${lure(high) ? ` : ${lure(high)}` : ''}). Les campagnes n’ont ni le même leurre ni les mêmes destinataires : cet écart se lit avec le scénario, pas comme une progression.`,
      });
    }
  }

  // Score evolution — only between two samples that both hold.
  const cmp = i.comparison;
  if (cmp && isUsable(cmp.previousSent)) {
    const delta = cmp.score - cmp.previousScore;
    if (Math.abs(delta) >= THRESHOLDS.SCORE_CHANGE) {
      out.push({
        id: 'score-change', tone: delta > 0 ? 'positive' : 'attention', nature: 'calculated', weight: 60, key: true,
      short: `Score de ${cmp.previousScore} à ${cmp.score} (${signed(delta)}${NBSP}points) par rapport à ${cmp.label}.${cmp.sameScope ? '' : ' Périmètre différent.'}`,
        text: `Le score de sensibilisation passe de ${cmp.previousScore} à ${cmp.score} (${signed(delta)}${NBSP}points) par rapport à ${cmp.label} (${plural(cmp.previousSent, 'envoi', 'envois')} contre ${int(i.sent)}).${cmp.sameScope ? '' : ' Le scénario et les destinataires diffèrent : cet écart n’est pas une mesure de progression à périmètre identique.'}`,
      });
    }
  }

  // People, when the report spans several campaigns.
  if (i.people?.clickedInSeveralCampaigns && i.people.clickedInSeveralCampaigns > 0) {
    out.push({
      id: 'repeat-clicks', tone: 'attention', nature: 'observed', weight: 58, key: true,
      short: `${plural(i.people.clickedInSeveralCampaigns, 'personne a cliqué', 'personnes ont cliqué')} dans au moins deux campagnes différentes.`,
      text: `${plural(i.people.clickedInSeveralCampaigns, 'personne a cliqué', 'personnes ont cliqué')} dans au moins deux campagnes différentes, sur ${plural(i.people.distinct, 'personne ciblée', 'personnes ciblées')}.`,
    });
  }

  // Follow-up training.
  const clickers = i.people?.clickedAtLeastOnce ?? i.counts.clicked;
  if (clickers > 0 && i.followUp) {
    if (i.followUp.assigned === 0 && (clickers >= 3 || submitted > 0)) {
      out.push({
        id: 'training-gap', tone: 'attention', nature: 'recorded', weight: 85, key: true,
      short: `Aucune formation de suivi liée à ${i.scope === 'campaign' ? 'cette campagne' : 'ces campagnes'} pour ${plural(clickers, 'personne ayant cliqué', 'personnes ayant cliqué')}.`,
        text: `Aucune formation de suivi liée à ${i.scope === 'campaign' ? 'cette campagne' : 'ces campagnes'} n’est enregistrée dans Humely pour ${plural(clickers, 'personne ayant cliqué', 'personnes ayant cliqué')}.`,
      });
    } else if (i.followUp.assigned > 0) {
      const rate = i.followUp.completed / i.followUp.assigned;
      out.push({
        id: 'training', tone: rate < 0.5 && i.followUp.assigned >= 5 ? 'attention' : 'neutral', nature: 'recorded', weight: rate < 0.5 && i.followUp.assigned >= 5 ? 65 : 40, key: rate < 0.5 && i.followUp.assigned >= 5,
        text: `${plural(i.followUp.assigned, 'formation de suivi affectée', 'formations de suivi affectées')}, ${plural(i.followUp.completed, 'terminée', 'terminées')} (${pct(rate)}).`,
      });
    }
  }

  // Delays.
  if (i.timing && (i.timing.clickMedianMinutes !== null || i.timing.reportMedianMinutes !== null)) {
    const parts: string[] = [];
    if (i.timing.clickMedianMinutes !== null && i.timing.clickWithinHourShare !== null) parts.push(`délai médian avant le premier clic : ${delayLabel(i.timing.clickMedianMinutes)} (${i.timing.clickWithinHourShare === 0 ? 'aucun dans l’heure suivant l’envoi' : `${pct(i.timing.clickWithinHourShare)} dans l’heure suivant l’envoi`}, ${plural(i.timing.clicks, 'personne', 'personnes')})`);
    if (i.timing.reportMedianMinutes !== null) parts.push(`délai médian avant le premier signalement : ${delayLabel(i.timing.reportMedianMinutes)} (${plural(i.timing.reports, 'personne', 'personnes')})`);
    out.push({ id: 'timing', tone: 'neutral', nature: 'calculated', weight: 45, key: false, text: `${parts.join(' ; ')}.`.replace(/^./, (c) => c.toUpperCase()) });
  }

  // What was set aside.
  const ex = i.excluded;
  const excludedTotal = ex ? ex.automated + ex.late + ex.afterReveal : 0;
  if (ex && excludedTotal > 0) {
    out.push({
      id: 'excluded', tone: 'neutral', nature: 'observed', weight: 30, key: false,
      text: `${plural(excludedTotal, 'interaction écartée', 'interactions écartées')} des chiffres : ${list([ex.automated > 0 ? `${int(ex.automated)} clic${ex.automated > 1 ? 's' : ''} d’outil de sécurité` : '', ex.late > 0 ? `${int(ex.late)} après la fenêtre d’observation` : '', ex.afterReveal > 0 ? `${int(ex.afterReveal)} signalement${ex.afterReveal > 1 ? 's' : ''} après la révélation` : ''].filter(Boolean))}.`,
    });
  }
  return finish(out);
}

function finish(findings: Finding[]): Finding[] {
  return findings.map((f) => ({ ...f, text: typeset(f.text) })).sort((a, b) => b.weight - a.weight);
}

export function deriveActions(i: RulesInput): ReportAction[] {
  if (!isUsable(i.sent)) return [];
  const actions: ReportAction[] = [];
  const base = submissionDenominator(i);
  const submitted = i.counts.submitted;
  const clickers = i.people?.clickedAtLeastOnce ?? i.counts.clicked;
  const gapPts = Math.round(THRESHOLDS.GROUP_DEVIATION * 100);

  if (submitted > 0) {
    const persons = i.people?.submittedAtLeastOnce ?? submitted;
    actions.push({
      id: 'credentials', priority: 1,
      action: `${persons === 1 ? 'Accompagner la personne qui a saisi ses identifiants' : `Accompagner les ${int(persons)} personnes qui ont saisi leurs identifiants`} : rappel court sur la vérification d’une demande avant de saisir un mot de passe, et sur le signalement.`,
      trigger: `${plural(submitted, 'saisie', 'saisies')} d’identifiants enregistrée${submitted > 1 ? 's' : ''} sur la page de simulation.`,
      figure: `${int(submitted)} sur ${plural(base, 'envoi', 'envois')} comportant une page de simulation (${pct(submitted / Math.max(1, base))})`,
      scope: `${plural(persons, 'personne', 'personnes')}, non nommées dans ce rapport (le suivi individuel relève du module Accompagnement, aux personnes habilitées)`,
      expected: 'Moins de saisies lors d’un prochain test comparable.',
      measure: 'Nombre de saisies lors de la prochaine campagne comportant une page de simulation, rapporté aux envois.',
      horizon: 'Suggestion : dans les 4 semaines.',
    });
  }

  const comparable = i.groups.filter((g) => isUsable(g.sent));
  const worse = comparable.filter((g) => g.clickRate - i.rates.click >= THRESHOLDS.GROUP_DEVIATION).sort((a, b) => b.clickRate - a.clickRate);
  if (worse.length > 0) {
    actions.push({
      id: 'groups', priority: 2,
      action: `Prévoir une sensibilisation ciblée pour ${list(worse.map((g) => `« ${g.name} »`))}, puis refaire une simulation de difficulté comparable auprès ${worse.length > 1 ? 'de ces groupes' : 'de ce groupe'}.`,
      trigger: `Taux de clic supérieur d’au moins ${gapPts}${NBSP}points à celui de l’ensemble.`,
      figure: worse.map((g) => `« ${g.name} » ${pct(g.clickRate)} contre ${pct(i.rates.click)}`).join(' ; '),
      scope: `${plural(worse.length, 'groupe', 'groupes')}, ${plural(worse.reduce((s, g) => s + g.people, 0), 'personne', 'personnes')} au plus (une personne peut appartenir à plusieurs groupes)`,
      expected: 'Un taux de clic plus proche de celui de l’ensemble lors du prochain test comparable.',
      measure: 'Taux de clic de ces groupes lors de la prochaine campagne de difficulté comparable, rapproché de celui de l’ensemble.',
      horizon: 'Suggestion : simulation de suivi dans 6 à 8 semaines.',
    });
  } else if (i.rates.click > THRESHOLDS.HIGH_CLICK_RATE) {
    const flags = i.redFlags.length > 0 ? ` (signes d’alerte du scénario : ${list(i.redFlags.slice(0, 4))})` : '';
    actions.push({
      id: 'click', priority: 4,
      action: `Rappeler aux destinataires les signes d’alerte d’un message frauduleux${flags}, puis refaire une simulation de difficulté comparable.`,
      trigger: `Taux de clic supérieur au seuil de vigilance de ${pct(THRESHOLDS.HIGH_CLICK_RATE)}.`,
      figure: `${int(i.counts.clicked)} clics sur ${plural(i.sent, 'envoi', 'envois')} (${pct(i.rates.click)})`,
      scope: i.scopeLabel.charAt(0).toUpperCase() + i.scopeLabel.slice(1),
      expected: 'Un taux de clic plus bas lors du prochain test comparable.',
      measure: `Taux de clic de la prochaine campagne de difficulté comparable, rapproché de ${pct(i.rates.click)}.`,
      horizon: 'Suggestion : simulation de suivi dans 6 à 8 semaines.',
    });
  }

  if (i.followUp) {
    if (i.followUp.assigned === 0 && clickers > 0 && (clickers >= 3 || submitted > 0)) {
      actions.push({
        id: 'training-assign', priority: 3,
        action: `Affecter une formation de suivi ${clickers > 1 ? 'aux personnes qui ont cliqué' : 'à la personne qui a cliqué'}${submitted > 0 ? ' ou saisi leurs identifiants' : ''}.`,
        trigger: `Aucune formation de suivi liée à ${i.scope === 'campaign' ? 'cette campagne' : 'ces campagnes'} n’est enregistrée dans Humely pour cette population.`,
        caveat: 'Seules comptent les formations liées aux campagnes (affectées après un clic). Une formation affectée à la main, sans lien avec une campagne, n’apparaît pas ici.',
        figure: `${plural(clickers, 'personne ayant cliqué', 'personnes ayant cliqué')}, 0 formation affectée`,
        scope: `${plural(clickers, 'personne', 'personnes')}, non nommées dans ce rapport`,
        expected: 'Une formation suivie après l’erreur, enregistrée dans Humely ; l’effet sur le comportement n’est pas garanti.',
        measure: 'Formations affectées puis terminées, visibles dans Humely, un mois après l’affectation.',
        horizon: 'Suggestion : dans les 2 semaines.',
      });
    } else if (i.followUp.assigned >= 5 && i.followUp.completed / i.followUp.assigned < 0.5) {
      const open = i.followUp.assigned - i.followUp.completed;
      actions.push({
        id: 'training-complete', priority: 3,
        action: `Relancer les ${plural(open, 'formation non terminée', 'formations non terminées')}.`,
        trigger: 'Moins de la moitié des formations de suivi affectées sont terminées.',
        figure: `${int(i.followUp.completed)} terminée${i.followUp.completed > 1 ? 's' : ''} sur ${int(i.followUp.assigned)} (${pct(i.followUp.completed / i.followUp.assigned)})`,
        scope: `${plural(open, 'affectation', 'affectations')} en cours`,
        expected: 'Un taux de complétion plus élevé.',
        measure: 'Taux de complétion des formations affectées, relevé un mois après la relance.',
        horizon: 'Suggestion : relance cette semaine.',
      });
    }
  }

  if (i.rates.report < THRESHOLDS.LOW_REPORT_RATE) {
    actions.push({
      id: 'report', priority: 5,
      action: 'Vérifier que le canal de signalement est déployé et connu de tous les destinataires, puis le rappeler.',
      trigger: `Taux de signalement inférieur au seuil de vigilance de ${pct(THRESHOLDS.LOW_REPORT_RATE)}.`,
      figure: `${plural(i.counts.reported, 'signalement', 'signalements')} sur ${plural(i.sent, 'envoi', 'envois')} (${pct(i.rates.report)})`,
      caveat: 'Humely ne sait pas si le canal de signalement est déployé chez le client : un taux bas peut venir de là, non d’un manque de vigilance.',
      scope: i.scopeLabel.charAt(0).toUpperCase() + i.scopeLabel.slice(1),
      expected: 'Davantage de messages suspects signalés.',
      measure: `Taux de signalement de la prochaine campagne, rapproché du seuil de ${pct(THRESHOLDS.LOW_REPORT_RATE)}.`,
      horizon: 'Suggestion : avant la prochaine simulation.',
    });
  }

  return actions.sort((a, b) => a.priority - b.priority).map((a, index) => ({ ...a, priority: index + 1, action: typeset(a.action), trigger: typeset(a.trigger), figure: typeset(a.figure), scope: typeset(a.scope), expected: typeset(a.expected), measure: typeset(a.measure), ...(a.caveat ? { caveat: typeset(a.caveat) } : {}) }));
}

export type Verdict = { reliability: Reliability; tone: Tone; text: string };

/** The one-sentence reading of the report, built from the findings that fired — never from adjectives of its own. */
export function deriveVerdict(i: RulesInput, findings: Finding[]): Verdict {
  const reliability = reliabilityOf(i.sent);
  if (reliability === 'insufficient') {
    return { reliability, tone: 'neutral', text: typeset(`Échantillon trop réduit pour conclure (${plural(i.sent, 'envoi', 'envois')}). Les chiffres sont indicatifs ; aucun constat, comparaison ni recommandation n’en est tiré.`) };
  }
  const has = (id: string) => findings.some((f) => f.id === id);
  const marks: string[] = [];
  if (has('click-over')) marks.push(`taux de clic au-dessus du seuil (${pct(i.rates.click)} pour ${pct(THRESHOLDS.HIGH_CLICK_RATE)})`);
  if (has('credentials')) marks.push(plural(i.counts.submitted, 'saisie d’identifiants', 'saisies d’identifiants'));
  if (has('report-low')) marks.push(`taux de signalement sous le seuil (${pct(i.rates.report)} pour ${pct(THRESHOLDS.LOW_REPORT_RATE)})`);
  const groups = findings.find((f) => f.id === 'groups-over');
  if (groups) marks.push(groups.text.startsWith('Le groupe') ? 'un groupe en écart' : 'plusieurs groupes en écart');
  if (has('training-gap')) marks.push('aucune formation de suivi liée aux campagnes');
  const suffix = reliability === 'indicative' ? ` Résultats indicatifs (${plural(i.sent, 'envoi', 'envois')}).` : '';
  if (marks.length === 0) {
    return { reliability, tone: 'positive', text: typeset(`Aucun indicateur ne dépasse les seuils de vigilance de Humely sur ${i.scopeLabel}.${suffix}`) };
  }
  return { reliability, tone: 'attention', text: typeset(`Points d’attention : ${marks.join(' ; ')}.${suffix}`) };
}
