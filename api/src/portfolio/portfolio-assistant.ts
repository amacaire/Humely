// Pure (Jest-testable): the portfolio analysis assistant ("quels clients se dégradent ?").
//
// A deliberate choice: it is NOT a language model. It understands a closed list of questions a manager actually asks about a portfolio, by keywords, and
// answers from the same figures the portfolio and the report already show. That keeps three promises a model could not: the answer is always TRUE to the
// data (no invented client, no invented number), it can be explained and tested, and no client data is sent to any third party to compute it.
// Anything it does not understand gets the list of what it can answer, never a guess.

import type { ReportRow } from './portfolio-report';

export type Intent = 'DEGRADING' | 'IMPROVING' | 'HIGH_RISK' | 'CLICKS' | 'LOW_TRAINING' | 'LOW_REPORTING' | 'PAYMENT' | 'ATTENTION' | 'DORMANT' | 'NO_DATA' | 'SUMMARY' | 'HELP';

export type AssistantClient = { id: string; name: string; status: 'ACTIVE' | 'SUSPENDED' | 'ARCHIVED'; row: ReportRow | null; signalCodes: string[]; signalLabels: string[] };
export type AssistantAnswer = { intent: Intent; title: string; summary: string; rows: Array<{ id: string; name: string; detail: string }>; total: number; suggestions: string[] };

export const SUGGESTIONS: Array<{ question: string; intent: Intent }> = [
  { question: 'Quels clients se dégradent ?', intent: 'DEGRADING' },
  { question: 'Quels clients ont le risque le plus élevé ?', intent: 'HIGH_RISK' },
  { question: 'Quels clients cliquent le plus ?', intent: 'CLICKS' },
  { question: 'Quels clients ont une formation en retard ?', intent: 'LOW_TRAINING' },
  { question: 'Qui a un paiement en retard ou un essai qui se termine ?', intent: 'PAYMENT' },
  { question: 'Quels clients sont à traiter en priorité ?', intent: 'ATTENTION' },
  { question: 'Quels clients s’améliorent ?', intent: 'IMPROVING' },
  { question: 'Fais-moi un résumé du portefeuille', intent: 'SUMMARY' },
];

const norm = (v: string) => v.normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase().replace(/[’']/g, ' ');
const has = (q: string, ...words: string[]) => words.some((w) => q.includes(w));

/** The intent of a question. Order matters: the most specific words first. */
export function understand(question: string): Intent {
  const q = norm(question);
  if (has(q, 'paiement', 'impaye', 'facture', 'essai', 'abonnement', 'renouvel')) return 'PAYMENT';
  if (has(q, 'degrad', 'empir', 'baisse', 'hausse du risque', 'se deteriore', 'deteriorat', 'plus mal', 'regress')) return 'DEGRADING';
  if (has(q, 'amelior', 'progress', 'mieux', 'baisse du risque')) return 'IMPROVING';
  if (has(q, 'clic', 'click', 'cliquent', 'hame', 'phishing reussi')) return 'CLICKS';
  if (has(q, 'formation', 'cours', 'academie')) return 'LOW_TRAINING';
  if (has(q, 'signal')) return 'LOW_REPORTING';
  if (has(q, 'inactif', 'dormant', 'sans activite', 'abandon', 'delaisse', 'aucun collaborateur')) return 'DORMANT';
  if (has(q, 'sans donnee', 'pas mesure', 'non mesure', 'sans mesure', 'aucune donnee')) return 'NO_DATA';
  if (has(q, 'priorit', 'traiter', 'urgent', 'alerte', 'attention', 'probleme')) return 'ATTENTION';
  if (has(q, 'risque', 'dangereux', 'expose', 'vulnerable', 'pire')) return 'HIGH_RISK';
  if (has(q, 'resume', 'bilan', 'synthese', 'portefeuille', 'ensemble', 'global', 'situation')) return 'SUMMARY';
  return 'HELP';
}

const TOP = 10;
const active = (clients: AssistantClient[]) => clients.filter((c) => c.status === 'ACTIVE');
const sign = (n: number) => (n > 0 ? `+${n}` : String(n));
const plural = (n: number, one: string, many: string) => (n > 1 ? many : one);

/** The answer, from the clients' figures. Only ACTIVE clients are looked at (a client switched off on purpose is not "degrading"). */
export function answer(intent: Intent, allClients: AssistantClient[], suggestions: string[] = SUGGESTIONS.map((s) => s.question)): AssistantAnswer {
  const clients = active(allClients);
  const make = (title: string, list: Array<{ c: AssistantClient; detail: string }>, none: string, summaryOf: (n: number) => string): AssistantAnswer => ({
    intent, title, total: list.length, suggestions,
    summary: list.length === 0 ? none : summaryOf(list.length),
    rows: list.slice(0, TOP).map(({ c, detail }) => ({ id: c.id, name: c.name, detail })),
  });
  const measured = clients.filter((c) => c.row && c.row.score !== null);

  switch (intent) {
    case 'DEGRADING': {
      const list = measured.filter((c) => (c.row!.change30d ?? 0) > 0 || c.row!.trend === 'DETERIORATING')
        .sort((a, b) => (b.row!.change30d ?? 0) - (a.row!.change30d ?? 0)).map((c) => ({ c, detail: `risque ${c.row!.score}/100${c.row!.change30d !== null ? `, ${sign(c.row!.change30d)} pts en 30 jours` : ''}` }));
      return make('Clients qui se dégradent', list, 'Aucun client mesuré ne se dégrade : le risque est stable ou en baisse partout.', (n) => `${n} ${plural(n, 'client voit', 'clients voient')} son risque monter. Les plus touchés d’abord.`);
    }
    case 'IMPROVING': {
      const list = measured.filter((c) => (c.row!.change30d ?? 0) < 0 || c.row!.trend === 'IMPROVING')
        .sort((a, b) => (a.row!.change30d ?? 0) - (b.row!.change30d ?? 0)).map((c) => ({ c, detail: `risque ${c.row!.score}/100${c.row!.change30d !== null ? `, ${sign(c.row!.change30d)} pts en 30 jours` : ''}` }));
      return make('Clients qui s’améliorent', list, 'Aucun client mesuré ne s’améliore pour l’instant.', (n) => `${n} ${plural(n, 'client voit', 'clients voient')} son risque baisser.`);
    }
    case 'HIGH_RISK': {
      const list = [...measured].sort((a, b) => b.row!.score! - a.row!.score!).map((c) => ({ c, detail: `risque ${c.row!.score}/100` }));
      return make('Risque le plus élevé', list, 'Aucun client n’a encore de mesure de risque.', (n) => `Parmi ${n} ${plural(n, 'client mesuré', 'clients mesurés')}, les ${Math.min(TOP, n)} au risque le plus élevé.`);
    }
    case 'CLICKS': {
      const list = clients.filter((c) => c.row && c.row.clickRate !== null).sort((a, b) => b.row!.clickRate! - a.row!.clickRate!).map((c) => ({ c, detail: `${c.row!.clickRate} % de clic sur 90 jours` }));
      return make('Taux de clic le plus élevé', list, 'Aucun client n’a de taux de clic mesuré.', (n) => `${n} ${plural(n, 'client a', 'clients ont')} un taux de clic mesuré. Les plus élevés d’abord.`);
    }
    case 'LOW_TRAINING': {
      const list = clients.filter((c) => c.row && c.row.trainingRate !== null).sort((a, b) => a.row!.trainingRate! - b.row!.trainingRate!).map((c) => ({ c, detail: `${c.row!.trainingRate} % des formations terminées` }));
      return make('Formations les plus en retard', list, 'Aucune formation assignée chez vos clients mesurés.', (n) => `${n} ${plural(n, 'client a', 'clients ont')} des formations assignées. Les plus en retard d’abord.`);
    }
    case 'LOW_REPORTING': {
      const list = clients.filter((c) => c.row && c.row.reportRate !== null).sort((a, b) => a.row!.reportRate! - b.row!.reportRate!).map((c) => ({ c, detail: `${c.row!.reportRate} % de signalement sur 90 jours` }));
      return make('Taux de signalement le plus faible', list, 'Aucun client n’a de taux de signalement mesuré.', (n) => `${n} ${plural(n, 'client', 'clients')} avec un taux de signalement mesuré. Les plus faibles d’abord.`);
    }
    case 'PAYMENT': {
      const codes = ['PAYMENT_LATE', 'TRIAL_ENDED', 'TRIAL_ENDING'];
      const list = clients.filter((c) => c.signalCodes.some((s) => codes.includes(s)))
        .sort((a, b) => codes.findIndex((k) => a.signalCodes.includes(k)) - codes.findIndex((k) => b.signalCodes.includes(k)))
        .map((c) => ({ c, detail: c.signalLabels.filter((_, i) => codes.includes(c.signalCodes[i] ?? '')).join(', ') || c.signalLabels.join(', ') }));
      return make('Paiements et essais', list, 'Aucun paiement en retard, aucun essai qui se termine.', (n) => `${n} ${plural(n, 'client demande', 'clients demandent')} une action commerciale.`);
    }
    case 'ATTENTION': {
      const list = clients.filter((c) => c.signalCodes.length > 0).sort((a, b) => b.signalCodes.length - a.signalCodes.length).map((c) => ({ c, detail: c.signalLabels.join(' · ') }));
      return make('Clients à traiter', list, 'Rien à traiter : aucun signal ouvert chez vos clients.', (n) => `${n} ${plural(n, 'client a', 'clients ont')} au moins un signal ouvert. Ceux qui en cumulent le plus d’abord.`);
    }
    case 'DORMANT': {
      const list = clients.filter((c) => c.signalCodes.includes('DORMANT') || c.signalCodes.includes('NO_EMPLOYEES')).map((c) => ({ c, detail: c.signalLabels.join(' · ') }));
      return make('Clients sans activité', list, 'Tous vos clients actifs ont eu de l’activité récemment.', (n) => `${n} ${plural(n, 'client est', 'clients sont')} à l’arrêt ou sans collaborateur importé.`);
    }
    case 'NO_DATA': {
      const list = clients.filter((c) => !c.row || c.row.score === null).map((c) => ({ c, detail: 'pas encore de mesure de risque' }));
      return make('Clients sans mesure', list, 'Tous vos clients actifs ont une mesure de risque.', (n) => `${n} ${plural(n, 'client n’a', 'clients n’ont')} pas encore de chiffre (aucune simulation, ou trop peu de collaborateurs).`);
    }
    case 'SUMMARY': {
      const avg = measured.length ? Math.round(measured.reduce((t, c) => t + c.row!.score!, 0) / measured.length) : null;
      const down = measured.filter((c) => (c.row!.change30d ?? 0) > 0).length;
      const up = measured.filter((c) => (c.row!.change30d ?? 0) < 0).length;
      const flagged = clients.filter((c) => c.signalCodes.length > 0).length;
      return {
        intent, title: 'Résumé du portefeuille', total: clients.length, suggestions, rows: [],
        summary: `${clients.length} ${plural(clients.length, 'client actif', 'clients actifs')}, dont ${measured.length} ${plural(measured.length, 'mesuré', 'mesurés')}${avg !== null ? ` (score moyen ${avg}/100)` : ''}. ${down} se dégradent, ${up} s’améliorent, ${flagged} ${plural(flagged, 'a', 'ont')} un signal à traiter.`,
      };
    }
    default:
      return { intent: 'HELP', title: 'Ce que je peux vous dire', total: 0, rows: [], suggestions, summary: 'Je réponds à partir des chiffres de votre portefeuille (risque, évolution, clics, signalements, formations, paiements, activité). Essayez l’une de ces questions.' };
  }
}
