import type { AssetKey } from '../../../lib/marketing-assets';

/**
 * Copy of the Humely Sensibilisation page. Every statement is checked against the application (2026-12-06):
 * - catalogue: 9 published Humely courses, 4 to 14 minutes, themes below (`training_modules`, scope PLATFORM);
 * - formats: organisations add Texte, Vidéo, Document, Checklist, Question (choix, vrai/faux, remise en ordre) and
 *   Éléments à relier (`addableGroups('organization')`); the interactive exercises (e-mail à analyser, enquête boîte mail,
 *   scénario à choix, jeu d'association, simulateur de mot de passe) are built by Humely and come with its courses;
 * - Course Studio, programmes automatiques and Cyber League are Pro (`PLAN_ENTITLEMENTS`), the trial has everything;
 * - rules (`TrainingSettings`): minimum score, minimum reading time per slide, reminders every 1 to 30 days, mandatory
 *   courses assigned to every new employee; best attempt counts; certificate PDF for the learner only;
 * - learner access: personal link, no account, link requested again from /mon-espace.
 */

export const REASSURANCE = ['Sans compte ni mot de passe pour vos collaborateurs', 'Des formations Humely de 4 à 14 minutes', 'Essai de 14 jours sans carte bancaire'];

export const PROBLEMS = [
  {
    title: 'Une formation vite oubliée',
    before: 'Un module suivi une fois par an ne dit rien de ce qu’il en reste six mois plus tard.',
    after: 'Des formations courtes, réparties dans l’année, et un rappel tant que ce n’est pas terminé.',
  },
  {
    title: 'Le même contenu pour tout le monde',
    before: 'Celui qui repère déjà les faux liens et celui qui vient de cliquer reçoivent le même module.',
    after: 'La formation part à ceux qui en ont besoin : une personne, un groupe, ou ceux qui ne l’ont pas encore réussie.',
  },
  {
    title: 'Une vision limitée des progrès',
    before: 'Savoir qu’un module a été ouvert ne dit pas ce qui a été compris.',
    after: 'Une note par personne, les questions qui posent problème, et l’évolution suivie avec Humely Risque humain.',
  },
];

/** The formats tab stage: one real capture each (previews of a Humely course, as the learner sees it). */
export const FORMATS: { key: string; tab: string; verb: string; title: string; text: string; asset: AssetKey }[] = [
  { key: 'email', tab: 'E-mail à analyser', verb: 'Repérer', asset: 'sen-hotspot', title: 'Un vrai faux e-mail, à examiner de près.', text: 'Le collaborateur clique sur les passages qui l’interpellent. Chaque clic lui dit si c’est un indice, et pourquoi. À la fin, les indices manqués s’affichent avec leur explication.' },
  { key: 'scenario', tab: 'Mise en situation', verb: 'Décider', asset: 'sen-scenario', title: 'Une situation où chaque choix compte.', text: 'Un appel, un message, une relance : le collaborateur décide étape par étape. Chaque choix a sa conséquence et son explication, jusqu’au bon réflexe.' },
  { key: 'inbox', tab: 'Enquête boîte mail', verb: 'Enquêter', asset: 'sen-inbox', title: 'Une boîte de réception à passer au crible.', text: 'Cinq messages, un seul frauduleux. Ouvrir chacun, inspecter les liens et les pièces jointes, puis signaler le bon. Rien n’est réellement envoyé.' },
  { key: 'question', tab: 'Question', verb: 'Vérifier', asset: 'sen-quiz', title: 'Des questions qui expliquent.', text: 'Choix unique, choix multiple, vrai ou faux, remise en ordre. La bonne réponse et son explication arrivent juste après la réponse, qu’elle soit juste ou non.' },
  { key: 'texte', tab: 'Texte', verb: 'Comprendre', asset: 'sen-slide', title: 'L’essentiel, en quelques écrans.', text: 'Des textes courts, des points à retenir, des conseils, un récapitulatif. Vous pouvez imposer un temps de lecture minimal sur chaque diapositive.' },
];

export const MORE_FORMATS = ['Vidéo', 'Document PDF', 'Checklist', 'Éléments à relier', 'Jeu d’association', 'Simulateur de mot de passe'];

export const THEMES = ['Phishing', 'Fondamentaux', 'Mots de passe', 'Authentification (MFA)', 'Ingénierie sociale', 'Fraude au président et faux RIB'];

export const CREATE_WAYS = [
  { title: 'Partir d’un modèle', text: 'Copiez une formation Humely et adaptez-la : textes, questions, exemples. Ses exercices interactifs viennent avec elle.' },
  { title: 'Créer avec l’IA', text: 'Décrivez le sujet, ou joignez votre politique de sécurité. L’IA propose un brouillon ; vous gardez ce qui vous convient. Rien n’est publié sans vous.' },
  { title: 'Page blanche', text: 'Textes, vidéos, documents, checklists, questions et éléments à relier, dans l’ordre que vous choisissez.' },
];

/** The sticky stage: from a course to the people who need it. */
export const DELIVERY: { index: string; title: string; text: string; asset: AssetKey; label: string; pro?: true }[] = [
  { index: '01', title: 'Assigner en quelques clics', label: 'Assigner une formation', asset: 'sen-assign', text: 'Une personne, un groupe ou tout le personnel, avec une échéance si besoin. Chacun reçoit son lien personnel par e-mail, et personne ne reçoit deux fois la même formation.' },
  { index: '02', title: 'Automatiser le rythme', label: 'Nouveau programme de formation', asset: 'sen-program', pro: true, text: 'Un programme assigne, à intervalle régulier, une formation que chacun n’a pas encore réussie. Vous choisissez les formations ou laissez Humely choisir, et vous pouvez valider chaque cycle avant l’envoi.' },
  { index: '03', title: 'Fixer les règles une fois', label: 'Règles de formation', asset: 'sen-settings', text: 'Une note minimale pour valider, un temps de lecture par diapositive, des rappels automatiques pour ceux qui n’ont pas terminé, et des formations obligatoires assignées dès l’arrivée d’un nouvel employé.' },
  { index: '04', title: 'Suivre sans tableur', label: 'Rapport de formation', asset: 'sen-report', text: 'Qui a terminé, qui n’a pas commencé, qui est en retard, avec quelle note. La meilleure tentative compte, et une relance part en un clic.' },
];

export const READINGS = [
  { level: 'Suivre la réalisation', where: 'Humely Sensibilisation', text: 'Formations terminées, en cours, en retard, personnes à relancer. Par personne et par formation, exportable en CSV.' },
  { level: 'Comprendre les résultats', where: 'Humely Sensibilisation', text: 'La répartition des notes et les questions les plus difficiles, formation par formation, pour savoir quoi reprendre.' },
  { level: 'Piloter le risque humain', where: 'Humely Risque humain', text: 'Les formations réussies comptent parmi les signaux, avec les simulations, pour suivre la vigilance de vos équipes dans le temps.', href: '/produits/risques-humains' },
];

export const LEARNER_POINTS = [
  { title: 'Un lien, pas de mot de passe', text: 'Le lien personnel arrive par e-mail. S’il se perd, il se redemande en un instant depuis la page Mon espace.' },
  { title: 'Une chose à la fois', text: 'Son espace met en avant la prochaine formation et son échéance, puis tout ce qui est déjà fait.' },
  { title: 'Le droit de recommencer', text: 'Refaire une formation ne fait jamais baisser la note : c’est la meilleure tentative qui compte.' },
  { title: 'Une preuve à garder', text: 'À la fin d’une formation réussie, un certificat PDF à télécharger.' },
];

export const SIBLINGS = [
  { verb: 'Repérer', name: 'Humely Simulation', text: 'Des campagnes de phishing simulées. Une formation peut être proposée à ceux qui cliquent.', href: '/produits/simulation', accent: '#e11d48' },
  { verb: 'Piloter', name: 'Humely Risque humain', text: 'Les comportements de vos équipes, suivis dans le temps, et où agir en premier.', href: '/produits/risques-humains', accent: '#b45309' },
  { verb: 'Vérifier', name: 'Humely Sentinel', text: 'La sécurité des comptes Microsoft 365 et Active Directory. Disponible à la commercialisation.', href: '/produits/sentinel', accent: '#0e7490' },
];

export const FAQ = [
  { q: 'Qu’est-ce que Humely Sensibilisation ?', a: 'La plateforme de formation et de sensibilisation à la cybersécurité de Humely : des formations courtes et interactives, prêtes à l’emploi ou créées par vous, assignées à vos collaborateurs et suivies jusqu’à leur réussite.' },
  { q: 'Mes collaborateurs doivent-ils créer un compte ?', a: 'Non. Chacun reçoit un lien personnel par e-mail et ouvre ses formations sans mot de passe. Si le lien est perdu, il en redemande un depuis la page Mon espace, avec son adresse professionnelle.' },
  { q: 'Quels formats de formation sont proposés ?', a: 'Des textes, des questions (choix unique, choix multiple, vrai ou faux, remise en ordre), des vidéos, des documents PDF, des checklists et des éléments à relier. S’y ajoutent des exercices interactifs conçus par Humely : e-mail à analyser, enquête dans une boîte mail, scénario à choix, jeu d’association et simulateur de mot de passe.' },
  { q: 'Peut-on créer ses propres formations ?', a: 'Oui, avec l’offre Pro. Vous partez d’une formation Humely que vous adaptez, d’un brouillon proposé par l’IA à partir d’un sujet ou d’un document, ou d’une page blanche. Rien n’est publié sans votre accord.' },
  { q: 'Comment assigner une formation ?', a: 'À des personnes choisies, à des groupes ou à tout le personnel, avec une échéance si besoin. Chacun reçoit son lien par e-mail. Les formations que vous déclarez obligatoires sont assignées automatiquement à chaque nouvel employé.' },
  { q: 'Les relances sont-elles automatiques ?', a: 'Oui, si vous les activez : un rappel part aux personnes qui n’ont pas terminé, à la fréquence choisie, de chaque jour à tous les trente jours. Vous pouvez aussi envoyer un rappel ponctuel.' },
  { q: 'Comment suivre les résultats ?', a: 'Le rapport de formation indique qui a terminé, qui n’a pas commencé, qui est en retard et avec quelle note, par personne et par formation. La meilleure tentative compte. Les résultats s’exportent en CSV.' },
  { q: 'Un collaborateur peut-il refaire une formation ?', a: 'Oui. Recommencer ouvre une nouvelle tentative, et c’est la meilleure note qui compte. Si vous fixez une note minimale, la formation n’est validée qu’à partir de ce score.' },
  { q: 'Quel lien avec les simulations de phishing ?', a: 'Avec Humely Simulation, une campagne peut proposer une formation aux personnes qui cliquent. Avec l’offre Pro, les programmes automatiques assignent à intervalle régulier une formation que chacun n’a pas encore réussie.' },
  { q: 'Que comprend l’essai gratuit ?', a: 'Quatorze jours, tout le produit, sans carte bancaire : le studio de création, les programmes automatiques et la Cyber League compris, d’ordinaire réservés à l’offre Pro.' },
];
