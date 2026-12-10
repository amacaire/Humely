import { ANNUAL_MONTHS_OFFERED } from '../../../lib/pricing';
import { SENTINEL_AVAILABILITY } from '../../../lib/commercial/catalog';

/**
 * Copy of the homepage. Every claim is checked against what the product does today and against which plan includes it
 * (lib/commercial/catalog.ts PLAN_ENTITLEMENTS; automation, Course Studio, Cyber League and the risk detail are Pro).
 * Sentinel is not sold yet: it always carries SENTINEL_AVAILABILITY. Wording rules: docs/commercial/REGISTRE_AFFIRMATIONS_HUMELY.md.
 */

export type ProductKey = 'simulation' | 'sensibilisation' | 'risque-humain' | 'sentinel';

/** The four chapters, in the order of the loop. `accent` is the product colour already used across the site and the app menus. */
export const CHAPTERS: { id: ProductKey; index: string; verb: string; name: string; line: string; href: string; accent: string; status?: string }[] = [
  { id: 'simulation', index: '01', verb: 'Repérer', name: 'Simulation', line: 'Voir comment vos équipes réagissent à une attaque crédible.', href: '/produits/simulation', accent: '#e11d48' },
  { id: 'sensibilisation', index: '02', verb: 'Renforcer', name: 'Sensibilisation', line: 'Former chacun sur ce qui lui a échappé, en quelques minutes.', href: '/produits/sensibilisation', accent: '#0369a1' },
  { id: 'risque-humain', index: '03', verb: 'Piloter', name: 'Risque humain', line: 'Savoir où agir en premier, et si vos actions portent leurs fruits.', href: '/produits/risques-humains', accent: '#b45309' },
  { id: 'sentinel', index: '04', verb: 'Vérifier', name: 'Sentinel', line: 'Repérer les comptes Microsoft 365 et Active Directory les plus exposés.', href: '/produits/sentinel', accent: '#0e7490', status: SENTINEL_AVAILABILITY },
];

/** Shown under the hero's calls to action: the three facts that remove the first objections. All verified (registre §5). */
export const REASSURANCE = ['14 jours d’essai sans carte bancaire', 'Tout le produit pendant l’essai', 'Aucun compte à créer pour vos collaborateurs'];

/** The loop, in the order the circuit runs. The fifth entry is the return to Repérer, told as its own moment. */
export const LOOP_STEPS = [
  { key: 'reperer', index: '01', title: 'Repérer', text: 'Savoir où sont les fragilités, comportement par comportement.' },
  { key: 'simuler', index: '02', title: 'Simuler', text: 'Envoyer de faux messages crédibles, au rythme que vous choisissez.' },
  { key: 'renforcer', index: '03', title: 'Renforcer', text: 'Former chacun sur ce qui lui a échappé, en quelques minutes.' },
  { key: 'ancrer', index: '04', title: 'Ancrer', text: 'Revenir sur les bons gestes jusqu’à ce qu’ils deviennent naturels.' },
  { key: 'retour', index: '↺', title: 'Puis tout recommence', text: 'La simulation suivante part de là où en sont vos équipes, pas de zéro.' },
];

export const SIMULATION_FEATURES = [
  { title: 'Une première campagne sans rien rédiger', text: 'Chaque modèle contient l’e-mail, la page piégée, les indices à repérer et le quiz. Vous le prévisualisez sans rien envoyer.', stat: 20, statLabel: 'modèles' },
  { title: 'Des scénarios à votre image', text: 'Un éditeur visuel pour l’e-mail et la page de destination. Décrivez votre idée en quelques mots et l’IA propose un premier brouillon.' },
  { title: 'Un entraînement qui ne s’arrête pas', text: 'Planifiez vos campagnes. Avec Pro, Humely choisit lui-même le scénario et la difficulté selon vos résultats, et peut attendre votre accord avant chaque envoi.' },
  { title: 'Des résultats qui disent quoi faire', text: 'Clics, identifiants saisis et signalements sont comparés à un repère, et les points de vigilance sont listés.' },
];

export const SIMULATION_PINS = [
  { n: 1, title: 'Le message tel qu’il a été reçu', text: 'La personne revoit l’expéditeur et l’objet qu’elle avait sous les yeux.', x: 41, y: 31 },
  { n: 2, title: 'Les indices, un par un', text: 'Chacun est nommé, avec l’endroit où regarder et le bon réflexe pour la prochaine fois.', x: 41, y: 57 },
  { n: 3, title: 'Aucun reproche', text: 'La page explique au lieu de sanctionner, au moment précis où l’attention est là.', x: 29, y: 37.5 },
];

export const FORMATS = ['Diaporamas', 'Quiz', 'E-mails interactifs', 'Enquête dans une messagerie simulée', 'Jeu d’association', 'Simulateur de mot de passe'];

export const TRAINING_FLOW = [
  { title: 'Assigner', text: 'À une personne, à un groupe ou à toute l’organisation.' },
  { title: 'Automatiser', text: 'Avec Pro, un programme assigne la bonne formation à intervalle régulier, selon les résultats de chacun.' },
  { title: 'Relancer', text: 'Vous voyez qui n’a pas terminé. Avec Pro, les relances partent seules.' },
  { title: 'Suivre', text: 'Qui a terminé, qui n’a pas commencé, et avec quelle note.' },
  { title: 'Attester', text: 'Chaque formation réussie donne à la personne un certificat PDF.' },
];

export const TRAINING_BENEFITS = [
  { title: 'Aucun compte à créer', text: 'Un lien personnel suffit pour ouvrir son espace et ses formations.' },
  { title: 'Une raison de revenir', text: 'Points d’expérience, badges et défis. Avec Pro, la Cyber League ajoute un classement auquel chacun choisit de participer.' },
  { title: 'Des messages à votre image', text: 'Vous personnalisez l’expéditeur, l’objet et le contenu des invitations et des rappels.' },
];

export const RISK_FEATURES = [
  { label: '30 j · 90 j · 180 j · 1 an', title: 'Une tendance, pas une photo', text: 'La maturité de l’organisation et de chaque équipe, comparée sur la période de votre choix.' },
  { label: 'Par ordre de priorité', title: 'Une action à la fois', text: 'Quoi faire, pour combien de personnes, avec le constat chiffré qui le justifie.' },
  { label: 'Personnes habilitées', title: 'Un accompagnement individuel', text: 'Le comportement à travailler et les progrès de chacun, visibles des seules personnes habilitées, sous journal d’audit.' },
  { label: 'Entre équipes', title: 'Des équipes comparables', text: 'Vous comparez vos équipes sans qu’aucune personne soit identifiable.' },
];

export const RISK_BENEFITS = [
  'Votre direction lit trois niveaux, solide, à pratiquer, à renforcer, plutôt qu’un score abstrait.',
  'Chaque recommandation s’appuie sur les données qui la justifient.',
  'Humely n’annonce un progrès que si les mesures avant et après sont assez fiables pour le dire.',
];

export const SENTINEL_GUARANTEES = [
  { title: 'Aucune modification', text: 'Sentinel n’écrit rien dans votre environnement.' },
  { title: 'Aucun mot de passe lu', text: 'Il observe la configuration, jamais les secrets.' },
  { title: 'Aucune correction automatique', text: 'Chaque changement reste votre décision.' },
  { title: 'Le non-vérifiable, signalé', text: 'Sans droit d’accès, licence ou donnée suffisante, un contrôle est affiché « non vérifiable » plutôt que réussi.' },
];

export const SENTINEL_CONTROLS = ['Double authentification', 'Comptes privilégiés', 'Comptes inactifs', 'Réglages à risque d’Active Directory', 'Cohérence entre le cloud et le local'];

export const SENTINEL_SECTIONS = [
  { title: 'Constats', text: 'Ce que chaque contrôle a observé, avec sa preuve, filtrable par gravité et exportable en CSV.' },
  { title: 'Recommandations', text: 'Les corrections à mener, dans l’ordre, à partir des constats ouverts.' },
  { title: 'Comptes privilégiés', text: 'Les comptes qui détiennent un rôle sensible ou appartiennent à un groupe sensible.' },
  { title: 'Corrélations', text: 'Les comptes cloud et locaux qui appartiennent à la même personne.' },
];

export const COMMITMENTS = [
  { title: 'Sans compte.', text: 'Chaque collaborateur reçoit un lien personnel vers son espace. Aucun mot de passe de plus à retenir.' },
  { title: 'Sans reproche.', text: 'Un clic mène à une explication, jamais à une sanction. Les collaborateurs ne voient pas l’historique de leurs clics.' },
  { title: 'Sans palmarès imposé.', text: 'Le suivi du risque ne classe personne et n’affiche un groupe qu’au-delà d’un seuil de personnes. La Cyber League repose sur le volontariat.' },
];

/** What Humely brings to each framework and what it does not cover: condensed from the /conformite/* pages, which hold the article references. */
export const COMPLIANCE = [
  {
    id: 'nis2', name: 'NIS2', href: '/conformite/nis2',
    context: 'Directive européenne, transposition française en cours',
    brings: [
      'La formation régulière de la direction et des salariés (article 20).',
      'La cyberhygiène au quotidien, par des cours, des simulations et une explication après chaque clic (article 21).',
      'Une mesure de l’efficacité de la sensibilisation, avec sa tendance et la comparaison avant et après formation.',
    ],
    not: ['L’analyse des risques et les politiques de sécurité', 'La continuité d’activité et la gestion de crise', 'La notification des incidents à l’ANSSI ou au CSIRT'],
  },
  {
    id: 'rgpd', name: 'RGPD', href: '/conformite/rgpd',
    context: 'Règlement européen, applicable à tout organisme qui traite des données personnelles',
    brings: [
      'Des traces datées de la formation dispensée, pour pouvoir la démontrer (articles 5 et 24).',
      'Le test régulier de la part humaine de la sécurité (article 32).',
      'Un outil pour organiser la sensibilisation du personnel et en exporter le suivi (article 39).',
    ],
    not: ['Le registre des traitements et les analyses d’impact', 'La gestion et la notification des violations', 'Les mesures techniques comme le chiffrement ou les sauvegardes'],
  },
  {
    id: 'iso', name: 'ISO 27001', href: '/conformite/iso-27001',
    context: 'Norme volontaire et certifiable, édition 2022',
    brings: [
      'La compétence et la sensibilisation des personnes (7.2, 7.3, A.6.3).',
      'Une mesure suivie dans le temps, du score de risque humain aux taux de clic et de signalement (9.1).',
      'Des chiffres pour la revue de direction et l’amélioration continue (9.3, 10).',
    ],
    not: ['La certification, prononcée par un organisme accrédité', 'L’analyse de risques et la déclaration d’applicabilité', 'L’audit interne et la revue de direction elles-mêmes'],
  },
] as const;

export const PARTNER_POINTS = [
  { title: 'Une organisation par client', text: 'Les données de chaque client restent strictement séparées de celles des autres.' },
  { title: 'Votre nom, votre logo', text: 'Ce sont eux que voient les collaborateurs de vos clients.' },
  { title: 'Un rapport pour tout le portefeuille', text: 'Une synthèse consolidée en CSV ou en PDF, prête à présenter.' },
  { title: 'Un démarrage accompagné', text: 'L’offre est activée cabinet par cabinet, avec l’équipe Humely.' },
];

/* Verified answers: signup form (no payment field), TRIAL_PERIOD_DAYS = 14, COMMERCIAL_RULES (50 recipients per campaign during the trial,
 * 30 days read-only afterwards, nothing deleted), in-app help (« une trentaine de minutes »), contact form (« en moins d'un jour ouvré »). */
export const FAQ = [
  { q: 'Faut-il une carte bancaire pour essayer Humely ?', a: 'Non. L’inscription ne demande aucun moyen de paiement. Vous disposez de 14 jours et de tout le produit, avec une limite de 50 destinataires par campagne.' },
  { q: 'Que se passe-t-il à la fin de l’essai ?', a: 'Rien n’est prélevé. Si vous ne souscrivez pas, vos données restent consultables pendant 30 jours, sans nouvel envoi, et rien n’est supprimé pendant ce délai.' },
  { q: 'Mes collaborateurs doivent-ils créer un compte ?', a: 'Non. Chacun accède à ses formations et à son espace personnel par un lien sécurisé reçu par e-mail, sans mot de passe à retenir.' },
  { q: 'Mes équipes vont-elles mal le vivre ?', a: 'Humely est pensé pour l’éviter. Après un clic, la personne arrive sur une page qui lui explique ce qu’il fallait repérer, jamais sur un reproche. Elle ne voit pas l’historique de ses clics, aucun classement ne lui est imposé et la Cyber League repose sur le volontariat.' },
  { q: 'Combien de temps faut-il pour lancer une première simulation ?', a: 'Comptez une trentaine de minutes, surtout pour configurer le serveur d’envoi des e-mails. Les modèles fournissent déjà le message, la page affichée après le clic, les indices et le quiz.' },
  { q: 'Faut-il utiliser les quatre produits ?', a: 'Non. Vous pouvez commencer par la simulation et la formation, puis suivre le risque humain en détail avec l’offre Pro. Sentinel s’y ajoutera dès sa commercialisation.' },
  { q: 'Quelle différence entre l’abonnement mensuel et l’abonnement annuel ?', a: `Le tarif par collaborateur est le même. À l’année, ${ANNUAL_MONTHS_OFFERED} mois sont offerts : vous réglez 10 mois, en une fois, pour 12 mois de service.` },
  { q: 'Dans quels cas demander un devis ?', a: 'Au-delà de 2 000 collaborateurs, pour des besoins particuliers ou pour gérer plusieurs entreprises en tant que prestataire. Nous répondons généralement en moins d’un jour ouvré.' },
];
