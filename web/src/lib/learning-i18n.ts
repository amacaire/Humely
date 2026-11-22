import type { FlagType, LearningPath, Locale, ReportingMethod } from './learning-types';

// Interface strings of the post-phishing experience. The pedagogical content itself (explanations, quiz,
// timeline…) is built server-side from the real scenario, in the same language — nothing textual is hard-coded in components.
export type UiDict = {
  simulationBadge: string;
  stepLabel: (n: number, total: number) => string;
  steps: [string, string, string, string, string];
  language: string;
  loading: string;
  continue: string;
  back: string;
  previewBanner: string;
  invalidTitle: string;
  invalidBody: string;
  expiredTitle: string;
  expiredBody: string;
  errorTitle: string;
  errorBody: string;
  retry: string;
  completedBanner: string;
  reviewAgain: string;
  // reveal
  /** The headline: an optional lead-in (« Oups ! »), the sentence, and the phrase in it that carries the emphasis. */
  hero: Record<LearningPath, { lead: string | null; text: string; highlight: string }>;
  cluesSectionTitle: string;
  cluesSectionLead: (shown: number, total: number) => string;
  seeMoreClues: (n: number) => string;
  reflexLead: string;
  closingTitle: string;
  closingCta: string;
  /** The summary step (« Votre bilan »). */
  summary: {
    lead: Record<LearningPath, string>;
    facts: { message: string; happened: string; reviewed: string };
    outcome: Record<LearningPath, string>;
    reviewedOf: (n: number, total: number) => string;
    nextTitle: string;
    training: {
      kicker: string;
      why: string;
      objectives: string;
      minutes: (n: number) => string;
      level: Record<'BEGINNER' | 'INTERMEDIATE' | 'ADVANCED', string>;
      questions: (n: number) => string;
      status: Record<'ASSIGNED' | 'IN_PROGRESS' | 'COMPLETED', string | null>;
      cta: Record<'ASSIGNED' | 'IN_PROGRESS' | 'COMPLETED', string>;
      hint: Record<'ASSIGNED' | 'IN_PROGRESS' | 'COMPLETED', string>;
    };
    doubtLead: string;
    reportMail: (contact: string) => string;
    linksTitle: string;
    links: { portal: { title: string; text: string; cta: string }; league: { title: string; text: string; cta: string }; library: { title: string; text: string; cta: string } };
    resources: string;
    afterTitle: string;
    already: string;
  };
  video: { kicker: string; play: (title: string) => string; credit: (author: string) => string; inFrench: string | null; durationLabel: string };
  whyItWorks: Record<LearningPath, string | null>;
  safeNote: Record<LearningPath, string | null>;
  cluesTitle: string;
  moreClues: (n: number) => string;
  stepTitles: { reflex: string; quiz: string; summary: string };
  whatIsTitle: string;
  whatIsParagraphs: [string, string];
  startTour: string;
  // guided tour
  tourTitle: string;
  tourIntro: string;
  resumeTour: string;
  tourDoneTitle: string;
  tourDoneText: (n: number) => string;
  finishTour: string;
  next: string;
  closeTour: string;
  clueOf: (n: number, total: number) => string;
  toYou: string;
  mail: { reply: string; forward: string; toolbar: string; readOnly: string };
  seenClue: string;
  clue: { where: string; why: string; risk: string; fix: string; recap: string; seenAria: string; fields: Record<'sender' | 'subject' | 'body' | 'link' | 'none', string>; sentOn: (date: string) => string; wholeMessage: string };
  simulatedMessage: string;
  // message step
  timelineTitle: string;
  replayTitle: string;
  replayHint: string;
  replayHintList: string;
  from: string;
  subject: string;
  noMessage: string;
  flagsListTitle: string;
  exploredCount: (n: number, total: number) => string;
  mustExplore: (n: number) => string;
  flagOpen: (label: string) => string;
  whatWeSee: string;
  whyItMatters: string;
  goodReflex: string;
  displayedAddress: string;
  expectedAddress: string;
  authorNote: string;
  authorNotesTitle: string;
  severity: { LOW: string; MEDIUM: string; HIGH: string };
  flagType: Record<FlagType, string>;
  linkHint: string;
  close: string;
  // reflex step
  attackerGoalTitle: string;
  fiveTitle: string;
  reflexTitle: string;
  // quiz
  /** One sentence under the title: what this step is, and that nothing is graded. */
  quizIntro: (n: number) => string;
  /** Small print: what is (not) recorded about the answers. */
  quizPrivacy: string;
  yourAnswer: string;
  questionOf: (n: number, total: number) => string;
  single: string;
  multiple: string;
  validate: string;
  nextQuestion: string;
  seeSummary: string;
  rightReflex: string;
  toRemember: string;
  expected: string;
  // summary
  completedTitle: string;
  learnedTitle: string;
  insightTitle: string;
  reportingTitle: string;
  contactLabel: string;
  instructionsLabel: string;
  reportingMethod: Record<ReportingMethod, string>;
  nextTitle: string;
  deepDiveTitle: string;
  glossaryTitle: string;
  library: string;
  nowTitle: string;
  moreTitle: string;
  moreHint: string;
  trainingAssignedLabel: string;
  trainingCta: (title: string) => string;
  myPortalCta: string;
  myPortalSent: string;
  myPortalFailed: string;
  cyberLeagueCta: string;
  footer: string;
};

const fr: UiDict = {
  simulationBadge: 'Simulation de sensibilisation',
  stepLabel: (n, total) => `Étape ${n} sur ${total}`,
  steps: ['Ce qui s’est passé', 'Les indices', 'Les réflexes', 'Quiz', 'Bilan'],
  language: 'Langue',
  loading: 'Chargement…',
  continue: 'Continuer',
  back: 'Retour',
  previewBanner: 'Aperçu administrateur — rien n’est enregistré et aucune personne n’est concernée.',
  invalidTitle: 'Ce lien n’est plus valide',
  invalidBody: 'Ce lien n’existe pas ou n’est plus actif. Vous n’avez rien à faire. Un doute sur un message ? Parlez-en à votre service informatique.',
  expiredTitle: 'Ce lien a expiré',
  expiredBody: 'Le délai pour consulter ce parcours est dépassé. Vous n’avez rien à faire de plus.',
  errorTitle: 'Un problème est survenu',
  errorBody: 'Le parcours n’a pas pu se charger. Vos informations ne sont pas concernées. Réessayez dans un instant.',
  retry: 'Réessayer',
  completedBanner: 'Vous avez déjà terminé ce parcours. Vous pouvez le relire quand vous voulez.',
  reviewAgain: 'Relire le parcours',
  hero: {
    CREDENTIAL: { lead: 'Oups\u00a0!', text: 'C’était une simulation de phishing', highlight: 'simulation de phishing' },
    CLICKED: { lead: 'Oups\u00a0!', text: 'C’était une simulation de phishing', highlight: 'simulation de phishing' },
    VIEWED: { lead: null, text: 'C’était une simulation de phishing', highlight: 'simulation de phishing' },
    DETECTED: { lead: 'Bien joué\u00a0!', text: 'C’était une simulation de phishing', highlight: 'simulation de phishing' },
  },
  cluesSectionTitle: 'Ce qui aurait dû vous alerter',
  cluesSectionLead: (shown, total) => (total > shown ? `${shown} signaux parmi les ${total} à repérer dans ce message.` : `${total} ${total > 1 ? 'signaux' : 'signal'} à repérer dans ce message.`),
  seeMoreClues: (n) => `Voir les ${n} autres indices`,
  reflexLead: 'Quatre gestes, dix secondes. À reproduire face à tout message inhabituel.',
  closingTitle: 'Prêt à repérer les signaux dans le vrai message ?',
  closingCta: 'Commencer la visite',
  summary: {
    lead: {
      DETECTED: 'Vous avez repéré ce message et vous l’avez signalé : c’est exactement le bon réflexe. Voici de quoi le consolider.',
      CREDENTIAL: 'Vous avez parcouru les indices de ce message. Voici l’essentiel à retenir, et la suite que nous vous proposons.',
      CLICKED: 'Vous avez parcouru les indices de ce message. Voici l’essentiel à retenir, et la suite que nous vous proposons.',
      VIEWED: 'Vous avez parcouru les indices de ce message. Voici l’essentiel à retenir, et la suite que nous vous proposons.',
    },
    facts: { message: 'Message reçu', happened: 'Ce qui s’est passé', reviewed: 'Indices passés en revue' },
    outcome: { DETECTED: 'Message signalé', CREDENTIAL: 'Lien ouvert, formulaire rempli', CLICKED: 'Lien ouvert', VIEWED: 'Page consultée' },
    reviewedOf: (n, total) => `${n} sur ${total}`,
    nextTitle: 'Votre prochaine étape',
    training: {
      kicker: 'Formation recommandée',
      why: 'Elle prolonge ce que vous venez de voir et vous aide à garder les bons réflexes.',
      objectives: 'Ce que vous saurez faire',
      minutes: (n) => `${n} min`,
      level: { BEGINNER: 'Débutant', INTERMEDIATE: 'Intermédiaire', ADVANCED: 'Avancé' },
      questions: (n) => `${n} question${n > 1 ? 's' : ''}`,
      status: { ASSIGNED: null, IN_PROGRESS: 'En cours', COMPLETED: 'Terminée' },
      cta: { ASSIGNED: 'Commencer la formation', IN_PROGRESS: 'Reprendre la formation', COMPLETED: 'Revoir la formation' },
      hint: { ASSIGNED: 'S’ouvre dans le lecteur de formation.', IN_PROGRESS: 'Vous repartez là où vous vous êtes arrêté.', COMPLETED: 'Vous l’avez déjà terminée : vous pouvez la relire quand vous voulez.' },
    },
    doubtLead: 'Les gestes à faire, dans cet ordre, quand un message vous semble douteux.',
    reportMail: (contact) => `Écrire à ${contact}`,
    linksTitle: 'Pour continuer à progresser',
    links: {
      portal: { title: 'Votre espace personnel', text: 'Vos formations et votre progression au même endroit. Le lien est envoyé à votre adresse professionnelle.', cta: 'Recevoir le lien par e-mail' },
      league: { title: 'Cyber League', text: 'Votre progression, vos points et vos badges de sensibilisation.', cta: 'Voir ma progression' },
      library: { title: 'Bibliothèque de sensibilisation', text: 'Fiches pratiques et ressources mises à disposition par votre organisation.', cta: 'Parcourir la bibliothèque' },
    },
    resources: 'Fiches pratiques et glossaire',
    afterTitle: 'Et ensuite ?',
    already: 'Vous avez déjà terminé ce parcours : vous pouvez le relire quand vous voulez.',
  },
  video: { kicker: 'En vidéo', play: (title) => `Lire la vidéo : ${title}`, credit: (author) => `Vidéo : ${author}`, inFrench: null, durationLabel: 'Regarder · 2 min' },
  whyItWorks: {
    CLICKED: 'Ces messages sont faits pour paraître crédibles et pousser à agir vite. Cela arrive à tout le monde.',
    CREDENTIAL: 'Ces messages sont faits pour paraître crédibles et pousser à agir vite. Cela arrive à tout le monde.',
    VIEWED: 'Ces messages sont faits pour paraître crédibles et pousser à agir vite : mieux vaut savoir les reconnaître.',
    DETECTED: null,
  },
  safeNote: { CLICKED: 'Ce lien ne menait à aucune attaque réelle : votre poste et vos comptes ne sont pas concernés.', CREDENTIAL: null, VIEWED: 'Ce message ne présentait aucun danger réel : votre poste et vos comptes ne sont pas concernés.', DETECTED: null },
  cluesTitle: 'Les signaux à vérifier',
  moreClues: (n) => `Et ${n} autre${n > 1 ? 's' : ''} à découvrir dans le message.`,
  stepTitles: { reflex: 'Les réflexes à garder', quiz: 'Vérifions vos réflexes', summary: 'Votre bilan' },
  whatIsTitle: 'Qu’est-ce que le phishing ?',
  whatIsParagraphs: [
    'Le phishing (ou hameçonnage) est une technique d’ingénierie sociale : une personne malveillante se fait passer pour une entité de confiance afin d’obtenir des informations sensibles, comme des identifiants ou des données bancaires, ou de vous inciter à ouvrir un lien ou un fichier piégé.',
    'C’est l’une des méthodes les plus utilisées contre les entreprises. Les messages sont souvent envoyés en masse ; le « spear-phishing » vise au contraire une personne ou un groupe précis avec un message sur mesure.',
  ],
  startTour: 'Voir les indices dans le message',
  tourTitle: 'Apprenez à détecter le hameçonnage',
  tourIntro: 'Voici le message que vous avez reçu. Suivez les indices, un par un.',
  resumeTour: 'Revoir la visite',
  tourDoneTitle: 'Visite terminée',
  tourDoneText: (n) => `${n} indice${n > 1 ? 's' : ''} passé${n > 1 ? 's' : ''} en revue.`,
  finishTour: 'Terminer la visite',
  next: 'Suivant',
  closeTour: 'Quitter la visite',
  clueOf: (n, total) => `Indice ${n} sur ${total}`,
  toYou: 'À : vous',
  mail: { reply: 'Répondre', forward: 'Transférer', toolbar: 'Actions sur le message', readOnly: 'Exercice : actions désactivées' },
  seenClue: 'Indice vu',
  clue: { where: 'À observer', why: 'Pourquoi c’est suspect', risk: 'Quel risque ?', fix: 'Le bon réflexe', recap: 'Les indices de ce message', seenAria: 'vu', fields: { sender: 'Expéditeur', subject: 'Objet', body: 'Texte du message', link: 'Lien ou bouton', none: 'L’ensemble du message' }, sentOn: (date) => `Reçu le ${date}`, wholeMessage: 'Cet indice concerne le message dans son ensemble, pas un passage précis.' },
  simulatedMessage: 'Message de la simulation',
  timelineTitle: 'Ce qui s’est passé',
  replayTitle: 'Le message reçu',
  replayHint: 'Touchez les éléments qui vous semblent suspects : chacun s’explique.',
  replayHintList: 'Vous pouvez aussi passer par la liste des indices ci-dessous.',
  from: 'De',
  subject: 'Objet',
  noMessage: 'Le message d’origine n’est pas disponible pour cette campagne : voici les indices à connaître dans tous les cas.',
  flagsListTitle: 'Tous les indices',
  exploredCount: (n, total) => `${n} sur ${total} explorés`,
  mustExplore: (n) => `Encore ${n} indice${n > 1 ? 's' : ''} à explorer pour continuer.`,
  flagOpen: (label) => `Indice : ${label}`,
  whatWeSee: 'Ce qu’on observe',
  whyItMatters: 'Pourquoi c’est un signal',
  goodReflex: 'Le bon réflexe',
  displayedAddress: 'Adresse affichée',
  expectedAddress: 'Adresse officielle',
  authorNote: 'Note de l’auteur du scénario',
  authorNotesTitle: 'Notes du scénario',
  severity: { LOW: 'Indice discret', MEDIUM: 'Indice net', HIGH: 'Indice fort' },
  flagType: { SENDER: 'Expéditeur', DOMAIN: 'Domaine', LINK: 'Lien', URGENCY: 'Urgence', AUTHORITY: 'Autorité', LANGUAGE: 'Langage', REQUEST: 'Demande', CONTEXT: 'Contexte', VISUAL: 'Visuel', ATTACHMENT: 'Pièce jointe', DESTINATION: 'Destination', SECURITY: 'Sécurité' },
  linkHint: 'Le lien ne s’ouvre pas ici.',
  close: 'Fermer',
  attackerGoalTitle: 'Ce que l’attaquant voulait obtenir',
  fiveTitle: 'Les 5 questions à se poser',
  reflexTitle: 'Le réflexe des 10 secondes',
  quizIntro: (n) => `${n} question${n > 1 ? 's' : ''} rapide${n > 1 ? 's' : ''}, chacune suivie d’une explication. Il n’y a pas de note.`,
  quizPrivacy: 'Vos réponses ne sont pas présentées nominativement : seul un taux global de bonnes réponses est suivi.',
  yourAnswer: 'Votre réponse',
  questionOf: (n, total) => `Question ${n} sur ${total}`,
  single: 'Une seule réponse',
  multiple: 'Plusieurs réponses possibles',
  validate: 'Valider',
  nextQuestion: 'Question suivante',
  seeSummary: 'Voir le bilan',
  rightReflex: 'Bon réflexe',
  toRemember: 'À retenir',
  expected: 'Réponse attendue',
  completedTitle: 'Parcours terminé',
  learnedTitle: 'Ce que vous retenez',
  insightTitle: 'Votre point d’attention',
  reportingTitle: 'Comment signaler dans votre organisation',
  contactLabel: 'Contact',
  instructionsLabel: 'Consignes',
  reportingMethod: { REPORT_BUTTON: 'Bouton de signalement', IT_SUPPORT: 'Support informatique', FORWARD: 'Transfert du message', OTHER: 'Consignes de votre organisation' },
  nextTitle: 'Et ensuite ?',
  deepDiveTitle: 'Pour aller plus loin',
  glossaryTitle: 'Glossaire',
  library: 'Bibliothèque de sensibilisation',
  nowTitle: 'Que faire maintenant',
  moreTitle: 'Aller plus loin',
  moreHint: 'Fiches pratiques, glossaire et vos autres espaces.',
  trainingAssignedLabel: 'Formation recommandée',
  trainingCta: (title) => `Faire la formation « ${title} »`,
  myPortalCta: 'Recevoir le lien de Mon espace par e-mail',
  myPortalSent: 'Le lien de votre espace vient de partir vers votre adresse professionnelle.',
  myPortalFailed: 'L’envoi n’a pas abouti. Réessayez plus tard ou contactez votre équipe informatique.',
  cyberLeagueCta: 'Voir ma progression dans la Cyber League',
  footer: 'Les mots de passe saisis sur une page de simulation ne sont jamais enregistrés.',
};

const en: UiDict = {
  simulationBadge: 'Awareness simulation',
  stepLabel: (n, total) => `Step ${n} of ${total}`,
  steps: ['What happened', 'The clues', 'Reflexes', 'Quiz', 'Summary'],
  language: 'Language',
  loading: 'Loading…',
  continue: 'Continue',
  back: 'Back',
  previewBanner: 'Admin preview — nothing is recorded and nobody is affected.',
  invalidTitle: 'This link is no longer valid',
  invalidBody: 'This link does not exist or is no longer active. There is nothing you need to do. Unsure about a message? Talk to your IT team.',
  expiredTitle: 'This link has expired',
  expiredBody: 'The time to open this walkthrough has passed. There is nothing more you need to do.',
  errorTitle: 'Something went wrong',
  errorBody: 'The walkthrough could not load. Your information is not affected. Please try again in a moment.',
  retry: 'Try again',
  completedBanner: 'You have already completed this walkthrough. You can read it again whenever you like.',
  reviewAgain: 'Read it again',
  hero: {
    CREDENTIAL: { lead: 'Oops!', text: 'That was a phishing simulation', highlight: 'phishing simulation' },
    CLICKED: { lead: 'Oops!', text: 'That was a phishing simulation', highlight: 'phishing simulation' },
    VIEWED: { lead: null, text: 'That was a phishing simulation', highlight: 'phishing simulation' },
    DETECTED: { lead: 'Well done!', text: 'That was a phishing simulation', highlight: 'phishing simulation' },
  },
  cluesSectionTitle: 'What should have raised a flag',
  cluesSectionLead: (shown, total) => (total > shown ? `${shown} signs out of the ${total} to spot in this message.` : `${total} sign${total > 1 ? 's' : ''} to spot in this message.`),
  seeMoreClues: (n) => `See the ${n} other clues`,
  reflexLead: 'Four gestures, ten seconds. Repeat them for any unusual message.',
  closingTitle: 'Ready to spot the signs in the real message?',
  closingCta: 'Start the tour',
  summary: {
    lead: {
      DETECTED: 'You spotted this message and reported it: that is exactly the right reflex. Here is how to make it stick.',
      CREDENTIAL: 'You went through the clues of this message. Here is what to remember, and what we suggest next.',
      CLICKED: 'You went through the clues of this message. Here is what to remember, and what we suggest next.',
      VIEWED: 'You went through the clues of this message. Here is what to remember, and what we suggest next.',
    },
    facts: { message: 'Message received', happened: 'What happened', reviewed: 'Clues reviewed' },
    outcome: { DETECTED: 'Message reported', CREDENTIAL: 'Link opened, form filled in', CLICKED: 'Link opened', VIEWED: 'Page viewed' },
    reviewedOf: (n, total) => `${n} of ${total}`,
    nextTitle: 'Your next step',
    training: {
      kicker: 'Recommended course',
      why: 'It builds on what you just saw and helps the right reflexes stick.',
      objectives: 'What you will be able to do',
      minutes: (n) => `${n} min`,
      level: { BEGINNER: 'Beginner', INTERMEDIATE: 'Intermediate', ADVANCED: 'Advanced' },
      questions: (n) => `${n} question${n > 1 ? 's' : ''}`,
      status: { ASSIGNED: null, IN_PROGRESS: 'In progress', COMPLETED: 'Completed' },
      cta: { ASSIGNED: 'Start the course', IN_PROGRESS: 'Resume the course', COMPLETED: 'Review the course' },
      hint: { ASSIGNED: 'Opens in the course player.', IN_PROGRESS: 'You pick up where you left off.', COMPLETED: 'You already completed it: you can read it again whenever you like.' },
    },
    doubtLead: 'What to do, in this order, when a message looks doubtful.',
    reportMail: (contact) => `Write to ${contact}`,
    linksTitle: 'To keep progressing',
    links: {
      portal: { title: 'Your personal space', text: 'Your courses and your progress in one place. The link is sent to your work address.', cta: 'Get the link by e-mail' },
      league: { title: 'Cyber League', text: 'Your progress, points and awareness badges.', cta: 'See my progress' },
      library: { title: 'Awareness library', text: 'Practical sheets and resources provided by your organisation.', cta: 'Browse the library' },
    },
    resources: 'Practical sheets and glossary',
    afterTitle: 'What next?',
    already: 'You have already completed this walkthrough: you can read it again whenever you like.',
  },
  video: { kicker: 'In video', play: (title) => `Play the video: ${title}`, credit: (author) => `Video: ${author}`, inFrench: 'This video is in French.', durationLabel: 'Watch · 2 min' },
  whyItWorks: {
    CLICKED: 'These messages are built to look credible and push you to act fast. It happens to everyone.',
    CREDENTIAL: 'These messages are built to look credible and push you to act fast. It happens to everyone.',
    VIEWED: 'These messages are built to look credible and push you to act fast: it is worth knowing how to recognise them.',
    DETECTED: null,
  },
  safeNote: { CLICKED: 'This link led to no real attack: your computer and your accounts are not affected.', CREDENTIAL: null, VIEWED: 'This message posed no real danger: your computer and your accounts are not affected.', DETECTED: null },
  cluesTitle: 'The signs to check',
  moreClues: (n) => `And ${n} more to discover in the message.`,
  stepTitles: { reflex: 'The reflexes to keep', quiz: 'Let’s check your reflexes', summary: 'Your summary' },
  whatIsTitle: 'What is phishing?',
  whatIsParagraphs: [
    'Phishing is a social-engineering technique: a malicious person pretends to be a trusted entity to obtain sensitive information, such as credentials or bank details, or to get you to open a booby-trapped link or file.',
    'It is one of the most common methods used against companies. Messages are often sent in bulk; “spear-phishing”, on the other hand, targets a specific person or group with a tailor-made message.',
  ],
  startTour: 'See the clues in the message',
  tourTitle: 'Learn to spot phishing',
  tourIntro: 'This is the message you received. Follow the clues, one by one.',
  resumeTour: 'Replay the tour',
  tourDoneTitle: 'Tour complete',
  tourDoneText: (n) => `${n} clue${n > 1 ? 's' : ''} reviewed.`,
  finishTour: 'Finish the tour',
  next: 'Next',
  closeTour: 'Leave the tour',
  clueOf: (n, total) => `Clue ${n} of ${total}`,
  toYou: 'To: you',
  mail: { reply: 'Reply', forward: 'Forward', toolbar: 'Message actions', readOnly: 'Exercise: actions turned off' },
  seenClue: 'Clue seen',
  clue: { where: 'What to look at', why: 'Why it is suspicious', risk: 'What is the risk?', fix: 'The right reflex', recap: 'The clues in this message', seenAria: 'seen', fields: { sender: 'Sender', subject: 'Subject', body: 'Message text', link: 'Link or button', none: 'The message as a whole' }, sentOn: (date) => `Received ${date}`, wholeMessage: 'This clue is about the message as a whole, not one passage.' },
  simulatedMessage: 'Simulation message',
  timelineTitle: 'What happened',
  replayTitle: 'The message you received',
  replayHint: 'Tap the elements that look suspicious to you: each one is explained.',
  replayHintList: 'You can also use the list of clues below.',
  from: 'From',
  subject: 'Subject',
  noMessage: 'The original message is not available for this campaign: here are the clues worth knowing in any case.',
  flagsListTitle: 'All clues',
  exploredCount: (n, total) => `${n} of ${total} explored`,
  mustExplore: (n) => `${n} more clue${n > 1 ? 's' : ''} to explore to continue.`,
  flagOpen: (label) => `Clue: ${label}`,
  whatWeSee: 'What we can see',
  whyItMatters: 'Why it is a signal',
  goodReflex: 'The right reflex',
  displayedAddress: 'Displayed address',
  expectedAddress: 'Expected official address',
  authorNote: 'Note from the scenario author',
  authorNotesTitle: 'Scenario notes',
  severity: { LOW: 'Subtle clue', MEDIUM: 'Clear clue', HIGH: 'Strong clue' },
  flagType: { SENDER: 'Sender', DOMAIN: 'Domain', LINK: 'Link', URGENCY: 'Urgency', AUTHORITY: 'Authority', LANGUAGE: 'Language', REQUEST: 'Request', CONTEXT: 'Context', VISUAL: 'Visual', ATTACHMENT: 'Attachment', DESTINATION: 'Destination', SECURITY: 'Security' },
  linkHint: 'The link does not open here.',
  close: 'Close',
  attackerGoalTitle: 'What the attacker wanted',
  fiveTitle: 'The 5 questions to ask',
  reflexTitle: 'The 10-second reflex',
  quizIntro: (n) => `${n} quick question${n > 1 ? 's' : ''}, each followed by an explanation. There is no grade.`,
  quizPrivacy: 'Your answers are not shown by name: only an overall rate of correct answers is tracked.',
  yourAnswer: 'Your answer',
  questionOf: (n, total) => `Question ${n} of ${total}`,
  single: 'One answer',
  multiple: 'Several answers possible',
  validate: 'Check',
  nextQuestion: 'Next question',
  seeSummary: 'See the summary',
  rightReflex: 'Good reflex',
  toRemember: 'Worth remembering',
  expected: 'Expected answer',
  completedTitle: 'Walkthrough complete',
  learnedTitle: 'What you take away',
  insightTitle: 'Your focus point',
  reportingTitle: 'How to report in your organisation',
  contactLabel: 'Contact',
  instructionsLabel: 'Instructions',
  reportingMethod: { REPORT_BUTTON: 'Report button', IT_SUPPORT: 'IT support', FORWARD: 'Forward the message', OTHER: 'Your organisation’s instructions' },
  nextTitle: 'What happens next?',
  deepDiveTitle: 'Go further',
  glossaryTitle: 'Glossary',
  library: 'Awareness library',
  nowTitle: 'What to do now',
  moreTitle: 'Go further',
  moreHint: 'Practical sheets, glossary and your other spaces.',
  trainingAssignedLabel: 'Recommended training',
  trainingCta: (title) => `Take the "${title}" course`,
  myPortalCta: 'Email me the link to My space',
  myPortalSent: 'The link to your space is on its way to your work address.',
  myPortalFailed: 'It could not be sent. Try again later or contact your IT team.',
  cyberLeagueCta: 'See my progress in the Cyber League',
  footer: 'Passwords typed on a simulated page are never recorded.',
};

export const UI: Record<Locale, UiDict> = { fr, en };
export const LOCALES: Locale[] = ['fr', 'en'];
export const isLocale = (value: unknown): value is Locale => value === 'fr' || value === 'en';
