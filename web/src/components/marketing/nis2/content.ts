import type { AssetKey } from '../../../lib/marketing-assets';

/**
 * Copy of the NIS2 page. Two kinds of statements, never mixed:
 * - Regulation: Directive (UE) 2022/2555 (EUR-Lex), ANSSI / MesServicesCyber, Sénat and Assemblée nationale legislative
 *   files, read on 2026-12-06. Articles are paraphrased (« en substance »), never quoted as official wording.
 * - Humely: MAPPING_CONFORMITE_HUMELY.md (repository root) and the product itself. A row of the matrix must match a
 *   row of the mapping; « hors périmètre » is never softened.
 * Re-check STATUS_AS_OF and TIMELINE at each publication: the French law is not promulgated at that date.
 */

export const STATUS_AS_OF = '6 décembre 2026';

export const SECTIONS = [
  { id: 'comprendre', label: 'Comprendre NIS2' },
  { id: 'perimetre', label: 'Qui est concerné' },
  { id: 'facteur-humain', label: 'Facteur humain' },
  { id: 'produits', label: 'Les 4 leviers' },
  { id: 'matrice', label: 'Correspondances' },
  { id: 'demarche', label: 'La démarche' },
  { id: 'pilotage', label: 'Pilotage' },
  { id: 'limites', label: 'Limites' },
  { id: 'references', label: 'Références' },
  { id: 'faq', label: 'FAQ' },
];

/** The hero's margin notes: three articles where Humely has a real, stated contribution. */
export const HERO_NOTES = [
  { ref: 'Art. 21(2)(g)', title: 'Cyberhygiène et formation', product: 'Sensibilisation · Simulation' },
  { ref: 'Art. 21(2)(f)', title: 'Évaluer l’efficacité des mesures', product: 'Risque humain, pour le volet humain' },
  { ref: 'Art. 21(2)(j)', title: 'Authentification multifacteur', product: 'Sentinel, en lecture seule' },
];

export const HERO_VERBS = [
  { verb: 'Évaluer', text: 'les réactions face au phishing' },
  { verb: 'Renforcer', text: 'les réflexes de chacun' },
  { verb: 'Mesurer', text: 'l’évolution du risque humain' },
  { verb: 'Prioriser', text: 'les actions utiles' },
  { verb: 'Vérifier', text: 'certains risques liés aux comptes' },
];

/** What the directive asks, in three blocks (paraphrased). */
export const PILLARS = [
  { ref: 'Article 20', title: 'Une direction responsable', text: 'Les organes de direction approuvent les mesures de gestion des risques, en supervisent la mise en œuvre et suivent une formation. Les entités sont encouragées à former régulièrement leurs salariés.' },
  { ref: 'Article 21', title: 'Des mesures de gestion des risques', text: 'Des mesures techniques, opérationnelles et organisationnelles, proportionnées aux risques. La directive en liste dix domaines au minimum.' },
  { ref: 'Article 23', title: 'Une notification des incidents importants', text: 'Une alerte précoce dans les 24 heures, une notification dans les 72 heures, un rapport final dans le mois, auprès de l’autorité compétente.' },
];

/** Article 21(2), points (a) to (j), in substance. `humely` marks where the platform contributes at all. */
export const MEASURES: { letter: string; text: string; humely: boolean }[] = [
  { letter: 'a', text: 'Analyse des risques et sécurité des systèmes d’information', humely: true },
  { letter: 'b', text: 'Gestion des incidents', humely: true },
  { letter: 'c', text: 'Continuité des activités et gestion de crise', humely: false },
  { letter: 'd', text: 'Sécurité de la chaîne d’approvisionnement', humely: false },
  { letter: 'e', text: 'Sécurité de l’acquisition, du développement et de la maintenance, vulnérabilités', humely: false },
  { letter: 'f', text: 'Évaluation de l’efficacité des mesures', humely: true },
  { letter: 'g', text: 'Cyberhygiène de base et formation à la cybersécurité', humely: true },
  { letter: 'h', text: 'Cryptographie et chiffrement', humely: false },
  { letter: 'i', text: 'Sécurité des ressources humaines, contrôle d’accès, gestion des actifs', humely: true },
  { letter: 'j', text: 'Authentification multifacteur et communications sécurisées', humely: true },
];

export const SECTORS = {
  high: ['Énergie', 'Transports', 'Secteur bancaire', 'Infrastructures des marchés financiers', 'Santé', 'Eau potable', 'Eaux usées', 'Infrastructures numériques', 'Gestion des services TIC (entre entreprises)', 'Administration publique', 'Espace'],
  other: ['Services postaux et d’expédition', 'Gestion des déchets', 'Produits chimiques', 'Production, transformation et distribution des denrées alimentaires', 'Fabrication (dispositifs médicaux, électronique, machines, véhicules…)', 'Fournisseurs numériques', 'Recherche'],
};

export const HUMAN_SITUATIONS = [
  { title: 'Un e-mail frauduleux est ouvert', text: 'Un lien suivi, une pièce jointe ouverte, et l’attaque a trouvé son entrée.' },
  { title: 'Un mot de passe est compromis', text: 'Saisi sur une fausse page de connexion, il ouvre la porte à un compte réel.' },
  { title: 'Une information part au mauvais endroit', text: 'Une demande urgente, une voix familière au téléphone, et une donnée sensible est transmise.' },
  { title: 'Un accès reste mal protégé', text: 'Un compte privilégié sans double authentification, un compte inactif jamais fermé.' },
  { title: 'Une formation ne suffit pas', text: 'Suivie une fois par an, elle laisse peu de réflexes six mois plus tard.' },
  { title: 'Personne ne voit l’évolution', text: 'Sans mesure dans le temps, impossible de savoir si les actions portent leurs fruits.' },
];

export const HUMAN_STAKES = [
  { verb: 'Identifier', title: 'les comportements à risque', text: 'Des simulations de phishing dans un cadre contrôlé montrent comment vos équipes réagissent vraiment : qui clique, qui saisit ses identifiants, qui signale.', product: 'Humely Simulation', href: '/produits/simulation', accent: '#e11d48' },
  { verb: 'Renforcer', title: 'les réflexes', text: 'Des formations courtes et interactives, assignées à ceux qui en ont besoin, relancées et suivies, pour que la bonne réaction devienne naturelle.', product: 'Humely Sensibilisation', href: '/produits/sensibilisation', accent: '#0369a1' },
  { verb: 'Mesurer', title: 'les progrès', text: 'Les observations deviennent une maturité lisible, des groupes à accompagner et des actions prioritaires, suivies dans le temps.', product: 'Humely Risque humain', href: '/produits/risques-humains', accent: '#b45309' },
];

/** The four products, as levers. `assets` are real captures; Sentinel has none on purpose (see the page). */
export const PRODUCTS: {
  key: string; verb: string; name: string; href: string; accent: string; headline: string; text: string;
  features: string[]; brings: string[]; limit: string; assets?: [AssetKey, AssetKey]; status?: string;
}[] = [
  {
    key: 'simulation', verb: 'Repérer', name: 'Humely Simulation', href: '/produits/simulation', accent: '#e11d48',
    headline: 'Comprenez comment vos équipes réagissent au phishing.',
    text: 'Des campagnes réalistes, planifiées ou automatisées, et une explication immédiate pour celui qui clique.',
    features: ['Une vingtaine de modèles prêts à l’emploi', 'Éditeur visuel d’e-mails et de pages', 'Leçon guidée juste après le clic', 'Campagnes programmées ou automatisées (offre Pro)', 'Rapport par campagne : clics, saisies, signalements'],
    brings: ['Une connaissance concrète des comportements', 'Des besoins de sensibilisation identifiés', 'Une observation dans des conditions contrôlées'],
    limit: 'Une simulation entraîne et mesure. Elle ne constitue pas un contrôle de sécurité ni, à elle seule, une mesure de conformité.',
    assets: ['hero-indices', 'sim-report'],
  },
  {
    key: 'sensibilisation', verb: 'Renforcer', name: 'Humely Sensibilisation', href: '/produits/sensibilisation', accent: '#0369a1',
    headline: 'Transformez la sensibilisation en apprentissage continu.',
    text: 'Des formations interactives, prêtes à l’emploi ou écrites par vous, assignées, relancées et suivies.',
    features: ['Bibliothèque de formations Humely', 'Studio de création (offre Pro)', 'Textes, quiz, e-mails à analyser, mises en situation', 'Assignations, échéances, rappels automatiques', 'Formations obligatoires à l’embauche, certificat PDF'],
    brings: ['Une sensibilisation régulière plutôt qu’annuelle', 'Une visibilité sur qui a suivi quoi, avec quelle note', 'Des communications à l’image de votre organisation'],
    limit: 'Un certificat atteste qu’une formation a été suivie et réussie. Il ne prouve pas à lui seul un changement de comportement.',
    assets: ['sen-hotspot', 'sen-report'],
  },
  {
    key: 'risque', verb: 'Piloter', name: 'Humely Risque humain', href: '/produits/risques-humains', accent: '#b45309',
    headline: 'Sachez où agir en priorité, et mesurez les progrès.',
    text: 'Les comportements observés deviennent une maturité lisible, comparée par groupe et suivie dans le temps.',
    features: ['Maturité sur 100 et fiabilité de la mesure', 'Évolution sur 30 jours à un an', 'Actions prioritaires justifiées par les données', 'Comparaison des groupes, sous un seuil de confidentialité', 'Rapport direction en PDF, sans donnée individuelle'],
    brings: ['Une lecture compréhensible du risque humain', 'Des actions reliées à des observations', 'Une mesure des progrès quand les données suffisent'],
    limit: 'La mesure porte sur le volet humain, à partir des simulations et des formations. Elle ne remplace pas l’analyse de risques de l’organisation.',
    assets: ['rh-overview', 'rh-actions'],
  },
  {
    key: 'sentinel', verb: 'Vérifier', name: 'Humely Sentinel', href: '/produits/sentinel', accent: '#0e7490',
    headline: 'Repérez les points de vigilance de vos comptes.',
    text: 'Une lecture de l’état des comptes Microsoft 365 et Active Directory, avec des constats expliqués et priorisés.',
    features: ['30 contrôles : double authentification, comptes privilégiés, comptes inactifs…', 'Rapprochement des comptes cloud et locaux', 'Constats avec leurs éléments et leurs limites', 'Contrôles non vérifiables signalés comme tels', 'Export CSV'],
    brings: ['Une meilleure visibilité sur certains risques liés aux comptes', 'Des actions correctives priorisées', 'Une vue croisée Microsoft 365 et Active Directory'],
    limit: 'Sentinel couvre une partie des risques liés aux identités. Il ne réalise pas l’ensemble des contrôles techniques d’un système d’information.',
  },
];

export const SENTINEL_GUARANTEES = ['Lecture seule : aucune modification de votre environnement', 'Aucun mot de passe lu, aucun contenu de messagerie', 'Aucune remédiation automatique', 'Un contrôle non vérifiable est affiché comme tel, jamais comme réussi'];
export const SENTINEL_EXAMPLES = ['Comptes sans double authentification enregistrée', 'Administrateurs sans méthode d’authentification forte', 'Trop d’administrateurs globaux', 'Comptes privilégiés inactifs ou permanents', 'Délégation non contrainte dans Active Directory', 'Comptes synchronisés sans correspondant'];

export type Level = 'directe' | 'partielle' | 'complementaire' | 'hors';
export const LEVELS: Record<Level, { label: string; text: string; dot: string; chip: string }> = {
  directe: { label: 'Contribution directe', text: 'Humely met en œuvre l’activité visée, par exemple former et suivre la formation.', dot: 'bg-violet-600', chip: 'bg-violet-600 text-white' },
  partielle: { label: 'Contribution partielle', text: 'Humely traite une partie de l’objectif, le volet humain ; le reste relève d’autres dispositifs.', dot: 'bg-violet-300', chip: 'bg-violet-100 text-violet-900' },
  complementaire: { label: 'Contribution complémentaire', text: 'Humely fournit une information ou un signal utile à un dispositif qui repose sur d’autres outils.', dot: 'bg-white ring-2 ring-violet-400', chip: 'bg-white text-violet-900 ring-1 ring-violet-300' },
  hors: { label: 'Hors périmètre', text: 'Humely ne traite pas ce domaine.', dot: 'bg-slate-300', chip: 'bg-slate-100 text-slate-600' },
};

/** The matrix. Each row mirrors MAPPING_CONFORMITE_HUMELY.md §3; references are the directive's articles, paraphrased. */
export const MATRIX: { id: string; ref: string; title: string; level: Level; stake: string; expect: string; humely: string; products: string[]; limit: string }[] = [
  { id: 'formation', ref: 'Art. 21(2)(g)', title: 'Cyberhygiène et formation', level: 'directe', stake: 'Des pratiques de base en matière de cyberhygiène et une formation à la cybersécurité.', expect: 'Former l’ensemble du personnel, régulièrement, et pouvoir le montrer.', humely: 'Assigner des formations, relancer, suivre la complétion et les notes, exporter les résultats ; chaque personne reçoit un certificat PDF. Entraîner par des simulations.', products: ['Sensibilisation', 'Simulation'], limit: 'Une formation suivie n’est pas une preuve de comportement ; la politique de cyberhygiène reste à définir par l’organisation.' },
  { id: 'efficacite', ref: 'Art. 21(2)(f)', title: 'Évaluer l’efficacité des mesures', level: 'partielle', stake: 'Des politiques et procédures pour évaluer l’efficacité des mesures de gestion des risques.', expect: 'Vérifier dans le temps que les mesures produisent leurs effets.', humely: 'Mesurer l’évolution du risque humain, comparer avant et après une formation quand les données suffisent, suivre les campagnes successives.', products: ['Risque humain', 'Simulation'], limit: 'Seule l’efficacité de la sensibilisation est mesurée. Les mesures techniques s’évaluent par d’autres moyens : audits, tests, indicateurs techniques.' },
  { id: 'rh', ref: 'Art. 21(2)(i)', title: 'Sécurité des ressources humaines', level: 'partielle', stake: 'La sécurité des ressources humaines, au sein d’un domaine qui couvre aussi le contrôle d’accès et la gestion des actifs.', expect: 'Que chaque personne connaisse ses responsabilités de sécurité, dès son arrivée et tout au long de sa présence.', humely: 'Assigner automatiquement des formations obligatoires à chaque nouvel arrivant, suivre leur réalisation, entraîner par des simulations.', products: ['Sensibilisation', 'Simulation'], limit: 'Humely ne gère ni les habilitations, ni les arrivées et départs, ni l’inventaire des actifs.' },
  { id: 'direction', ref: 'Art. 20(2)', title: 'Formation des dirigeants', level: 'partielle', stake: 'Les membres des organes de direction suivent une formation ; les salariés sont encouragés à en suivre régulièrement.', expect: 'Former la direction aux risques cyber, et les salariés à intervalles réguliers.', humely: 'Assigner des formations à un groupe « Direction » comme à tous les salariés, suivre et exporter leur réalisation.', products: ['Sensibilisation'], limit: 'La bibliothèque n’a pas de formation conçue pour les dirigeants au sens de l’article 20 : ce contenu est à créer dans le studio ou à trouver ailleurs.' },
  { id: 'acces', ref: 'Art. 21(2)(i)', title: 'Contrôle d’accès', level: 'complementaire', stake: 'Des politiques de contrôle d’accès.', expect: 'Limiter et revoir les droits, en particulier les accès privilégiés.', humely: 'Repérer, en lecture seule, des comptes privilégiés à risque, des comptes inactifs ou des droits permanents dans Microsoft 365 et Active Directory.', products: ['Sentinel'], limit: 'Sentinel observe ; il ne gère ni les habilitations ni leurs revues, et ne modifie rien.' },
  { id: 'mfa', ref: 'Art. 21(2)(j)', title: 'Authentification multifacteur', level: 'complementaire', stake: 'L’utilisation de solutions d’authentification à plusieurs facteurs ou d’authentification continue.', expect: 'Déployer l’authentification multifacteur là où elle est pertinente.', humely: 'Lire l’état de la double authentification des comptes Microsoft 365 et signaler les comptes, notamment privilégiés, qui en sont dépourvus.', products: ['Sentinel'], limit: 'Sentinel ne déploie ni n’impose l’authentification multifacteur, et ne couvre pas les communications sécurisées.' },
  { id: 'risques', ref: 'Art. 21(2)(a)', title: 'Analyse des risques', level: 'complementaire', stake: 'Des politiques relatives à l’analyse des risques et à la sécurité des systèmes d’information.', expect: 'Identifier et traiter les risques pesant sur les systèmes et les données.', humely: 'Fournir une mesure du risque humain, avec sa fiabilité, à intégrer dans l’analyse de risques de l’organisation.', products: ['Risque humain'], limit: 'Humely ne couvre ni les actifs, ni les menaces techniques, ni la méthode d’analyse de risques.' },
  { id: 'incidents', ref: 'Art. 21(2)(b)', title: 'Gestion des incidents', level: 'complementaire', stake: 'La gestion des incidents.', expect: 'Détecter, traiter et suivre les incidents.', humely: 'Entraîner le réflexe de signalement et mesurer le taux de signalement lors des simulations.', products: ['Simulation'], limit: 'Humely ne gère pas les incidents et ne notifie pas les autorités.' },
  { id: 'gouvernance', ref: 'Art. 20(1)', title: 'Supervision par la direction', level: 'complementaire', stake: 'La direction approuve les mesures de gestion des risques et en supervise la mise en œuvre.', expect: 'Que la direction décide, suive et rende compte.', humely: 'Donner à la direction une lecture régulière du facteur humain : rapport direction, archives mensuelles ou trimestrielles.', products: ['Risque humain'], limit: 'Humely n’organise ni l’approbation ni les décisions de la direction.' },
  { id: 'notification', ref: 'Art. 23', title: 'Notification des incidents', level: 'hors', stake: 'Alerte précoce, notification et rapport final auprès de l’autorité compétente.', expect: 'Une procédure de notification dans les délais.', humely: 'Rien : Humely ne notifie pas les autorités.', products: [], limit: 'À organiser avec votre équipe de sécurité ou votre prestataire.' },
  { id: 'continuite', ref: 'Art. 21(2)(c)', title: 'Continuité et gestion de crise', level: 'hors', stake: 'Sauvegardes, reprise après sinistre, gestion de crise.', expect: 'Un plan de continuité et de reprise, testé.', humely: 'Rien : hors du produit.', products: [], limit: 'Relève d’autres outils et prestations.' },
  { id: 'fournisseurs', ref: 'Art. 21(2)(d)', title: 'Chaîne d’approvisionnement', level: 'hors', stake: 'La sécurité des relations avec les fournisseurs et prestataires.', expect: 'Évaluer et encadrer les risques liés aux fournisseurs.', humely: 'Rien : hors du produit.', products: [], limit: 'Relève d’autres outils et prestations.' },
  { id: 'vulnerabilites', ref: 'Art. 21(2)(e)', title: 'Développement et vulnérabilités', level: 'hors', stake: 'Sécurité de l’acquisition, du développement et de la maintenance, traitement des vulnérabilités.', expect: 'Gérer les vulnérabilités et sécuriser les développements.', humely: 'Rien : hors du produit.', products: [], limit: 'Relève d’autres outils et prestations.' },
  { id: 'crypto', ref: 'Art. 21(2)(h)', title: 'Cryptographie', level: 'hors', stake: 'Politiques relatives à la cryptographie et au chiffrement.', expect: 'Définir l’usage du chiffrement.', humely: 'Rien : hors du produit.', products: [], limit: 'Relève d’autres outils et prestations.' },
];

export const STEPS: { n: string; title: string; text: string; humely?: string }[] = [
  { n: '1', title: 'Comprendre son périmètre', text: 'Déterminer si l’organisation est concernée, à quel titre, et quelles dispositions s’appliqueront.' },
  { n: '2', title: 'Évaluer sa situation', text: 'Mesurer sa maturité, identifier ses risques et les écarts avec les objectifs applicables.', humely: 'Simulation observe les comportements ; Sentinel lit certains risques liés aux comptes.' },
  { n: '3', title: 'Définir les priorités', text: 'Choisir les mesures, attribuer les responsabilités, bâtir un plan d’action.', humely: 'Risque humain propose des priorités pour le volet humain.' },
  { n: '4', title: 'Renforcer les pratiques', text: 'Agir sur les dimensions techniques, organisationnelles et humaines.', humely: 'Sensibilisation forme, relance et suit ; Simulation entraîne.' },
  { n: '5', title: 'Suivre les progrès', text: 'Suivre la mise en œuvre et réévaluer régulièrement la situation.', humely: 'Risque humain suit l’évolution ; les rapports et exports documentent les actions.' },
];

/** From an action to a satisfied obligation: what Humely can document, and what it cannot. */
export const LADDER = [
  { title: 'Une action réalisée', example: 'Une campagne envoyée, une formation assignée.', humely: true },
  { title: 'Un résultat observé', example: 'Ce que chacun a fait, qui a terminé, avec quelle note.', humely: true },
  { title: 'Un indicateur de progression', example: 'L’évolution de la maturité, les effets observés après une formation.', humely: true },
  { title: 'Un élément documentaire', example: 'Rapports PDF, exports CSV, archives figées, journal d’audit.', humely: true },
  { title: 'Une obligation satisfaite', example: 'Relève de l’ensemble de votre démarche et de l’appréciation de l’autorité de contrôle.', humely: false },
];

export const EVIDENCE = ['Campagnes réalisées et comportements observés', 'Formations assignées, suivies et réussies', 'Évolution du risque humain et actions prioritaires', 'Rapports PDF et exports CSV ; certificats remis aux collaborateurs', 'Archives mensuelles ou trimestrielles figées', 'Journal d’audit exportable'];

export const COVERS = ['La sensibilisation et la formation', 'L’évaluation des comportements face au phishing', 'Le pilotage du risque humain', 'La vérification de certains paramètres de sécurité des comptes'];
export const NOT_COVERS = ['L’analyse de risques globale', 'La gouvernance de la cybersécurité', 'La politique de sécurité', 'La gestion et la notification des incidents', 'La gestion de crise', 'La continuité et la reprise d’activité', 'La gestion des risques fournisseurs', 'La gestion de la conformité réglementaire', 'Les audits réglementaires', 'L’ensemble des contrôles techniques du système d’information'];

export const PRINCIPLES = [
  { title: 'Former plutôt que culpabiliser', text: 'Un clic dans une simulation mène à une explication, jamais à une sanction.' },
  { title: 'Accompagner plutôt que mesurer seulement', text: 'Les formations se choisissent selon les comportements observés.' },
  { title: 'Piloter sans exposer les personnes', text: 'Aucun chiffre collectif sous un seuil de cinq personnes mesurées par défaut, un suivi individuel réservé aux personnes habilitées et tracé, aucun palmarès imposé.' },
];

/** The French timeline, as read on the official sites on STATUS_AS_OF. */
export const TIMELINE = [
  { date: '14 décembre 2022', title: 'Adoption de la directive (UE) 2022/2555', done: true },
  { date: '17 octobre 2024', title: 'Date limite de transposition fixée par la directive', done: true },
  { date: '12 mars 2025', title: 'Projet de loi « Résilience » adopté par le Sénat', done: true },
  { date: '17 novembre 2026', title: 'Texte adopté, modifié, par l’Assemblée nationale', done: true },
  { date: '24 novembre 2026', title: 'Commission mixte paritaire convoquée', done: true },
  { date: 'À venir', title: 'Promulgation de la loi, puis décrets et arrêtés d’application', done: false },
];

export const REFERENCES = [
  { label: 'Directive (UE) 2022/2555, texte officiel', source: 'EUR-Lex', href: 'https://eur-lex.europa.eu/eli/dir/2022/2555/oj/fra' },
  { label: 'La directive NIS 2 et l’accompagnement de l’ANSSI', source: 'cyber.gouv.fr', href: 'https://cyber.gouv.fr/la-directive-nis-2' },
  { label: 'Test d’éligibilité, pré-enregistrement et ReCyF', source: 'MesServicesCyber', href: 'https://messervices.cyber.gouv.fr/nis2' },
  { label: 'Dossier législatif du projet de loi « Résilience »', source: 'Sénat', href: 'https://www.senat.fr/dossier-legislatif/pjl24-033.html' },
  { label: 'Dossier législatif du projet de loi « Résilience »', source: 'Assemblée nationale', href: 'https://www.assemblee-nationale.fr/17/dossiers/DLR5L17N50731.asp' },
];

export const FAQ = [
  { q: 'Qu’est-ce que la directive NIS2 ?', a: 'La directive (UE) 2022/2555 fixe un niveau élevé commun de cybersécurité dans l’Union. Elle élargit la première directive NIS : plus de secteurs, plus d’entités, des mesures de gestion des risques, une responsabilité de la direction et une notification des incidents importants.' },
  { q: 'Quelles organisations sont concernées par NIS2 ?', a: 'Des entités de 18 secteurs, réparties en entités essentielles et entités importantes. En règle générale, ce sont des moyennes et grandes entreprises de ces secteurs, mais certaines entités sont concernées quelle que soit leur taille, et d’autres règles peuvent s’appliquer. Le périmètre exact dépend de la situation de chaque organisation.' },
  { q: 'Quelle différence entre une entité essentielle et une entité importante ?', a: 'Elle dépend surtout du secteur (hautement critique ou critique) et de la taille. Les deux catégories appliquent les mesures de gestion des risques et notifient leurs incidents ; elles diffèrent par l’intensité de la supervision et le plafond des sanctions.' },
  { q: 'Comment savoir si mon organisation est concernée ?', a: 'L’ANSSI propose un test d’éligibilité en ligne sur MesServicesCyber. Il donne une première orientation ; la détermination définitive suppose une analyse juridique et sectorielle de votre situation. Humely ne peut pas le déterminer à votre place.' },
  { q: 'Quelles sont les principales exigences de NIS2 ?', a: 'Une direction qui approuve, supervise et se forme (article 20), des mesures de gestion des risques dans au moins dix domaines (article 21) et la notification des incidents importants à l’autorité (article 23).' },
  { q: 'La loi française est-elle en vigueur ?', a: `Pas encore à la date du ${STATUS_AS_OF}. Le projet de loi « Résilience » a été adopté par le Sénat puis par l’Assemblée nationale, et une commission mixte paritaire a été convoquée. Les obligations s’appliqueront après la promulgation de la loi et de ses textes d’application.` },
  { q: 'Pourquoi le facteur humain est-il important dans NIS2 ?', a: 'La directive cite explicitement la cyberhygiène et la formation à la cybersécurité parmi les mesures minimales, et impose une formation aux dirigeants. Beaucoup d’attaques passent par une personne : un e-mail, un mot de passe, un appel.' },
  { q: 'Comment Humely aide-t-il à préparer NIS2 ?', a: 'Sur le facteur humain et une partie des risques liés aux comptes : simuler le phishing, former et suivre, mesurer l’évolution du risque humain, vérifier en lecture seule certains paramètres des comptes Microsoft 365 et Active Directory.' },
  { q: 'Humely garantit-il la conformité NIS2 ?', a: 'Non. Aucune plateforme de sensibilisation ne le peut. Humely contribue à certaines mesures et documente certaines actions ; la conformité dépend de l’ensemble de votre démarche.' },
  { q: 'Humely couvre-t-il toutes les obligations NIS2 ?', a: 'Non. La continuité d’activité, la chaîne d’approvisionnement, la cryptographie, le développement sécurisé, la gestion et la notification des incidents, la gouvernance d’ensemble sont hors de son périmètre.' },
  { q: 'Quels produits Humely sont les plus utiles dans cette démarche ?', a: 'Sensibilisation pour la formation, Simulation pour l’entraînement et l’observation des comportements, Risque humain pour suivre les progrès et prioriser. Sentinel apporte une lecture complémentaire des comptes Microsoft 365 et Active Directory.' },
  { q: 'Comment les simulations de phishing contribuent-elles à la sensibilisation ?', a: 'Elles mettent les équipes face à des messages réalistes dans un cadre contrôlé. Celui qui clique voit aussitôt ce qu’il fallait repérer, et l’organisation sait sur quels réflexes insister.' },
  { q: 'Comment mesurer les progrès des collaborateurs ?', a: 'Humely Risque humain suit une maturité sur 100 et quatre comportements dans le temps, compare les groupes au-dessus d’un seuil de confidentialité et montre les effets observés après une formation quand les données suffisent.' },
  { q: 'Humely vérifie-t-il la sécurité des comptes Microsoft 365 et Active Directory ?', a: 'Humely Sentinel lit, en lecture seule, l’état de certains paramètres : double authentification, comptes privilégiés, comptes inactifs, rapprochement cloud et local. Il ne réalise pas l’ensemble des contrôles techniques d’un système d’information.' },
  { q: 'Humely remplace-t-il un audit de conformité ?', a: 'Non. Les rapports et exports de Humely peuvent documenter des actions de formation et de sensibilisation dans votre dossier ; ils ne remplacent ni un audit, ni une analyse de risques, ni l’appréciation de l’autorité.' },
  { q: 'Peut-on utiliser Humely en complément d’une démarche ISO 27001 ?', a: 'Oui : la sensibilisation et la compétence du personnel font partie d’un système de management de la sécurité de l’information. Humely aide sur ce volet, sans couvrir le reste de la norme.' },
  { q: 'Comment démarrer avec Humely ?', a: 'Essayez Humely 14 jours sans carte bancaire, avec tout le produit : lancez une première simulation, assignez une formation, suivez les premiers résultats. Pour un déploiement plus large, demandez un devis.' },
];
