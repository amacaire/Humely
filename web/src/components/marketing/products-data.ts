import { Activity, GraduationCap, Radar, Target } from 'lucide-react';
import type { ProductDef } from './ProductSection';
import { SENTINEL_AVAILABILITY } from '../../lib/commercial/catalog';

/**
 * The four Humely products as presented on the landing page. Every feature below comes from what the application
 * itself says and does (menu entries and page descriptions explored on 2026-11-06, `docs/integrations/sentinel.md`,
 * `api/src/sentinel/engine/rules.ts`, `lib/pricing.ts`). Nothing here describes a planned feature. Sentinel carries
 * the project's own reservation: it has never run on a real tenant, so it is presented as new, read-only, and without
 * any promise of security or compliance.
 */

export const PRODUCT_ORDER = ['simulation', 'sensibilisation', 'risque-humain', 'sentinel'] as const;

export const PRODUCTS: ProductDef[] = [
  {
    id: 'simulation',
    tone: 'rose',
    icon: Target,
    name: 'Simulation',
    role: 'Repérer',
    title: 'Découvrez comment vos équipes réagissent, sans attendre la vraie attaque.',
    lead: 'Une attaque de phishing réussit quand un message crédible arrive au mauvais moment. Humely Simulation envoie à vos équipes de faux messages réalistes, observe ce qui se passe et explique à chacun ce qu’il fallait repérer. Vous savez où vous en êtes, sans que personne soit pris en faute.',
    features: [
      { title: 'Des modèles prêts à l’emploi', text: '20 modèles qui contiennent déjà l’e-mail, la page affichée après le clic, les indices à repérer et le quiz. Prévisualisez sans rien envoyer.' },
      { title: 'Vos propres scénarios', text: 'Un éditeur visuel pour construire l’e-mail ou la page, ou une description en langage courant pour que l’IA propose un premier brouillon.' },
      { title: 'Une explication au moment du clic', text: 'Le message est rejoué tel qu’il a été reçu et les signaux à vérifier sont nommés : où regarder, pourquoi c’est suspect, quel risque, quoi faire.' },
      { title: 'Des campagnes qui se répètent', text: 'Planifiez, ou automatisez : Humely choisit le scénario et la difficulté selon vos résultats, et peut vous demander votre accord avant l’envoi.' },
    ],
    benefits: [
      'Un état des lieux réel : ouvertures, clics, saisies d’identifiants et signalements, par campagne, sur la période et le périmètre de votre choix.',
      'Un apprentissage immédiat et sans reproche : chaque clic mène à une explication, jamais à une sanction.',
      'Moins de relances à votre charge : les campagnes peuvent se répéter sans que vous les relanciez.',
    ],
    connects: {
      text: 'Ce que révèle une simulation décide de la formation à assigner, et nourrit le suivi du risque humain.',
      links: [{ href: '#sensibilisation', label: 'Sensibilisation' }, { href: '#risque-humain', label: 'Risque humain' }],
    },
    cta: { href: '/produits/simulation', label: 'Découvrir Humely Simulation' },
    main: 'post-simulation',
    gallery: ['campaign-library', 'simulation-report'],
    panel: [
      { title: 'Campagnes', text: 'Préparez, lancez et suivez vos simulations.' },
      { title: 'Automatisation', text: 'Des campagnes à intervalle régulier, avec le scénario et la difficulté choisis selon vos résultats.' },
      { title: 'Modèles de campagnes', text: 'Des simulations prêtes à l’emploi, prévisualisables sans rien envoyer.' },
      { title: 'Pages de simulation', text: 'La page affichée juste après un clic, avant la révélation pédagogique.' },
    ],
    panelCaption: 'Les rubriques du menu Simulateur.',
  },
  {
    id: 'sensibilisation',
    tone: 'sky',
    icon: GraduationCap,
    name: 'Sensibilisation',
    role: 'Renforcer',
    title: 'Des formations courtes, adaptées à ce que chacun a besoin d’apprendre.',
    lead: 'Une formation annuelle identique pour tous s’oublie vite. Humely Sensibilisation réunit une bibliothèque de cours prêts à l’emploi, un studio pour créer les vôtres et l’assignation de chaque formation à ceux qui en ont besoin, avec rappels et suivi.',
    features: [
      { title: 'Une bibliothèque de cours', text: 'Des cours courts classés par thème et par niveau : authentification multifacteur, e-mails de phishing, mots de passe, ingénierie sociale. Durée et niveau sont affichés avant d’assigner.' },
      { title: 'Un studio pour créer vos cours', text: 'Diaporamas, quiz, e-mail interactif, enquête dans une messagerie simulée, jeu d’association, simulateur de mot de passe. Un aperçu avant publication.' },
      { title: 'Une assignation sans liste à tenir', text: 'À des personnes ou à des groupes, ou par un programme qui assigne à intervalle régulier selon les résultats de chacun. Les rappels ne partent que pour ceux qui n’ont pas terminé.' },
      { title: 'Un suivi, et une preuve', text: 'Le rapport de formation montre qui a terminé, qui n’a pas commencé et avec quelle note ; un certificat PDF est remis à la personne.' },
    ],
    benefits: [
      'Des collaborateurs sans compte à créer : un lien personnel suffit pour accéder à leur espace.',
      'Une culture qui se construit dans la durée : XP, badges et défis donnent envie de revenir ; la Cyber League, réservée à l’offre Pro, repose sur le volontariat.',
      'Des messages à votre image : l’expéditeur, l’objet et le contenu des e-mails d’invitation et de rappel se personnalisent.',
    ],
    connects: {
      text: 'Les formations sont assignées à partir de ce que révèlent vos simulations, et leurs résultats alimentent le suivi du risque humain.',
      links: [{ href: '#simulation', label: 'Simulation' }, { href: '#risque-humain', label: 'Risque humain' }],
    },
    cta: { href: '/produits/sensibilisation', label: 'Découvrir Humely Sensibilisation' },
    main: 'course-detail',
    gallery: ['training-report', 'program-automation'],
    panel: [
      { title: 'Bibliothèque de formations', text: 'Des cours prêts à l’emploi, à assigner en quelques clics.' },
      { title: 'Mes formations', text: 'Les cours créés par votre organisation : brouillons, cours publiés et cours archivés.' },
      { title: 'Rapport de formation', text: 'Où en sont vos équipes : qui a terminé, qui n’a pas commencé, avec quelle note.' },
      { title: 'Programmes de formation', text: 'Des formations assignées à intervalle régulier, choisies selon les résultats de chacun.' },
    ],
    panelCaption: 'Les rubriques du menu Académie.',
    imageLeft: true,
  },
  {
    id: 'risque-humain',
    tone: 'amber',
    icon: Activity,
    name: 'Risque humain',
    role: 'Piloter',
    title: 'Sachez où agir en priorité, et si cela fonctionne.',
    lead: 'Un taux de clic ne dit ni qui progresse, ni sur quoi insister. Humely Risque humain relie les comportements observés dans vos simulations et vos formations, les regroupe en indicateurs lisibles et vous dit quoi faire en premier, avec les chiffres qui justifient chaque recommandation.',
    features: [
      { title: 'Une vue d’ensemble dans le temps', text: 'Le risque comportemental observé, ce qui le fait varier, et son évolution comparée sur 30 jours, 90 jours, 180 jours ou un an.' },
      { title: 'Des actions prioritaires', text: 'Quoi faire pour réduire le risque, dans quel ordre et pour combien de personnes. Chaque action indique les chiffres qui la déclenchent.' },
      { title: 'Un accompagnement individuel', text: 'Qui a besoin d’un accompagnement, sur quel comportement, avec quelle action : le niveau de risque de chacun, sa fiabilité et ses progrès, pour les personnes habilitées.' },
      { title: 'Des groupes comparables', text: 'Comparez vos équipes. Un groupe n’a de score qu’à partir de 5 personnes mesurées par défaut, pour que personne ne soit identifiable.' },
    ],
    benefits: [
      'Une lecture que votre direction comprend : des bandes (solide, à pratiquer, à renforcer) plutôt qu’un score brut.',
      'Une priorité, pas dix recommandations génériques : chaque action est reliée aux données qui la justifient.',
      'Une confidentialité intégrée au calcul : le seuil de groupe s’applique avant l’affichage d’un chiffre, pas après.',
      'Une mesure de l’effet de vos formations : une réduction du risque n’est annoncée que si les données avant et après sont suffisantes.',
    ],
    connects: {
      text: 'Ses indicateurs reposent sur le comportement observé dans vos simulations et vos formations. Trente jours après une formation, il compare le risque avant et après, quand les données suffisent.',
      links: [{ href: '#simulation', label: 'Simulation' }, { href: '#sensibilisation', label: 'Sensibilisation' }],
    },
    cta: { href: '/produits/risques-humains', label: 'Découvrir Humely Risque humain' },
    main: 'risk-overview',
    gallery: ['risk-actions', 'risk-people'],
    panel: [
      { title: 'Vue d’ensemble', text: 'Le risque comportemental observé dans vos simulations et formations, ce qui le fait varier, et quoi faire en priorité.' },
      { title: 'Actions prioritaires', text: 'Quoi faire, dans quel ordre et pour combien de personnes.' },
      { title: 'Accompagnement individuel', text: 'Le besoin d’accompagnement de chacun, le comportement à travailler et ses progrès — réservé aux personnes habilitées, sous journal d’audit.' },
      { title: 'Risque par groupe', text: 'Comparez vos équipes sans qu’aucune personne soit identifiable.' },
    ],
    panelCaption: 'Les rubriques du menu Risque humain.',
  },
  {
    id: 'sentinel',
    tone: 'cyan',
    icon: Radar,
    name: 'Sentinel',
    role: 'Vérifier',
    title: 'Voyez l’état de sécurité de vos comptes, et ce qui mérite d’être traité en premier.',
    lead: 'Un clic ne fait pas les mêmes dégâts sur tous les comptes. Humely Sentinel observe vos identités Microsoft 365 et Active Directory en lecture seule : il montre ce qui a été vérifié, ce qui ne peut pas l’être, et par quoi commencer.',
    features: [
      { title: 'Des constats avec leur preuve', text: 'Chaque contrôle indique ce qu’il a observé. Filtrez par sévérité, par catégorie ou par environnement (cloud, local, hybride) et exportez en CSV.' },
      { title: 'Plus de vingt-cinq contrôles', text: 'Authentification multifacteur, comptes privilégiés, comptes inactifs, réglages à risque d’Active Directory, cohérence entre le cloud et le local.' },
      { title: 'Des recommandations ordonnées', text: 'Quoi faire, dans quel ordre, à partir des constats ouverts. Chaque recommandation repose sur des constats réels.' },
      { title: 'Ce qui n’est pas vérifiable, dit tel quel', text: 'Sans permission, licence ou donnée suffisante, un contrôle s’affiche « non vérifiable ». Un constat ne disparaît que si une collecte complète ne le voit plus.' },
    ],
    benefits: [
      'Une lecture seule stricte : aucune modification chez vous, aucun mot de passe lu, aucune remédiation automatique.',
      'Les comptes qui comptent le plus en premier : administrateurs, comptes privilégiés, comptes inactifs.',
      'Un seul endroit pour le cloud et le local : les comptes Microsoft 365 et Active Directory restent distincts, rapprochés par leurs identifiants techniques de synchronisation.',
    ],
    connects: {
      text: 'Les trois autres produits regardent les comportements ; Sentinel regarde les comptes. C’est un regard complémentaire, pas un score supplémentaire.',
      links: [{ href: '#risque-humain', label: 'Risque humain' }, { href: '#simulation', label: 'Simulation' }],
    },
    cta: { href: '/produits/sentinel', label: `Découvrir Humely Sentinel (${SENTINEL_AVAILABILITY.toLowerCase()})` },
    main: 'sentinel-overview',
    gallery: ['sentinel-findings', 'sentinel-privileged'],
    panel: [
      { title: 'Vue d’ensemble', text: 'Ce qui a été vérifié, ce qui ne peut pas l’être, et quoi faire en premier.' },
      { title: 'Constats', text: 'Ce que les contrôles ont observé, avec la preuve. Export en CSV.' },
      { title: 'Recommandations', text: 'Quoi faire, dans quel ordre, à partir des constats ouverts.' },
      { title: 'Comptes privilégiés', text: 'Les comptes détenant un rôle d’annuaire suivi ou membres d’un groupe sensible.' },
      { title: 'Corrélations', text: 'Quels comptes cloud et locaux appartiennent à la même personne.' },
    ],
    panelCaption: 'Les rubriques du menu Sentinel.',
    imageLeft: true,
    isNew: true,
  },
];
