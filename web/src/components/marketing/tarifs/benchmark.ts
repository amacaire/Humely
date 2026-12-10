import { AI_MONTHLY_REQUESTS, AVAILABILITY, SENTINEL_AVAILABILITY } from '../../../lib/commercial/catalog';

/**
 * The market comparison of the pricing page: what each solution's OFFICIAL public pages say, read on VERIFIED_ON.
 * Rule: a capability not found on an official page is "non documenté", never "absent". "Non disponible" is used only
 * when an official page says so (no such case was found). Every cell can carry the page it was read on.
 * Humely's own column comes from the product's entitlements (lib/commercial/catalog.ts), not from marketing copy.
 */

export const VERIFIED_ON = '7 décembre 2026';
export const VERIFIED_ON_ISO = '2026-12-07';

export type Status = 'available' | 'conditions' | 'option' | 'integration' | 'undocumented' | 'unavailable' | 'soon';

export const STATUSES: Record<Status, { label: string; help: string }> = {
  available: { label: 'Disponible', help: 'Décrit comme une fonction du produit sur une page officielle.' },
  conditions: { label: 'Sous conditions', help: 'Réservé à une formule, une licence ou un volume précis (indiqué dans le détail).' },
  option: { label: 'En option', help: 'Vendu à part : module, produit distinct ou supplément.' },
  integration: { label: 'Par intégration', help: 'Obtenu en connectant un outil tiers ou l’annuaire de l’organisation.' },
  undocumented: { label: 'Non documenté', help: 'Introuvable sur les pages officielles lues. Cela ne veut pas dire que la fonction n’existe pas.' },
  unavailable: { label: 'Non disponible', help: 'Absence établie par une source officielle. Aucun cas relevé à cette date.' },
  soon: { label: 'Annoncé', help: 'Prévu, pas encore livré : jamais présenté comme disponible.' },
};

export type Kind = 'direct' | 'partial';

export type Solution = {
  id: string;
  name: string;
  /** Compact name for chips and phone rows. */
  short: string;
  vendor: string;
  kind: Kind;
  origin: string;
  summary: string;
  pricing: { label: string; detail: string; source?: string };
  sources: Array<{ label: string; href: string }>;
};

/** Official pages, by solution: cells point to one of these keys. */
const SRC = {
  kb: {
    p: 'https://www.knowbe4.com/products/security-awareness-training',
    pr: 'https://www.knowbe4.com/pricing-kevin-mitnick-security-awareness-training',
    aida: 'https://www.knowbe4.com/products/aida',
    lib: 'https://www.knowbe4.com/products/security-awareness-training-library',
  },
  hx: {
    pricing: 'https://hoxhunt.com/pricing',
    pt: 'https://hoxhunt.com/product/phishing-training',
    sat: 'https://hoxhunt.com/product/security-awareness-training',
    sbdr: 'https://hoxhunt.com/product/secure-behavior-detection-and-response',
  },
  ss: {
    ps: 'https://sosafe-awareness.com/products/phishing-simulations/',
    sat: 'https://sosafe-awareness.com/products/security-awareness-training/',
    hrm: 'https://sosafe-awareness.com/products/proactive-human-risk-management/',
    pri: 'https://sosafe-awareness.com/pricing/',
    faq: 'https://sosafe-awareness.com/faq/',
    int: 'https://sosafe-awareness.com/integrations/',
    sof: 'https://sosafe-awareness.com/products/sofie-ai-cybersecurity-chatbot/',
  },
  pp: {
    zg: 'https://www.proofpoint.com/us/products/mitigate-human-risk',
    ps: 'https://www.proofpoint.com/us/solutions/phishing-simulations',
    hrw: 'https://www.proofpoint.com/us/products/human-risk-management',
    al: 'https://www.proofpoint.com/us/blog/security-awareness-training/adaptive-learning-pathways-elevate-security-awareness',
    tf: 'https://www.proofpoint.com/us/blog/security-awareness-training/threatflip-turning-phishing-attacks-into-behavior-change',
    htb: 'https://www.proofpoint.com/us/products/how-to-buy/collaboration-security',
  },
  ms: {
    gs: 'https://learn.microsoft.com/fr-fr/defender-office-365/attack-simulation-training-get-started',
    sim: 'https://learn.microsoft.com/fr-fr/defender-office-365/attack-simulation-training-simulations',
    aut: 'https://learn.microsoft.com/fr-fr/defender-office-365/attack-simulation-training-simulation-automations',
    pay: 'https://learn.microsoft.com/fr-fr/defender-office-365/attack-simulation-training-payloads',
    lp: 'https://learn.microsoft.com/fr-fr/defender-office-365/attack-simulation-training-landing-pages',
    tc: 'https://learn.microsoft.com/fr-fr/defender-office-365/attack-simulation-training-training-campaigns',
    eun: 'https://learn.microsoft.com/fr-fr/defender-office-365/attack-simulation-training-end-user-notifications',
    ins: 'https://learn.microsoft.com/fr-fr/defender-office-365/attack-simulation-training-insights',
    sds: 'https://learn.microsoft.com/fr-fr/office365/servicedescriptions/office-365-advanced-threat-protection-service-description',
    price: 'https://www.microsoft.com/en-us/security/business/threat-protection/office-365-defender',
  },
  cf: {
    sat: 'https://cofense.com/phishme-security-awareness-training-(sat)-platform',
    sbm: 'https://cofense.com/secure-behavior-management',
    plat: 'https://cofense.com/platform',
  },
  mt: {
    ps: 'https://mantra.ms/product/phishing-simulation',
    ca: 'https://mantra.ms/product/cybersecurity-awareness',
    home: 'https://mantra.ms/',
    pricing: 'https://mantra.ms/pricing',
    news: 'https://fr.mantra.ms/blog/libraesva-et-cyber-guru-finalisent-leur-rapprochement-strategique-et-lancent-libracyber-un-nouveau-leader-europeen-de-la-cybersecurite',
  },
} as const;

export const SOLUTIONS: Solution[] = [
  {
    id: 'knowbe4', name: 'KnowBe4', short: 'KnowBe4', vendor: 'KnowBe4', kind: 'direct', origin: 'États-Unis',
    summary: 'Plateforme de sensibilisation et de simulation, deux niveaux de contenu (Foundation, Advanced) et des agents IA (AIDA).',
    pricing: {
      label: 'Prix publics, en dollars',
      detail: 'De 2,40 $ à 1,63 $ (Foundation) et de 3,75 $ à 2,79 $ (Advanced) par utilisateur et par mois selon la tranche, de 25 à 1 000 utilisateurs, prix catalogue pour un engagement de 3 ans, hors taxes ; sur devis au-delà. Page indiquant « Pricing as per May 2026 ».',
      source: SRC.kb.pr,
    },
    sources: [{ label: 'Produit', href: SRC.kb.p }, { label: 'Tarifs', href: SRC.kb.pr }, { label: 'AIDA', href: SRC.kb.aida }, { label: 'Bibliothèque', href: SRC.kb.lib }],
  },
  {
    id: 'hoxhunt', name: 'Hoxhunt', short: 'Hoxhunt', vendor: 'Hoxhunt', kind: 'direct', origin: 'Finlande',
    summary: 'Entraînement au phishing adaptatif et sensibilisation, avec un module séparé de détection des comportements à risque.',
    pricing: { label: 'Sur devis', detail: 'Aucun prix publié, tarification par collaborateur.', source: SRC.hx.pricing },
    sources: [{ label: 'Simulation', href: SRC.hx.pt }, { label: 'Sensibilisation', href: SRC.hx.sat }, { label: 'Risque', href: SRC.hx.sbdr }, { label: 'Tarifs', href: SRC.hx.pricing }],
  },
  {
    id: 'sosafe', name: 'SoSafe', short: 'SoSafe', vendor: 'SoSafe', kind: 'direct', origin: 'Allemagne',
    summary: 'Sensibilisation et simulation européennes, deux formules (Core, Advanced) et un indice de risque humain.',
    pricing: { label: 'Sur devis', detail: 'Formules Core et Advanced sur devis. La page tarifaire indique « à partir de 625 € par mois, facturés annuellement, 50 utilisateurs inclus », sans préciser la formule concernée.', source: SRC.ss.pri },
    sources: [{ label: 'Simulation', href: SRC.ss.ps }, { label: 'Sensibilisation', href: SRC.ss.sat }, { label: 'Risque humain', href: SRC.ss.hrm }, { label: 'Tarifs', href: SRC.ss.pri }, { label: 'FAQ', href: SRC.ss.faq }],
  },
  {
    id: 'proofpoint', name: 'Proofpoint ZenGuide', short: 'Proofpoint', vendor: 'Proofpoint', kind: 'direct', origin: 'États-Unis',
    summary: 'Sensibilisation et simulation de Proofpoint, souvent vendues avec sa sécurité de messagerie ; le pilotage du risque est un produit distinct.',
    pricing: { label: 'Sur devis', detail: 'Selon le nombre de licences et la durée du contrat. Plusieurs fonctions dépendent du palier de l’offre Collaboration Security.', source: SRC.pp.htb },
    sources: [{ label: 'ZenGuide', href: SRC.pp.zg }, { label: 'Simulation', href: SRC.pp.ps }, { label: 'Human Resilience Workbench', href: SRC.pp.hrw }, { label: 'Achat', href: SRC.pp.htb }],
  },
  {
    id: 'cofense', name: 'Cofense PhishMe', short: 'Cofense', vendor: 'Cofense', kind: 'direct', origin: 'États-Unis',
    summary: 'Simulation et formation adossées au signalement des e-mails par les collaborateurs. Pages officielles peu détaillées.',
    pricing: { label: 'Prix non publiés', detail: 'Aucune page de prix trouvée ; contact par demande de démonstration.' },
    sources: [{ label: 'PhishMe', href: SRC.cf.sat }, { label: 'Comportements', href: SRC.cf.sbm }, { label: 'Plateforme', href: SRC.cf.plat }],
  },
  {
    id: 'mantra', name: 'Mantra', short: 'Mantra', vendor: 'Mantra (LibraCyber)', kind: 'direct', origin: 'France',
    summary: 'Acteur français de la simulation et de la sensibilisation, en cours d’intégration à LibraCyber depuis avril 2026.',
    pricing: { label: 'Sur devis', detail: 'Le formulaire de la page tarifaire produit un devis selon l’effectif et les modules choisis.', source: SRC.mt.pricing },
    sources: [{ label: 'Simulation', href: SRC.mt.ps }, { label: 'Sensibilisation', href: SRC.mt.ca }, { label: 'Tarifs', href: SRC.mt.pricing }, { label: 'LibraCyber', href: SRC.mt.news }],
  },
  {
    id: 'microsoft', name: 'Microsoft Attack simulation training', short: 'Microsoft', vendor: 'Microsoft', kind: 'partial', origin: 'États-Unis',
    summary: 'Fonction de Microsoft Defender for Office 365 Plan 2 (ou Microsoft 365 E5), pas une plateforme dédiée : à comparer comme solution partielle.',
    pricing: { label: 'Inclus dans une licence', detail: 'Defender for Office 365 Plan 2, affiché à 5,00 $ par utilisateur et par mois, payé à l’année, sur la page Microsoft en anglais. Ce prix couvre toute la protection de messagerie, pas seulement la simulation.', source: SRC.ms.price },
    sources: [{ label: 'Prise en main', href: SRC.ms.gs }, { label: 'Automatisations', href: SRC.ms.aut }, { label: 'Formations', href: SRC.ms.tc }, { label: 'Licences', href: SRC.ms.sds }],
  },
];

/** Tools that cover a neighbouring need: named for context, not compared as competitors. */
export const COMPLEMENTARY = [
  { name: 'Microsoft Secure Score', text: 'Mesure de la configuration de sécurité d’un environnement Microsoft 365, fonction distincte de la simulation.' },
  { name: 'Microsoft Defender for Identity', text: 'Produit distinct de Microsoft pour les identités Active Directory.' },
];

export type Cell = { s: Status; note?: string; src?: string };
export type Criterion = {
  id: string;
  family: FamilyId;
  label: string;
  /** Shown in the simplified view. */
  key?: boolean;
  humely: Cell;
  cells: Record<string, Cell>;
};

export type FamilyId = 'simulation' | 'sensibilisation' | 'risque' | 'administration' | 'comptes' | 'experience';
export const FAMILIES: Array<{ id: FamilyId; label: string; intro?: string }> = [
  { id: 'simulation', label: 'Simulation de phishing' },
  { id: 'sensibilisation', label: 'Sensibilisation' },
  { id: 'risque', label: 'Gestion du risque humain' },
  { id: 'administration', label: 'Gestion et administration' },
  { id: 'comptes', label: 'Sécurité des comptes', intro: 'Des contrôles de configuration des identités, en lecture seule chez Humely. Les plateformes de sensibilisation comparées n’en documentent pas ; des outils de sécurité des identités, complémentaires, couvrent ce besoin.' },
  { id: 'experience', label: 'Expérience collaborateur' },
];

const A = (note?: string, src?: string): Cell => ({ s: 'available', note, src });
const C = (note: string, src?: string): Cell => ({ s: 'conditions', note, src });
const O = (note: string, src?: string): Cell => ({ s: 'option', note, src });
const I = (note: string, src?: string): Cell => ({ s: 'integration', note, src });
const N = (note?: string, src?: string): Cell => ({ s: 'undocumented', note, src });

const ALL = 'Toutes les offres';
const PRO = 'Pro et Entreprise';
const SENTINEL = `Humely Sentinel, ${PRO} : ${SENTINEL_AVAILABILITY.toLowerCase()}.`;

export const CRITERIA: Criterion[] = [
  /* ---------- Simulation ---------- */
  {
    id: 'sim-campaigns', family: 'simulation', key: true, label: 'Campagnes de simulation de phishing',
    humely: A(ALL),
    cells: {
      knowbe4: A('Simulations illimitées, par e-mail et par téléphone.', SRC.kb.pr),
      hoxhunt: A('E-mail, SMS, appels, Teams.', SRC.hx.pt),
      sosafe: A('Formules Core et Advanced.', SRC.ss.pri),
      proofpoint: A('Simulations fondées sur des menaces réelles.', SRC.pp.ps),
      cofense: A(undefined, SRC.cf.sat),
      mantra: A('Phishing et spear-phishing, automatisés.', SRC.mt.ps),
      microsoft: C('Licence Defender for Office 365 Plan 2 ou Microsoft 365 E5.', SRC.ms.gs),
    },
  },
  {
    id: 'sim-library', family: 'simulation', label: 'Bibliothèque de modèles prêts à l’emploi',
    humely: A(ALL),
    cells: {
      knowbe4: A('Accès à tous les modèles ; nombre non publié.', SRC.kb.pr),
      hoxhunt: N('Nombre et bibliothèque non décrits.', SRC.hx.pt),
      sosafe: A('Modèles en libre-service ou personnalisés.', SRC.ss.ps),
      proofpoint: N('Aucune bibliothèque chiffrée décrite.', SRC.pp.ps),
      cofense: N(undefined, SRC.cf.sat),
      mantra: N('Attaques générées selon le contexte de l’organisation.', SRC.mt.ps),
      microsoft: C('Modèles mondiaux, 30 à 40 nouveaux par mois selon Microsoft. Licence Plan 2 ou E5.', SRC.ms.pay),
    },
  },
  {
    id: 'sim-editor', family: 'simulation', key: true, label: 'Création de vos propres scénarios',
    humely: A(`${ALL}, éditeur visuel.`),
    cells: {
      knowbe4: C('Génération par IA (AIDA), incluse dans SAT Advanced. Éditeur manuel non décrit sur les pages lues.', SRC.kb.aida),
      hoxhunt: N('Seule une génération par IA est décrite.', SRC.hx.pt),
      sosafe: C('Création assistée par IA, formule Advanced.', SRC.ss.pri),
      proofpoint: N('Modèles dits personnalisables, sans éditeur décrit.', SRC.pp.tf),
      cofense: N(),
      mantra: N(),
      microsoft: C('Assistant de création de contenus avec éditeur. Licence Plan 2 ou E5.', SRC.ms.pay),
    },
  },
  {
    id: 'sim-landing', family: 'simulation', label: 'Pages de destination personnalisées',
    humely: A(ALL),
    cells: {
      knowbe4: N('Pages suggérées par l’IA ; édition non décrite.', SRC.kb.aida),
      hoxhunt: N(),
      sosafe: N('Seule la page d’apprentissage après un clic est décrite.', SRC.ss.ps),
      proofpoint: N(),
      cofense: N(),
      mantra: N(),
      microsoft: C('Pages de l’organisation, éditeur et traductions. Licence Plan 2 ou E5.', SRC.ms.lp),
    },
  },
  {
    id: 'sim-schedule', family: 'simulation', label: 'Planification et campagnes récurrentes',
    humely: C(`Planification : ${ALL.toLowerCase()}. Récurrence automatique : ${PRO}.`),
    cells: {
      knowbe4: A('Planification automatisée des formations et du phishing.', SRC.kb.p),
      hoxhunt: A('Envoi automatique à un rythme régulier.', SRC.hx.pt),
      sosafe: A('Planification automatique ; planification sur mesure en supplément.', SRC.ss.faq),
      proofpoint: N(undefined, SRC.pp.ps),
      cofense: N(undefined, SRC.cf.sat),
      mantra: N('« Toute l’année » et « automatisé », sans détail de planification.', SRC.mt.ps),
      microsoft: C('Automatisations hebdomadaires ou mensuelles. Licence Plan 2 ou E5.', SRC.ms.aut),
    },
  },
  {
    id: 'sim-auto', family: 'simulation', key: true, label: 'Simulations automatisées ou adaptatives',
    humely: C(`${PRO} : programmes automatiques (simulation, formation, relance, nouvel essai).`),
    cells: {
      knowbe4: C('Simulations personnalisées par l’IA (AIDA), incluse dans SAT Advanced.', SRC.kb.aida),
      hoxhunt: A('Rythme accéléré pour les personnes qui cliquent.', SRC.hx.pt),
      sosafe: C('Fréquence et difficulté ajustées, formule Advanced.', SRC.ss.ps),
      proofpoint: A('Groupes et parcours adaptatifs.', SRC.pp.al),
      cofense: A('Simulations dites adaptatives ; formule non précisée.', SRC.cf.sat),
      mantra: N('Génération automatisée ; adaptation par personne non décrite.', SRC.mt.ps),
      microsoft: C('Automatisations sans ciblage individuel. Licence Plan 2 ou E5.', SRC.ms.aut),
    },
  },
  {
    id: 'sim-teach', family: 'simulation', key: true, label: 'Explication pédagogique juste après un clic',
    humely: A(`${ALL} : la page « Les réflexes à garder ».`),
    cells: {
      knowbe4: A('Indices manqués montrés immédiatement.', SRC.kb.pr),
      hoxhunt: A('Micro-leçon au moment du clic ou du signalement.', SRC.hx.pt),
      sosafe: A('Page d’apprentissage après chaque clic.', SRC.ss.pri),
      proofpoint: A('Retour immédiat sur les indices manqués.', SRC.pp.ps),
      cofense: N(),
      mantra: N('Bandeaux d’alerte dans la boîte de réception, avant le clic.', SRC.mt.home),
      microsoft: C('Page de destination pédagogique et indices. Licence Plan 2 ou E5.', SRC.ms.lp),
    },
  },

  /* ---------- Sensibilisation ---------- */
  {
    id: 'tr-library', family: 'sensibilisation', key: true, label: 'Bibliothèque de formations',
    humely: A(ALL),
    cells: {
      knowbe4: C('Plus de 200 contenus (Foundation) ou plus de 1 000 (Advanced).', SRC.kb.pr),
      hoxhunt: A('Plus de 300 modules.', SRC.hx.sat),
      sosafe: C('Plus de 40 leçons (Core) ou plus de 75 (Advanced).', SRC.ss.pri),
      proofpoint: A('Nombre non publié.', SRC.pp.zg),
      cofense: N('« Bibliothèque de contenus » citée, sans détail.', SRC.cf.sat),
      mantra: A('Nombre non publié.', SRC.mt.ca),
      microsoft: C('Plus de 70 modules. Licence Plan 2 ou E5.', SRC.ms.tc),
    },
  },
  {
    id: 'tr-authoring', family: 'sensibilisation', key: true, label: 'Création de vos propres formations',
    humely: C(`${PRO} : Course Studio, avec génération par IA depuis une consigne ou un document.`),
    cells: {
      knowbe4: A('Import de vos contenus ; création par IA via AIDA.', SRC.kb.pr),
      hoxhunt: A('Content Studio et génération par IA.', SRC.hx.sat),
      sosafe: C('Leçons à partir de vos politiques, formule Advanced.', SRC.ss.pri),
      proofpoint: N(undefined, SRC.pp.zg),
      cofense: A('Création assistée par IA annoncée ; formule non précisée.', SRC.cf.sat),
      mantra: A('Cours personnalisables ou créés de zéro.', SRC.mt.ca),
      microsoft: N('Seul un lien vers une formation externe est documenté.', SRC.ms.tc),
    },
  },
  {
    id: 'tr-quiz', family: 'sensibilisation', label: 'Quiz et évaluations',
    humely: A(ALL),
    cells: {
      knowbe4: A(undefined, SRC.kb.pr),
      hoxhunt: A(undefined, SRC.hx.sat),
      sosafe: A('Évaluations des connaissances.', SRC.ss.sat),
      proofpoint: A('Évaluations adaptatives.', SRC.pp.ps),
      cofense: N('Quiz cités comme donnée de suivi seulement.', SRC.cf.plat),
      mantra: N(undefined, SRC.mt.ca),
      microsoft: N(undefined, SRC.ms.tc),
    },
  },
  {
    id: 'tr-interactive', family: 'sensibilisation', label: 'Formats interactifs',
    humely: A(`${ALL}. Création de cours interactifs : ${PRO}.`),
    cells: {
      knowbe4: A('Modules interactifs et jeux.', SRC.kb.lib),
      hoxhunt: A('Modules interactifs.', SRC.hx.sat),
      sosafe: C('Leçons interactives phishing et vishing, formule Advanced.', SRC.ss.pri),
      proofpoint: A('Formats variés ; types de jeux non précisés.', SRC.pp.zg),
      cofense: N(),
      mantra: A('Format conversationnel.', SRC.mt.ca),
      microsoft: N(undefined, SRC.ms.tc),
    },
  },
  {
    id: 'tr-assign', family: 'sensibilisation', label: 'Assignation individuelle et collective',
    humely: A(ALL),
    cells: {
      knowbe4: C('Groupes dynamiques limités en Foundation, illimités en Advanced.', SRC.kb.pr),
      hoxhunt: A('Par rôle, service ou site.', SRC.hx.sat),
      sosafe: I('Groupes synchronisés depuis l’annuaire ; assignation manuelle non décrite.', SRC.ss.int),
      proofpoint: A('Par risque, rôle et comportement.', SRC.pp.zg),
      cofense: N(),
      mantra: A(undefined, SRC.mt.ca),
      microsoft: C('Par personne, import CSV ou groupe. Licence Plan 2 ou E5.', SRC.ms.tc),
    },
  },
  {
    id: 'tr-trigger', family: 'sensibilisation', key: true, label: 'Formation déclenchée après un clic',
    humely: C(PRO),
    cells: {
      knowbe4: C('Orchestration par l’IA (AIDA), incluse dans SAT Advanced.', SRC.kb.aida),
      hoxhunt: A(undefined, SRC.hx.pt),
      sosafe: A('Formule non précisée.', SRC.ss.faq),
      proofpoint: A('Parcours adaptatifs.', SRC.pp.al),
      cofense: N(undefined, SRC.cf.sat),
      mantra: N(),
      microsoft: C('Pour les personnes qui ont cliqué ou saisi leurs identifiants. Licence Plan 2 ou E5.', SRC.ms.sim),
    },
  },
  {
    id: 'tr-reminders', family: 'sensibilisation', label: 'Relances automatiques',
    humely: C(PRO),
    cells: {
      knowbe4: A('E-mail, Teams, Slack, Google Chat.', SRC.kb.pr),
      hoxhunt: A('Relances et escalade aux managers.', SRC.hx.sat),
      sosafe: C('Rappels contextuels ; formule non explicite.', SRC.ss.hrm),
      proofpoint: N(undefined, SRC.pp.al),
      cofense: N(),
      mantra: N(undefined, SRC.mt.ca),
      microsoft: C('Hebdomadaires ou bihebdomadaires. Licence Plan 2 ou E5.', SRC.ms.eun),
    },
  },
  {
    id: 'tr-certs', family: 'sensibilisation', label: 'Certificats de fin de formation',
    humely: A(`${ALL} : PDF téléchargé par le collaborateur.`),
    cells: {
      knowbe4: N(), hoxhunt: N(), sosafe: N(), proofpoint: N(), cofense: N(), mantra: N(), microsoft: N(undefined, SRC.ms.tc),
    },
  },

  /* ---------- Risque humain ---------- */
  {
    id: 'risk-score', family: 'risque', key: true, label: 'Vue globale du risque humain',
    humely: A(`${ALL} : score global et sa tendance.`),
    cells: {
      knowbe4: A('Score de risque par personne, service et organisation.', SRC.kb.pr),
      hoxhunt: O('Module Secure Behavior Detection and Response.', SRC.hx.sbdr),
      sosafe: C('Human Security Index ; analyses détaillées en Advanced.', SRC.ss.hrm),
      proofpoint: O('Human Resilience Workbench, produit distinct.', SRC.pp.hrw),
      cofense: A('Scores de risque cités ; fonctionnement non décrit.', SRC.cf.sbm),
      mantra: N('Évaluation de maturité, pas de score de risque décrit.', SRC.mt.ca),
      microsoft: C('Récidivistes et taux de compromission prévu par modèle, pas de score par personne. Licence Plan 2 ou E5.', SRC.ms.ins),
    },
  },
  {
    id: 'risk-trend', family: 'risque', label: 'Évolution dans le temps',
    humely: A(ALL),
    cells: {
      knowbe4: A(undefined, SRC.kb.p),
      hoxhunt: O('Même module séparé.', SRC.hx.sbdr),
      sosafe: A('Suivi de la performance dans le temps (Core).', SRC.ss.pri),
      proofpoint: O('Human Resilience Workbench.', SRC.pp.hrw),
      cofense: N('Suivi des compétences, pas du risque.', SRC.cf.sat),
      mantra: N(undefined, SRC.mt.ca),
      microsoft: N('Pas de courbe dans le temps décrite.', SRC.ms.ins),
    },
  },
  {
    id: 'risk-actions', family: 'risque', key: true, label: 'Actions prioritaires',
    humely: C(`${PRO}, chaque action avec sa raison.`),
    cells: {
      knowbe4: N('Plans de remédiation cités ; pas de liste priorisée décrite.', SRC.kb.pr),
      hoxhunt: O('Comportements classés par score, module séparé.', SRC.hx.sbdr),
      sosafe: N('Actions ciblées citées, sans priorisation décrite.', SRC.ss.hrm),
      proofpoint: O('Groupes priorisés, Human Resilience Workbench.', SRC.pp.hrw),
      cofense: N(),
      mantra: N(),
      microsoft: C('Recommandations de simulations à lancer ; ordre de priorité non décrit.', SRC.ms.ins),
    },
  },
  {
    id: 'risk-groups', family: 'risque', label: 'Comparaison entre groupes',
    humely: C(PRO),
    cells: {
      knowbe4: A('Par personne, groupe et organisation.', SRC.kb.p),
      hoxhunt: O('Par service et fonction, module séparé.', SRC.hx.sbdr),
      sosafe: C('Analyses par service et fonction, formule Advanced.', SRC.ss.pri),
      proofpoint: O('Par service, Human Resilience Workbench.', SRC.pp.hrw),
      cofense: A('Par personne, équipe et organisation.', SRC.cf.sbm),
      mantra: A('Par service ou site.', SRC.mt.ps),
      microsoft: C('Par export, en ciblant des simulations par service.', SRC.ms.gs),
    },
  },
  {
    id: 'risk-privacy', family: 'risque', label: 'Résultats de groupe masqués sous un seuil',
    humely: A(`${ALL} : aucun palmarès individuel, seuil minimal avant affichage d’un groupe.`),
    cells: { knowbe4: N(), hoxhunt: N(), sosafe: N(), proofpoint: N(), cofense: N(), mantra: N(), microsoft: N() },
  },
  {
    id: 'risk-coaching', family: 'risque', label: 'Accompagnement individuel',
    humely: C(`${PRO}, réservé aux personnes habilitées.`),
    cells: { knowbe4: N(), hoxhunt: N(), sosafe: N(), proofpoint: N(), cofense: N(), mantra: N(), microsoft: N() },
  },
  {
    id: 'risk-exec', family: 'risque', key: true, label: 'Rapport pour la direction',
    humely: C(`${PRO} : Rapport direction en PDF et CSV.`),
    cells: {
      knowbe4: A('Rapports de direction.', SRC.kb.pr),
      hoxhunt: N(),
      sosafe: A('Rapports et preuves pour l’audit.', SRC.ss.pri),
      proofpoint: O('Tableaux de bord de direction, Human Resilience Workbench.', SRC.pp.hrw),
      cofense: A('Rapports pour le conseil d’administration.', SRC.cf.sat),
      mantra: N(),
      microsoft: N('Exports CSV et rapports d’administration seulement.', SRC.ms.ins),
    },
  },

  /* ---------- Administration ---------- */
  {
    id: 'adm-multi', family: 'administration', label: 'Gestion de plusieurs organisations',
    humely: C('Offre partenaires, activée cabinet par cabinet.'),
    cells: {
      knowbe4: O('Multi-locataire avec frais par locataire supplémentaire.', SRC.kb.pr),
      hoxhunt: N(),
      sosafe: C('1 instance (Core) ou 3 (Advanced).', SRC.ss.pri),
      proofpoint: N(),
      cofense: N(),
      mantra: N('Réseau de revendeurs cité, console non décrite.', SRC.mt.news),
      microsoft: N(),
    },
  },
  {
    id: 'adm-roles', family: 'administration', key: true, label: 'Rôles personnalisés et permissions fines',
    humely: C('Entreprise. Rôles standards dans toutes les offres.'),
    cells: {
      knowbe4: A('Accès délégués et granulaires.', SRC.kb.pr),
      hoxhunt: N(),
      sosafe: N(),
      proofpoint: N(),
      cofense: N(),
      mantra: N(),
      microsoft: N('Rôles Microsoft Entra prédéfinis ; rôles personnalisés non décrits.', SRC.ms.gs),
    },
  },
  {
    id: 'adm-audit', family: 'administration', key: true, label: 'Journal d’audit des actions d’administration',
    humely: A(`${ALL} en consultation ; export CSV : Entreprise.`),
    cells: {
      knowbe4: A(undefined, SRC.kb.pr),
      hoxhunt: N(), sosafe: N(), proofpoint: N(), cofense: N(), mantra: N(), microsoft: N(),
    },
  },
  {
    id: 'adm-sso', family: 'administration', label: 'Authentification unique (SSO)',
    humely: { s: 'soon', note: `Entreprise : ${AVAILABILITY.soon.toLowerCase()}, pas encore disponible.` },
    cells: {
      knowbe4: A('SSO/SAML dans toutes les formules ; périmètre administrateur non précisé.', SRC.kb.pr),
      hoxhunt: N(),
      sosafe: A('Connexion des collaborateurs ; périmètre administrateur non précisé.', SRC.ss.pri),
      proofpoint: N(),
      cofense: N(),
      mantra: N(),
      microsoft: A('Accès par les comptes Microsoft Entra ID de l’organisation.', SRC.ms.gs),
    },
  },
  {
    id: 'adm-ai', family: 'administration', label: 'Assistant IA',
    humely: A(`${AI_MONTHLY_REQUESTS.essentiel}, ${AI_MONTHLY_REQUESTS.pro} ou ${AI_MONTHLY_REQUESTS.entreprise.toLocaleString('fr-FR')} requêtes par mois selon l’offre.`),
    cells: {
      knowbe4: C('Agents IA (AIDA), inclus dans SAT Advanced.', SRC.kb.aida),
      hoxhunt: A('Génération de contenus par IA.', SRC.hx.sat),
      sosafe: C('Sofie Copilot, formule Advanced.', SRC.ss.sof),
      proofpoint: C('ThreatFlip, selon le palier Collaboration Security.', SRC.pp.htb),
      cofense: A('Annoncé ; formule non précisée.', SRC.cf.sat),
      mantra: A('Assistant conversationnel « Alex ».', SRC.mt.home),
      microsoft: N(),
    },
  },

  /* ---------- Sécurité des comptes ---------- */
  {
    id: 'acc-m365', family: 'comptes', key: true, label: 'Contrôles des comptes Microsoft 365',
    humely: C(`${SENTINEL} Plus de 25 contrôles, en lecture seule.`),
    cells: {
      knowbe4: N(), hoxhunt: N(), sosafe: N(), proofpoint: N(), cofense: N(), mantra: N(),
      microsoft: O('Microsoft Secure Score, fonction distincte non étudiée ici.'),
    },
  },
  {
    id: 'acc-ad', family: 'comptes', key: true, label: 'Contrôles Active Directory',
    humely: C(`${SENTINEL} Avec corrélation entre comptes cloud et locaux.`),
    cells: {
      knowbe4: A('PasswordIQ : mots de passe faibles, partagés ou exposés dans l’Active Directory. Comptes privilégiés non décrits.', SRC.kb.pr),
      hoxhunt: N(), sosafe: N(), proofpoint: N(), cofense: N(), mantra: N(),
      microsoft: O('Microsoft Defender for Identity, produit distinct.'),
    },
  },
  {
    id: 'acc-priv', family: 'comptes', label: 'Analyse des comptes privilégiés',
    humely: C(SENTINEL),
    cells: { knowbe4: N(), hoxhunt: N(), sosafe: N(), proofpoint: N(), cofense: N(), mantra: N(), microsoft: N() },
  },
  {
    id: 'acc-proof', family: 'comptes', label: 'Constats avec preuves, recommandations et export',
    humely: C(`${SENTINEL} Export CSV.`),
    cells: { knowbe4: N(), hoxhunt: N(), sosafe: N(), proofpoint: N(), cofense: N(), mantra: N(), microsoft: N() },
  },

  /* ---------- Expérience collaborateur ---------- */
  {
    id: 'xp-noaccount', family: 'experience', key: true, label: 'Accès sans compte à créer',
    humely: A(`${ALL} : un lien personnel suffit.`),
    cells: {
      knowbe4: N(undefined, SRC.kb.pr),
      hoxhunt: A('« Aucun compte requis ».', SRC.hx.sat),
      sosafe: N('Connexion par SSO décrite.', SRC.ss.pri),
      proofpoint: N(),
      cofense: N(),
      mantra: N('Diffusion dans Teams, Slack ou le navigateur.', SRC.mt.ca),
      microsoft: N('Les collaborateurs sont des utilisateurs Microsoft 365.', SRC.ms.gs),
    },
  },
  {
    id: 'xp-space', family: 'experience', label: 'Espace personnel du collaborateur',
    humely: A(ALL),
    cells: {
      knowbe4: A('Application mobile pour les apprenants.', SRC.kb.pr),
      hoxhunt: N(),
      sosafe: N(),
      proofpoint: A('Tableaux de bord de progression.', SRC.pp.zg),
      cofense: N(),
      mantra: A('Portail utilisateur.', SRC.mt.ps),
      microsoft: N(),
    },
  },
  {
    id: 'xp-motivation', family: 'experience', label: 'Motivation : points, badges, défis',
    humely: A(`${ALL} : XP, badges et défis.`),
    cells: {
      knowbe4: A('Jeux de formation ; points et classements non décrits.', SRC.kb.lib),
      hoxhunt: A(undefined, SRC.hx.sat),
      sosafe: A('Badges, défis, progression.', SRC.ss.sat),
      proofpoint: A('Engagement « gamifié ».', SRC.pp.zg),
      cofense: N(),
      mantra: A('Portail « gamifié ».', SRC.mt.ps),
      microsoft: N(),
    },
  },
  {
    id: 'xp-optin', family: 'experience', key: true, label: 'Classement sur adhésion volontaire',
    humely: C(`${PRO} : Cyber League, pour qui choisit d’y participer.`),
    cells: {
      knowbe4: N(),
      hoxhunt: A('Classements optionnels.', SRC.hx.sat),
      sosafe: N(), proofpoint: N(), cofense: N(), mantra: N(), microsoft: N(),
    },
  },
];

export const LIMITS = [
  'Les informations viennent des pages publiques officielles de chaque éditeur, lues le 7 décembre 2026. Les centres d’aide de KnowBe4, Hoxhunt et SoSafe refusent la lecture automatisée : leurs documentations détaillées n’ont pas été consultées.',
  '« Non documenté » signifie que la fonction n’a pas été trouvée sur ces pages. Elle peut exister.',
  'Les formules et les licences diffèrent d’un éditeur à l’autre : un prix ne se compare qu’à périmètre égal. Microsoft facture une licence de sécurité de messagerie complète ; KnowBe4 affiche un prix en dollars pour un engagement de 3 ans.',
  'Une fonction décrite par un éditeur n’a pas été testée par Humely. Signalez-nous toute erreur : nous corrigerons.',
];
