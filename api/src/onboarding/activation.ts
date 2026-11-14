// Pure: the activation path of a new organisation, from facts about it. No step is ever marked done on a promise: each one reads a real fact (people added,
// an e-mail server tested successfully, a campaign actually created and left the draft state, results that actually exist). Steps that cannot be observed
// (looking at a preview) are offered as discoveries and never counted in the progress.

export type ActivationFacts = {
  billableEmployees: number;
  smtpTested: boolean;
  smtpConfigured: boolean;
  domainVerified: boolean;
  trainingAssignments: number;
  campaignsLaunched: number;
  /** Recipients that opened, clicked or reported: a campaign that really produced something to read. */
  recipientsWithActivity: number;
};

export type ActivationStep = {
  id: 'employees' | 'sending' | 'domain' | 'course' | 'preview' | 'campaign' | 'results';
  title: string;
  /** One sentence: why this step matters. */
  why: string;
  /** What the organisation has today, in words ("3 collaborateurs"), or null. */
  detail: string | null;
  /** done = true / false for an observable step; null for a discovery that is not tracked. */
  done: boolean | null;
  href: string;
  cta: string;
  /** A realistic order of magnitude, never a promise. */
  minutes: number;
  /** The step that must be done first (a simulation cannot leave without a working e-mail server). */
  blockedBy: ActivationStep['id'] | null;
};

const plural = (n: number, one: string, many: string) => `${n} ${n > 1 ? many : one}`;

export function buildActivation(facts: ActivationFacts): { steps: ActivationStep[]; done: number; total: number; percent: number; nextStepId: ActivationStep['id'] | null; sendingReady: boolean } {
  const sendingReady = facts.smtpTested;
  const steps: ActivationStep[] = [
    { id: 'employees', title: 'Ajouter vos collaborateurs', why: 'Sans personnes à former, rien ne peut démarrer : importez un fichier ou ajoutez-les à la main.', detail: facts.billableEmployees > 0 ? plural(facts.billableEmployees, 'collaborateur', 'collaborateurs') : null, done: facts.billableEmployees > 0, href: '/employees', cta: 'Ajouter des collaborateurs', minutes: 3, blockedBy: null },
    { id: 'sending', title: 'Configurer l’envoi des e-mails', why: 'Les simulations partent de votre serveur d’e-mail : elles arrivent comme un vrai message. Si ce réglage dépend de votre service informatique, demandez-le dès le premier jour.', detail: sendingReady ? 'Serveur testé avec succès' : facts.smtpConfigured ? 'Configuré, pas encore testé' : null, done: sendingReady, href: '/settings/smtp', cta: facts.smtpConfigured ? 'Tester l’envoi' : 'Configurer l’envoi', minutes: 10, blockedBy: null },
    { id: 'domain', title: 'Valider votre domaine d’expéditeur', why: 'Il prouve que vous êtes bien propriétaire du domaine utilisé pour envoyer.', detail: facts.domainVerified ? 'Domaine validé' : null, done: facts.domainVerified, href: '/settings/organization/domains', cta: 'Valider le domaine', minutes: 5, blockedBy: null },
    { id: 'course', title: 'Assigner un premier cours', why: 'Commencez par la formation si vous préférez avancer sans simulation tout de suite.', detail: facts.trainingAssignments > 0 ? plural(facts.trainingAssignments, 'cours assigné', 'cours assignés') : null, done: facts.trainingAssignments > 0, href: '/formations', cta: 'Choisir un cours', minutes: 2, blockedBy: 'employees' },
    { id: 'preview', title: 'Voir ce que vivra un collaborateur', why: 'Un aperçu de la page affichée après un clic : aucun message n’est envoyé à personne.', detail: null, done: null, href: '/learning-preview', cta: 'Ouvrir l’aperçu', minutes: 3, blockedBy: null },
    { id: 'campaign', title: 'Lancer une première simulation', why: 'La mesure commence ici : qui ouvre, clique, signale.', detail: facts.campaignsLaunched > 0 ? plural(facts.campaignsLaunched, 'campagne lancée', 'campagnes lancées') : null, done: facts.campaignsLaunched > 0, href: '/campaigns/new', cta: 'Créer une campagne', minutes: 5, blockedBy: facts.billableEmployees > 0 ? (sendingReady ? null : 'sending') : 'employees' },
    { id: 'results', title: 'Lire les premiers résultats', why: 'Les résultats apparaissent à mesure que les personnes réagissent ; la page affichée après un clic fait déjà le travail de formation.', detail: facts.recipientsWithActivity > 0 ? plural(facts.recipientsWithActivity, 'réaction enregistrée', 'réactions enregistrées') : null, done: facts.recipientsWithActivity > 0, href: '/reports', cta: 'Voir les résultats', minutes: 5, blockedBy: 'campaign' },
  ];
  const tracked = steps.filter((s) => s.done !== null);
  const done = tracked.filter((s) => s.done).length;
  const next = steps.find((s) => s.done === false && (s.blockedBy === null || steps.find((o) => o.id === s.blockedBy)?.done !== false));
  return { steps, done, total: tracked.length, percent: Math.round((done / tracked.length) * 100), nextStepId: next?.id ?? steps.find((s) => s.done === false)?.id ?? null, sendingReady };
}
