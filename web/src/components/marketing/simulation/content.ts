import type { AssetKey } from '../../../lib/marketing-assets';

/**
 * Copy of the Humely Simulation page. Every statement is checked against the application: the campaign wizard
 * (4 steps; send now, schedule, or keep as draft; optional training offered to those who click; PDF report e-mailed at
 * the end of the 7-day observation period), the scenario library (21 published models today, hence « une vingtaine »),
 * the e-mail and page creators (AI draft to review, visual blocks, HTML), the campaign report (behaviours, thresholds,
 * groups, comparison, PDF/CSV/share link) and the automations (Pro only, server-side `programs.automation`).
 */

export const REASSURANCE = ['Une vingtaine de modèles prêts à l’emploi', 'Essai de 14 jours sans carte bancaire', 'Aucun compte pour vos collaborateurs'];

/** The campaign, step by step. `asset` is a real capture; `mail` is the illustrative inbox (the message lands in the collaborator's own mailbox). */
export const PROCESS: { index: string; title: string; text: string; asset?: AssetKey; mail?: true; label: string }[] = [
  { index: '01', title: 'Créer la campagne', label: 'Nouvelle campagne', asset: 'sim-wizard', text: 'Quatre étapes : le message, les destinataires, l’envoi, la vérification. Lancez tout de suite, programmez une date, ou gardez-la en brouillon.' },
  { index: '02', title: 'Choisir un scénario', label: 'Choisir un scénario', asset: 'sim-picker', text: 'L’e-mail, la page affichée après le clic et le parcours pédagogique sont déjà prêts. Prévisualisez sans rien envoyer, ou partez de vos propres modèles.' },
  { index: '03', title: 'Le message arrive', label: 'Messagerie du collaborateur · illustration', mail: true, text: 'Vos collaborateurs le reçoivent dans leur messagerie habituelle, comme n’importe quel autre e-mail. Rien ne leur signale qu’il s’agit d’un exercice.' },
  { index: '04', title: 'Le clic devient une leçon', label: 'Juste après le clic', asset: 'post-simulation', text: 'Celui qui clique arrive sur une page qui lui montre ce qu’il fallait repérer, indice par indice, sur le message même qu’il a reçu.' },
  { index: '05', title: 'Vous voyez ce que chacun a fait', label: 'Rapport · comportements', asset: 'sim-behaviours', text: 'Signalé avant tout clic, aucune action, clic, identifiants saisis. Chaque personne est comptée une fois, selon son action la plus significative.' },
  { index: '06', title: 'Vous savez quoi faire ensuite', label: 'Rapport · synthèse', asset: 'sim-report', text: 'Le rapport relève ce qui fonctionne, ce qui demande de l’attention et l’action à mener en premier. Il peut partir en PDF à la fin de la période d’observation.' },
];

export const CONTEXTS = ['Microsoft 365', 'Finance et factures', 'Ressources humaines', 'IT et sécurité', 'Livraison', 'Visioconférence', 'Partage de documents', 'Signature électronique', 'Outils métier'];

export const CREATE_MODES = [
  { title: 'Avec l’IA', text: 'Décrivez la situation en quelques mots. L’IA rédige un brouillon, que vous relisez et ajustez.' },
  { title: 'Page blanche', text: 'Composez le message bloc par bloc dans l’éditeur visuel, et voyez le rendu sur ordinateur et sur mobile.' },
  { title: 'Code HTML', text: 'Collez ou écrivez votre propre HTML, pour reproduire exactement un format interne.' },
];

export const STUDIO_PINS = [
  { n: 1, x: 22, y: 24.5, title: 'Des blocs prêts à poser', text: 'Titres, textes, boutons, encadrés d’alerte, cartes de document.' },
  { n: 2, x: 55.5, y: 8.8, title: 'Ordinateur ou mobile', text: 'Le rendu se vérifie dans les deux formats avant l’envoi.' },
  { n: 3, x: 28, y: 29.5, title: 'Le message, tel qu’il sera reçu', text: 'Vous modifiez directement le contenu, variables comprises.' },
];

/** Pins on the guided investigation (hero-indices): the four parts of each clue. */
export const LESSON_PINS = [
  { n: 1, x: 47, y: 36.4, title: 'Où regarder', text: 'L’endroit précis du message.' },
  { n: 2, x: 47, y: 47.5, title: 'Pourquoi c’est suspect', text: 'Ce qui aurait dû alerter.' },
  { n: 3, x: 47, y: 62, title: 'Le risque', text: 'Ce qu’un vrai attaquant en aurait fait.' },
  { n: 4, x: 47, y: 76.4, title: 'Le bon réflexe', text: 'Ce qu’il fallait faire, pour la prochaine fois.' },
];

export const REPORT_POINTS = [
  { title: 'Ce que chacun a fait', text: 'Signalé, aucune action, clic, identifiants saisis : un comportement par personne.' },
  { title: 'Des repères', text: 'Chaque taux est comparé à un seuil de vigilance, et le rapport dit ce qui le dépasse.' },
  { title: 'Des équipes comparables', text: 'Les résultats par groupe, et la comparaison d’une campagne à l’autre.' },
  { title: 'À partager', text: 'Rapport PDF, export CSV et lien de partage pour votre direction.' },
];

export const PRINCIPLES = [
  'Chaque clic mène à une explication, jamais à une sanction.',
  'Les collaborateurs ne voient pas l’historique de leurs clics.',
  'Un groupe n’apparaît qu’au-delà d’un seuil de personnes.',
  'Les données de chaque organisation restent séparées.',
  'Les actions sensibles sont journalisées.',
];

export const PROFILES = [
  { who: 'DSI et RSSI', text: 'Savoir où se trouvent les comportements à risque et structurer une démarche suivie dans le temps.' },
  { who: 'Responsables sécurité', text: 'Préparer les campagnes en quelques minutes, lire les résultats et ajuster les scénarios.' },
  { who: 'RH et formation', text: 'Inscrire les simulations dans un parcours pédagogique, sans culpabiliser personne.' },
  { who: 'Direction', text: 'Voir la vigilance de l’organisation évoluer, avec des rapports lisibles.' },
];

export const SIBLINGS = [
  { verb: 'Renforcer', name: 'Humely Sensibilisation', text: 'Des formations courtes, assignées à ceux qui en ont besoin.', href: '/produits/sensibilisation', accent: '#0369a1' },
  { verb: 'Piloter', name: 'Humely Risque humain', text: 'Les comportements de vos équipes, suivis dans le temps.', href: '/produits/risques-humains', accent: '#b45309' },
  { verb: 'Vérifier', name: 'Humely Sentinel', text: 'La sécurité des comptes Microsoft 365 et Active Directory. Disponible à la commercialisation.', href: '/produits/sentinel', accent: '#0e7490' },
];

/* Verified answers: campaign wizard, FAQ of the homepage (30 minutes, trial rules), report and automation pages. */
export const FAQ = [
  { q: 'Comment se déroule une simulation de phishing avec Humely ?', a: 'Vous choisissez un scénario et les destinataires, puis vous lancez la campagne ou programmez son envoi. Vos collaborateurs reçoivent un faux message réaliste. Ceux qui cliquent voient aussitôt ce qu’il fallait repérer, et le rapport rassemble les réactions observées pendant la période d’observation, 7 jours par défaut.' },
  { q: 'Combien de temps faut-il pour lancer une première campagne ?', a: 'Comptez une trentaine de minutes, surtout pour configurer le serveur d’envoi des e-mails. Les modèles fournissent déjà le message, la page affichée après le clic et le parcours pédagogique.' },
  { q: 'Peut-on créer ses propres scénarios ?', a: 'Oui. Vous créez l’e-mail et la page de simulation avec l’IA, qui propose un brouillon à relire, dans l’éditeur visuel bloc par bloc, ou en HTML. Vous pouvez aussi dupliquer un modèle Humely pour l’adapter.' },
  { q: 'Que voit un collaborateur lorsqu’il clique ?', a: 'Une page qui lui explique qu’il s’agissait d’un exercice et lui montre, sur le message qu’il a reçu, les indices qu’il fallait repérer et le bon réflexe à adopter. Vous pouvez aussi lui proposer une formation courte.' },
  { q: 'Les collaborateurs sont-ils sanctionnés ou mis en avant ?', a: 'Non. Le clic mène à une explication, jamais à un reproche. Les collaborateurs ne voient pas l’historique de leurs clics, et les résultats d’un groupe ne s’affichent qu’au-delà d’un seuil de personnes.' },
  { q: 'Peut-on programmer des campagnes récurrentes ?', a: 'Chaque campagne peut être programmée à une date précise. Avec l’offre Pro, une automatisation prépare une campagne à chaque cycle, de chaque semaine à chaque trimestre, choisit le scénario et la difficulté selon vos résultats, et peut attendre votre accord avant l’envoi.' },
  { q: 'Quels indicateurs sont disponibles ?', a: 'Pour chaque campagne : ce que chacun a fait (signalement, aucune action, clic, saisie d’identifiants), les taux comparés à des seuils de vigilance, un score de sensibilisation, les résultats par groupe et la comparaison entre campagnes. Exports en PDF et en CSV.' },
  { q: 'Que comprend l’essai gratuit ?', a: 'Quatorze jours, tout le produit, sans carte bancaire. Pendant l’essai, une campagne compte au plus 50 destinataires.' },
  { q: 'Faut-il utiliser les autres produits Humely ?', a: 'Non. Humely Simulation s’utilise seul. Les formations de Humely Sensibilisation et le suivi de Humely Risque humain prolongent naturellement ce que les simulations révèlent.' },
];
