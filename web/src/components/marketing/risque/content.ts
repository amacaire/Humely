import type { AssetKey } from '../../../lib/marketing-assets';

/**
 * Copy of the Humely Risque humain page. Every statement is checked against the product (docs/product/human-risk-management.md
 * and the code, 2026-12-06):
 * - maturity /100 = 100 − the HRM_V1 risk index, three bands (À renforcer < 50, À pratiquer 50–74, Solide ≥ 75), four
 *   behaviours, reliability of the measure, periods 30 j / 90 j / 180 j / 1 an, population = organisation or a group;
 * - priority actions: deterministic rules (no AI), each with its figures, an expected effect never promised, « comment
 *   vérifier », priority = gravity × impact × confidence × reach, four bands; ignored 30 days, resolved when no longer true;
 * - observed effects after training (cases, average change, method and limits), never a projection;
 * - collective threshold 3–50, 5 by default, server side, plus complementary suppression by difference; individual
 *   evaluations need the `risk.individual.view` permission (the Analyst role does not have it), consultations audited;
 * - Essentiel keeps the global maturity and its trend; the detail (behaviours, actions, groups, individual, interventions,
 *   direction report) is Pro (`risk.detail`); the trial has everything.
 */

export const REASSURANCE = ['Calculé à partir de vos simulations et de vos formations', 'Chiffres collectifs protégés par un seuil de personnes', 'Essai de 14 jours sans carte bancaire'];

export const SECTIONS = [
  { id: 'methode', label: 'La méthode' },
  { id: 'vue-ensemble', label: 'Vue d’ensemble' },
  { id: 'groupes', label: 'Groupes' },
  { id: 'actions', label: 'Actions' },
  { id: 'confidentialite', label: 'Confidentialité' },
  { id: 'profils', label: 'Pour qui' },
  { id: 'faq', label: 'FAQ' },
];

/** The isolated figures a team usually has, and the questions they leave open (no numbers: an illustration of kinds). */
export const FRAGMENTS = ['E-mails envoyés', 'Clics sur la dernière campagne', 'Formations terminées', 'Campagne de mars', 'Identifiants saisis', 'Taux de participation'];
export const QUESTIONS = [
  { q: 'Quels comportements posent vraiment problème ?', a: 'Quatre comportements mesurés, chacun avec son constat chiffré.' },
  { q: 'Les équipes progressent-elles ?', a: 'Une courbe de maturité, de 30 jours à un an.' },
  { q: 'Quels groupes accompagner d’abord ?', a: 'Les groupes comparés sur la même échelle.' },
  { q: 'Que faire maintenant, et est-ce que ça a marché ?', a: 'Des actions classées, puis les effets observés.' },
];

/** The method, as a sticky stage: one real screen per step. */
export const METHOD: { index: string; verb: string; title: string; text: string; asset: AssetKey; label: string }[] = [
  { index: '01', verb: 'Observer', title: 'Partir de ce que vos équipes font vraiment', label: 'Pourquoi ? · les quatre comportements', asset: 'rh-behaviours', text: 'Clics, identifiants saisis, signalements, formations terminées : chaque simulation et chaque formation alimente la mesure, sans saisie de votre part.' },
  { index: '02', verb: 'Comprendre', title: 'Voir où le risque se concentre', label: 'Groupes · comparaison', asset: 'rh-groups', text: 'Quatre comportements, des groupes comparés sur la même échelle, une tendance plutôt qu’une photo : vous savez sur quoi et pour qui insister.' },
  { index: '03', verb: 'Agir', title: 'Recevoir une priorité, pas une liste', label: 'Actions prioritaires', asset: 'rh-actions', text: 'Chaque action dit ce qui a été observé, pourquoi c’est important et comment vérifier qu’elle a fonctionné. Un clic ouvre le programme de formation ou la campagne prérempli.' },
  { index: '04', verb: 'Mesurer', title: 'Constater ce qui a changé', label: 'Ce que les interventions ont produit', asset: 'rh-effects', text: 'Après une formation, Humely compare avant et après pour les personnes concernées : nombre de cas, évolution moyenne, méthode et limites. Une évolution observée, jamais une projection.' },
];

export const READING_RULES = [
  { title: '0 ne veut pas dire « aucun risque »', text: 'Sans simulation, rien n’est affiché : « pas assez de données » n’est jamais confondu avec un bon ou un mauvais score.' },
  { title: 'Un clic isolé ne fait pas un risque', text: 'Les résultats sont lissés et pondérés par leur fiabilité : une seule erreur ne fait pas basculer une personne.' },
  { title: 'Une évolution, seulement si elle est comparable', text: 'Tant que deux mesures fiables ne sont pas réunies, l’écran l’écrit : « Pas encore comparable ».' },
];

export const ACTION_POINTS = [
  { title: 'Ce qui a été observé', text: 'Le constat chiffré qui déclenche l’action, et le nombre de personnes concernées.' },
  { title: 'Pourquoi c’est important', text: 'Le risque derrière le chiffre, en une phrase.' },
  { title: 'L’effet attendu, non garanti', text: 'Ce que l’action vise, sans promesse.' },
  { title: 'Comment vérifier', text: 'La situation d’aujourd’hui et ce qui doit changer pour que le constat disparaisse.' },
];

export const PROFILES = [
  { who: 'RSSI', lead: 'Savoir où porter l’effort.', points: ['Les comportements à risque, chiffrés', 'Une priorité justifiée par les données', 'Le suivi des actions engagées', 'L’accompagnement individuel, avec la permission dédiée'] },
  { who: 'DSI', lead: 'Une lecture structurée, sans tableur.', points: ['Simulations et formations réunies dans une même mesure', 'Une tendance par organisation ou par groupe', 'Des actions qui ouvrent directement le bon écran'] },
  { who: 'Direction', lead: 'Une vue claire de la tendance.', points: ['Une maturité en trois niveaux, lisible sans expertise', 'Le Rapport direction : un PDF agrégé, sans donnée individuelle', 'Les efforts de sensibilisation et leurs effets observés'] },
  { who: 'RH et formation', lead: 'Selon les droits que vous leur donnez.', points: ['Les besoins d’accompagnement par groupe', 'Des formations orientées vers les bons comportements', 'Une démarche d’accompagnement, pas de sanction'] },
];

export const SIBLINGS = [
  { verb: 'Repérer', name: 'Humely Simulation', text: 'Les campagnes de phishing simulées qui alimentent la mesure.', href: '/produits/simulation', accent: '#e11d48' },
  { verb: 'Renforcer', name: 'Humely Sensibilisation', text: 'Les formations vers lesquelles les actions prioritaires vous orientent.', href: '/produits/sensibilisation', accent: '#0369a1' },
  { verb: 'Vérifier', name: 'Humely Sentinel', text: 'La sécurité des comptes Microsoft 365 et Active Directory. Disponible à la commercialisation.', href: '/produits/sentinel', accent: '#0e7490' },
];

export const FAQ = [
  { q: 'Qu’est-ce que le risque humain en cybersécurité ?', a: 'C’est la part du risque qui dépend des réactions des personnes : cliquer sur un lien piégé, saisir ses identifiants sur une fausse page, ne pas signaler un message suspect. Humely Risque humain le mesure à partir de comportements observés en simulation et en formation, pour savoir où accompagner.' },
  { q: 'Quelle différence entre un taux de clic et un indicateur de risque humain ?', a: 'Un taux de clic décrit une campagne, un jour donné. La maturité de Humely réunit quatre comportements (reconnaître les leurres, protéger ses identifiants, signaler les menaces, se former et progresser), suit leur évolution dans le temps et indique sa propre fiabilité.' },
  { q: 'Quelles données Humely utilise-t-il ?', a: 'Les résultats de vos simulations de phishing (clic, saisie d’identifiants, signalement) et de vos formations (assignées, terminées, résultats). La mesure se met à jour après chaque campagne et chaque formation terminée, et chaque nuit. Elle ne rend pas compte d’incidents réels.' },
  { q: 'Comment suivre l’évolution du risque ?', a: 'La vue d’ensemble montre la courbe de maturité sur 30 jours, 90 jours, 180 jours ou un an, pour l’organisation ou un groupe, avec les jours de campagne et les interventions repérés. Une évolution n’est annoncée que lorsque deux mesures fiables sont comparables.' },
  { q: 'Peut-on comparer différents groupes ?', a: 'Oui, sur la même échelle de 0 à 100, avec leur évolution, le comportement à travailler et la couverture. Un groupe qui n’a pas assez de personnes mesurées n’est pas comparé : seule la raison est affichée.' },
  { q: 'Comment fonctionne le seuil minimal de cinq personnes ?', a: 'En dessous de ce nombre de personnes mesurées, aucun chiffre collectif n’est affiché, pour un groupe comme pour l’organisation, y compris dans les exports. Le seuil est de 5 par défaut, réglable de 3 à 50. Un groupe est aussi masqué si on pouvait retrouver ses résultats par différence avec d’autres chiffres. Ce seuil limite le risque d’identification ; il ne garantit pas à lui seul un anonymat absolu.' },
  { q: 'Qui peut consulter les informations individuelles ?', a: 'Seules les personnes qui ont la permission dédiée aux évaluations individuelles. Le rôle Analyste, par exemple, suit la maturité, les comportements et les groupes sans voir les évaluations nominatives ; sans cette permission, la fiche affiche « Accès réservé ».' },
  { q: 'Les accès individuels sont-ils tracés ?', a: 'Oui. Chaque consultation d’une liste ou d’une fiche individuelle est inscrite au journal d’audit, avec la date et l’auteur, de même que les exports du rapport de risque.' },
  { q: 'Comment les actions prioritaires sont-elles déterminées ?', a: 'Par des règles fixes et documentées, sans IA : chaque action part d’un constat chiffré. Sa priorité combine la gravité, la part du score en jeu, la confiance dans la mesure et le nombre de personnes concernées. Le calcul est expliqué dans le produit.' },
  { q: 'Faut-il utiliser Simulation et Sensibilisation pour profiter de Risque humain ?', a: 'La mesure part des simulations : sans simulation, rien n’est affiché. Les formations enrichissent le comportement « se former et progresser » et permettent de constater les effets après une intervention.' },
  { q: 'Comment démarrer avec Humely ?', a: 'Essayez Humely 14 jours sans carte bancaire, avec tout le produit. Lancez une première simulation : la maturité s’affiche dès que suffisamment de personnes sont mesurées. L’offre Essentiel donne la maturité globale et sa tendance ; le détail (comportements, actions, groupes, accompagnement individuel, rapport direction) fait partie de l’offre Pro.' },
];
