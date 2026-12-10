import { SENTINEL_AVAILABILITY } from '../../../lib/commercial/catalog';

/**
 * Copy of the partner page. Every capability named here exists in the product (api/src/portfolio, api/src/partner,
 * docs/architecture/multi-tenancy.md); what is not public (resale terms, wholesale billing, volume grid) is said to be
 * defined with the Humely team, never invented. The partner offer is not published: activation is cabinet by cabinet.
 */

export const SECTIONS = [
  { id: 'pourquoi', label: 'Pourquoi' },
  { id: 'multi-clients', label: 'Multi-clients' },
  { id: 'isolation', label: 'Isolation' },
  { id: 'marque', label: 'Votre marque' },
  { id: 'rapports', label: 'Rapports' },
  { id: 'produits', label: 'Les produits' },
  { id: 'fonctionnement', label: 'Fonctionnement' },
  { id: 'faq', label: 'Questions' },
];

export const CONTACT_HREF = '/contact?sujet=partenaire';

export const HERO_FACTS = ['Une organisation par client', 'Un rapport consolidé du portefeuille', 'Votre nom et votre logo chez vos clients'];

/** What a provider already sells, and what Humely adds next to it. */
export const TODAY = ['Gestion du parc informatique', 'Administration Microsoft 365', 'Support et services managés', 'Sécurisation des infrastructures', 'Conseil et accompagnement cybersécurité'];
export const ADDS = [
  { name: 'Simulation', verb: 'Repérer', text: 'Des campagnes de phishing pour observer les réflexes', dot: 'bg-rose-500' },
  { name: 'Sensibilisation', verb: 'Renforcer', text: 'Des formations assignées au bon moment', dot: 'bg-sky-500' },
  { name: 'Risque humain', verb: 'Piloter', text: 'Des indicateurs et des actions prioritaires', dot: 'bg-amber-500' },
  { name: 'Sentinel', verb: 'Vérifier', text: 'Des contrôles des comptes Microsoft 365 et Active Directory', dot: 'bg-cyan-500' },
];

/** The service that lasts: one cycle a provider can run with each client, month after month. */
export const CYCLE = [
  { verb: 'Simuler', text: 'Une campagne révèle les comportements à risque.' },
  { verb: 'Former', text: 'La formation adaptée est assignée, les retardataires relancés.' },
  { verb: 'Mesurer', text: 'Le risque humain du client évolue, groupe par groupe.' },
  { verb: 'Agir', text: 'Les actions prioritaires préparent le prochain échange.' },
];

/** The cabinet's tools, each one a real screen of the portfolio console. */
export const CONSOLE = [
  { title: 'Les clients, triés par priorité', text: 'Ce qui demande votre attention d’abord : risque en hausse, essai qui se termine, paiement en retard. Chaque ligne donne l’abonnement, le risque et l’équipe du client.' },
  { title: 'Un clic pour entrer chez un client', text: 'Le même compte ouvre chaque organisation, sans autre identifiant. Votre rôle est propre à chaque client.' },
  { title: 'Votre équipe, client par client', text: 'Qui intervient chez qui, avec quel rôle. Le départ d’un collaborateur du cabinet se traite en une fois.' },
  { title: 'Créer une fois, pousser une copie', text: 'Un scénario, un modèle d’e-mail, une page ou une formation écrits dans votre cabinet, copiés chez les clients choisis.' },
  { title: 'Agir sur plusieurs clients', text: 'Inviter, changer un état, appliquer un réglage ou votre marque : un aperçu d’abord, puis une trace par organisation.' },
  { title: 'Des alertes sur votre portefeuille', text: 'Des règles sur le risque, les clics, les formations, les paiements ou l’inactivité, et un résumé quotidien par e-mail si vous le souhaitez.' },
];

/** Isolation, as the architecture does it (docs/architecture/multi-tenancy.md). */
export const ISOLATION_FACTS = [
  { title: 'Une organisation par client', text: 'Chaque client a son propre espace Humely : ses collaborateurs, ses campagnes, ses formations, ses résultats.' },
  { title: 'Décidé par le serveur, à chaque requête', text: 'L’organisation consultée est déterminée côté serveur à partir de la session, jamais par le navigateur. Les droits sont relus à chaque requête.' },
  { title: 'Votre rôle, client par client', text: 'Être propriétaire chez un client ne donne aucun droit chez un autre. Un collaborateur du cabinet ne voit que les clients où il a été ajouté.' },
  { title: 'La confidentialité de chaque client respectée', text: 'Le rapport consolidé applique le seuil de confidentialité de chaque client, et chaque export est inscrit dans l’historique du client.' },
  { title: 'Des copies, jamais un partage', text: 'Ce que vous poussez depuis votre cabinet est copié chez chaque client : modifier une copie ne touche pas les autres.' },
];
export const ISOLATION_LIMIT = 'Une seule base de données, isolée logiquement par organisation et vérifiée côté serveur : ce n’est pas une base distincte par client. Le schéma ci-contre illustre le principe ; il ne constitue pas une preuve technique.';

/** Demonstration organisations of the explorer: the same names and figures as the captures (fictitious). */
export const DEMO_CLIENTS = [
  { id: 'lefort', name: 'Atelier Lefort', people: 18, score: 34, level: 'Faible', trend: 'en baisse : −7 pts en 30 j', branded: true },
  { id: 'tilleuls', name: 'Clinique des Tilleuls', people: 42, score: 58, level: 'Modéré', trend: 'en hausse : +6 pts en 30 j', branded: true },
  { id: 'carel', name: 'Transports Carel', people: 27, score: 66, level: 'Élevé', trend: 'stable', branded: true },
  { id: 'morel', name: 'Étude Morel', people: 12, score: 28, level: 'Faible', trend: 'en baisse : −4 pts en 30 j', branded: true },
  { id: 'valmont', name: 'Mairie de Valmont', people: 35, score: 47, level: 'Modéré', trend: 'en baisse : −5 pts en 30 j', branded: true },
  { id: 'aubry', name: 'Brasserie Aubry', people: 9, score: null, level: null, trend: 'pas encore mesuré', branded: false },
];

/** Where the cabinet's brand appears (api/src/portfolio/brand-rules.ts BRAND_SURFACES), and where it never does. */
export const BRAND_SHOWS = [
  { where: 'Les pages des collaborateurs', what: 'Mon espace, formations, Cyber League, page après un clic : le nom et le logo du cabinet.' },
  { where: 'Les e-mails envoyés au nom du client', what: 'Invitations, rappels, résumés : le nom d’expéditeur du cabinet, avec l’adresse d’envoi du client.' },
  { where: 'Les PDF', what: 'Rapports et certificats : le nom et le logo du cabinet.' },
];
export const BRAND_NOT = [
  'Jamais sur les simulations de phishing : elles gardent l’expéditeur de leur scénario.',
  'Seul le nom d’expéditeur change : l’adresse reste celle du serveur de messagerie du client.',
  'Ni les couleurs, ni le domaine, ni la console d’administration ne sont personnalisés.',
];

/** What the consolidated view helps a provider do. */
export const REPORT_USES = [
  { title: 'Suivre vos prestations', text: 'Le risque, les clics, les signalements et les formations de chaque client, sur un même périmètre.' },
  { title: 'Préparer vos rendez-vous', text: 'Les clients à accompagner en priorité, et pourquoi : risque élevé ou en dégradation.' },
  { title: 'Montrer les progrès', text: 'Un rapport en PDF sur le périmètre choisi, et un lien en lecture seule pour la direction d’un client, sans compte, qui expire.' },
  { title: 'Rester honnête sur les chiffres', text: 'Un client trop peu mesuré apparaît « sans chiffre exploitable », jamais avec un faux zéro.' },
];

export const PRODUCTS = [
  {
    id: 'simulation', name: 'Humely Simulation', verb: 'Repérer', tone: 'rose', href: '/produits/simulation',
    message: 'Identifiez les comportements à risque chez vos clients.',
    points: ['Scénarios prêts à l’emploi et création personnalisée', 'Campagnes planifiées ou automatisées', 'Analyse des comportements, campagne par campagne', 'Une explication pédagogique juste après un clic'],
    service: 'Une campagne trimestrielle chez chaque client, et son compte rendu.',
    asset: 'sim-report' as const, title: 'Humely · Rapport de campagne',
  },
  {
    id: 'sensibilisation', name: 'Humely Sensibilisation', verb: 'Renforcer', tone: 'sky', href: '/produits/sensibilisation',
    message: 'Transformez les constats en actions pédagogiques.',
    points: ['Bibliothèque de formations et quiz', 'Studio de création et formats interactifs', 'Assignations, programmes automatiques et relances', 'Suivi des résultats et certificats'],
    service: 'Un parcours de formation adapté à chaque client, suivi pour lui.',
    asset: 'sen-studio' as const, title: 'Humely · Course Studio',
  },
  {
    id: 'risque', name: 'Humely Risque humain', verb: 'Piloter', tone: 'amber', href: '/produits/risques-humains',
    message: 'Donnez à vos clients une vision concrète de leurs progrès.',
    points: ['Indicateurs et évolution dans le temps', 'Actions prioritaires, chacune avec sa raison', 'Comparaison entre groupes', 'Rapport direction ; accompagnement individuel réservé aux personnes habilitées'],
    service: 'Un point de pilotage régulier avec la direction de chaque client.',
    asset: 'rh-actions' as const, title: 'Humely · Actions prioritaires',
  },
];
export const SENTINEL = {
  name: 'Humely Sentinel', verb: 'Vérifier', href: '/produits/sentinel',
  message: 'Complétez votre accompagnement par une vision de la sécurité des comptes.',
  points: ['Microsoft 365 et Active Directory', 'Plus de vingt-cinq contrôles, en lecture seule', 'Constats, preuves et recommandations', 'Comptes privilégiés, exports CSV'],
  availability: `Offres Pro et Entreprise du client : ${SENTINEL_AVAILABILITY.toLowerCase()}.`,
};

export const PROFILES = [
  { name: 'MSP et prestataires informatiques', need: 'Ajouter la sensibilisation et le pilotage du risque humain à vos services managés.' },
  { name: 'MSSP et sociétés de cybersécurité', need: 'Compléter vos prestations de sécurité par l’accompagnement des comportements.' },
  { name: 'ESN', need: 'Intégrer une brique de risque humain à vos offres d’accompagnement informatique.' },
  { name: 'Cabinets de conseil', need: 'Suivre, pour chaque client, les actions de sensibilisation et leurs effets.' },
  { name: 'Consultants indépendants', need: 'Un outil professionnel pour accompagner plusieurs organisations seul.' },
];

/** "Concretely, what does Humely bring to my business?" */
export const VALUE = [
  { title: 'Enrichir votre catalogue', text: 'Quatre briques autour du risque humain et de la sécurité des comptes.' },
  { title: 'Structurer vos prestations', text: 'Simulation, formation et pilotage réunis sur une même plateforme.' },
  { title: 'Suivre plusieurs clients', text: 'Une organisation par client et une vue consolidée de votre portefeuille.' },
  { title: 'Valoriser votre accompagnement', text: 'Des rapports et des chiffres à présenter à chaque client.' },
  { title: 'Porter votre identité', text: 'Votre nom et votre logo sur les pages, les e-mails et les PDF de vos clients.' },
  { title: 'Relier vos outils', text: 'Une API partenaire et des webhooks signés pour votre outil de gestion.' },
];

export const STEPS = [
  { n: '01', title: 'Prendre contact', text: 'Vous présentez votre activité, vos clients et votre projet à l’équipe Humely.' },
  { n: '02', title: 'Définir le partenariat', text: 'Ensemble, nous précisons le fonctionnement et les modalités adaptés à votre cabinet.' },
  { n: '03', title: 'Activer votre espace', text: 'L’équipe Humely active l’accès multi-organisations de votre cabinet. Vous créez ensuite vos clients, invitez votre équipe et appliquez votre marque.' },
];

/** Commercial terms, told as they are: what is known, what is defined with each partner. */
export const TERMS_KNOWN = [
  'Chaque client est une organisation Humely, avec son offre (Essentiel, Pro ou Entreprise) et son abonnement.',
  'Les offres et leurs prix publics sont ceux de la page Tarifs.',
  'L’accès multi-organisations est activé cabinet par cabinet, par l’équipe Humely.',
];
export const TERMS_DEFINED = [
  'Les conditions de revente et de volume',
  'Une éventuelle facturation regroupée au cabinet',
  'L’accompagnement à la mise en place',
];

export const FAQ = [
  { q: 'À qui s’adresse l’offre partenaires ?', a: 'Aux MSP, MSSP, ESN, sociétés de services informatiques, cabinets de conseil, consultants indépendants et revendeurs qui accompagnent plusieurs organisations et veulent leur proposer la simulation de phishing, la sensibilisation et le pilotage du risque humain.' },
  { q: 'Comment devenir partenaire Humely ?', a: 'Prenez contact avec l’équipe Humely depuis le formulaire de contact, en choisissant « Je suis un cabinet, un revendeur ou un prestataire ». Vous pouvez aussi créer votre espace : il ouvre la conversation, pas un abonnement automatique.' },
  { q: 'Comment se déroule l’activation ?', a: 'L’équipe Humely échange avec vous sur votre activité et votre projet, puis active l’accès multi-organisations de votre cabinet. Il n’y a pas d’activation automatique en libre-service aujourd’hui, et aucun délai n’est promis à l’avance.' },
  { q: 'Puis-je gérer plusieurs organisations clientes ?', a: 'Oui. Une fois l’accès activé, vous créez vos organisations clientes et les retrouvez dans « Mes organisations » : une liste triée par priorité, d’où vous ouvrez l’espace de chaque client avec le même compte.' },
  { q: 'Chaque client possède-t-il son propre environnement ?', a: 'Oui. Chaque client est une organisation Humely complète, avec ses collaborateurs, ses campagnes, ses formations, ses résultats et ses propres membres.' },
  { q: 'Les données de mes clients sont-elles isolées ?', a: 'Oui, logiquement : chaque donnée appartient à une organisation, et l’organisation consultée est déterminée côté serveur à chaque requête, jamais par le navigateur. Vos droits sont relus à chaque requête, client par client. Les données sont dans une base commune, isolée par organisation : ce n’est pas une base séparée par client.' },
  { q: 'Puis-je personnaliser le nom et le logo ?', a: 'Oui. Le nom et le logo du cabinet s’affichent sur les pages des collaborateurs et sur les PDF de vos clients, et les e-mails envoyés au nom du client partent sous votre nom d’expéditeur. Les simulations de phishing gardent l’expéditeur de leur scénario, et l’adresse d’envoi reste celle du client.' },
  { q: 'Puis-je obtenir un rapport consolidé ?', a: 'Oui : le rapport consolidé réunit le risque humain, les clics, les signalements et les formations de vos clients sur un même périmètre, en ligne, en CSV ou en PDF, avec un résumé mensuel par e-mail si vous l’activez. Il respecte le seuil de confidentialité de chaque client.' },
  { q: 'Puis-je proposer les quatre produits à mes clients ?', a: `Oui, selon l’offre de chaque client : Simulation, Sensibilisation et le score de Risque humain sont dans toutes les offres, le détail du risque dès Pro. Humely Sentinel est prévu dans Pro et Entreprise (${SENTINEL_AVAILABILITY.toLowerCase()}).` },
  { q: 'Comment fonctionne la facturation ?', a: 'Aujourd’hui, chaque organisation cliente a son propre abonnement, géré depuis son espace, aux prix de la page Tarifs. Une facturation regroupée au cabinet et des conditions de revente se définissent avec l’équipe Humely, partenaire par partenaire.' },
  { q: 'Quelles sont les modalités commerciales ?', a: 'Il n’existe pas de grille partenaire publique. Les conditions de revente, de volume et d’accompagnement sont précisées avec l’équipe Humely lors de la mise en place du partenariat.' },
  { q: 'Puis-je devenir partenaire si je suis indépendant ?', a: 'Oui. L’offre s’adresse aussi aux consultants indépendants qui accompagnent plusieurs organisations ; parlez-en à l’équipe Humely.' },
  { q: 'Qui accompagne la mise en place ?', a: 'L’équipe Humely, qui active votre cabinet et échange avec vous sur le fonctionnement du partenariat.' },
  { q: 'Comment présenter Humely à mes clients ?', a: 'Les pages produits et la page Tarifs décrivent chaque brique et chaque offre. Pour un client, vous pouvez aussi partager un lien en lecture seule vers ses résultats, sans compte, valable le temps que vous choisissez et révocable.' },
  { q: 'Puis-je demander une démonstration ?', a: 'Oui : écrivez à l’équipe Humely depuis le formulaire de contact. Vous pouvez aussi essayer Humely 14 jours, sans carte bancaire, sur votre propre organisation.' },
];
