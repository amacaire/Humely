import type { FlagType, Archetype, LearningPath, Locale } from './types';

export interface FlagCopy {
  label: string;
  explanation: string;
  behavior: string;
}

export type FlagCopyKey =
  | 'SENDER'
  | 'DOMAIN_BRAND'
  | 'DOMAIN_GENERIC'
  | 'LINK'
  | 'URGENCY'
  | 'AUTHORITY'
  | 'REQUEST_LOGIN'
  | 'REQUEST_PAYMENT'
  | 'REQUEST_DOCUMENT'
  | 'REQUEST_VALIDATE'
  | 'LANGUAGE'
  | 'CONTEXT'
  | 'ATTACHMENT'
  | 'DESTINATION'
  | 'AUTHOR';

interface QuizCopy {
  firstCheck: { stem: string; options: string[]; ok: string; ko: string };
  situational: Record<Archetype, string>;
  situationalOptions: string[];
  situationalOk: string;
  situationalKo: string;
  transfer: { stem: string; options: string[]; ok: string; ko: string };
}

export interface Catalog {
  reveal: { title: string; body: (org: string) => string; reassurance: string; transition: string; lead: string; cta: string };
  paths: Record<LearningPath, { title: string; lead: string; notice: string | null }>;
  linkPlaceholder: string;
  timeline: { receive: string; familiar: (label: string) => string; urgency: string; open: string; loginPage: string; reveal: string; detectedNotice: string; detectedReport: string };
  objectives: Record<Archetype, string[]>;
  flags: Record<FlagCopyKey, FlagCopy>;
  descriptions: {
    sender: (email: string) => string;
    domainBrand: (domain: string, expected: string) => string;
    domainGeneric: (domain: string) => string;
    link: (text: string) => string;
    urgency: (text: string) => string;
    authority: (text: string) => string;
    request: (text: string) => string;
    language: (text: string) => string;
    context: string;
    attachment: (text: string) => string;
    destination: string;
  };
  attackerGoal: { steps: string[]; note: string };
  fiveQuestions: Array<{ key: string; question: string; text: string }>;
  reflex: { title: string; steps: Array<{ title: string; text: string }>; text: string };
  quiz: QuizCopy;
  actions: { title: string; base: string[]; report: Record<'DEFAULT' | 'REPORT_BUTTON' | 'IT_SUPPORT' | 'FORWARD' | 'OTHER', string> };
  insight: { focus: (label: string) => string; recurring: (label: string) => string; detected: string; none: string };
  learnedFallback: string[];
  deepDive: Array<{ id: string; title: string; text: string }>;
  glossary: Array<{ term: string; definition: string }>;
  /** Why each kind of clue matters, in a sentence about the person (never about a particular message). */
  risks: Record<FlagType, string>;
  completion: string;
  retest: string;
  /** Exact statement of what was (not) kept from the simulated page, by what was measured. */
  kept: { none: string; anonymous: string; identified: string };
  reportedAfter: string;
  transparency: (org: string) => string;
}

const FR: Catalog = {
  reveal: {
    title: 'Cette page était une simulation.',
    body: (org) => `Vous venez de participer à un exercice de sensibilisation au phishing organisé par ${org}.`,
    reassurance: 'Ce que vous avez saisi sur la page de simulation n’a pas été enregistré : aucun mot de passe n’est conservé.',
    transition: 'Vous avez vu ce message comme s’il était réel. Regardons-le maintenant avec les yeux d’une personne qui sait vérifier.',
    lead: 'Prenons 60 secondes pour voir comment vous pourriez repérer les signaux.',
    cta: 'Voir les indices',
  },
  paths: {
    DETECTED: { title: 'Bien joué.', lead: 'Vous avez identifié et signalé cette simulation. Voici pourquoi les signaux que vous avez probablement repérés étaient pertinents.', notice: null },
    CREDENTIAL: { title: 'C’était une simulation.', lead: 'Vous avez ouvert le lien de la simulation, puis tenté de transmettre des informations dans le formulaire simulé. Voici comment la repérer la prochaine fois.', notice: 'Si vous utilisez ce mot de passe sur d’autres services, c’est le bon moment pour le changer : mieux vaut agir maintenant que si ce message avait été réel.' },
    CLICKED: { title: 'C’était une simulation.', lead: 'Vous avez ouvert le lien de la simulation. Voici comment la repérer la prochaine fois.', notice: null },
    VIEWED: { title: 'C’était une simulation.', lead: 'Voyons ensemble les indices qui permettaient de la repérer.', notice: null },
  },
  linkPlaceholder: '[lien de la simulation]',
  timeline: {
    receive: 'Vous recevez un e-mail',
    familiar: (label) => `Il semble provenir d’un service familier : ${label}`,
    urgency: 'Le message crée une urgence',
    open: 'Vous ouvrez le lien',
    loginPage: 'Une page de connexion apparaît',
    reveal: 'Cette page vous explique ce qu’il en était',
    detectedNotice: 'Vous repérez quelque chose d’inhabituel',
    detectedReport: 'Vous signalez le message au lieu de cliquer',
  },
  objectives: {
    M365: ['Vérifier le domaine réel de l’expéditeur', 'Se méfier d’une demande de reconnexion urgente', 'Accéder au service par vos favoris plutôt que par un lien reçu'],
    INVOICE: ['Confirmer l’identité d’un fournisseur avant d’agir', 'Se méfier d’une facture ou d’un changement de coordonnées inattendu', 'Vérifier par un canal indépendant'],
    HR: ['Se méfier d’un document inattendu à signer', 'Vérifier l’identité de l’expéditeur d’un message RH', 'Ne pas céder à une échéance imposée'],
    IT: ['Savoir qu’une mise à jour de sécurité ne s’installe pas via un lien reçu', 'Vérifier une demande du support par un canal connu', 'Se méfier du ton alarmiste'],
    GENERIC: ['Vérifier l’expéditeur', 'Vérifier la destination d’un lien', 'Se méfier de l’urgence'],
  },
  flags: {
    SENDER: { label: 'Adresse de l’expéditeur', explanation: 'Le nom affiché peut être imité. L’adresse réelle est généralement plus fiable pour vérifier qui écrit.', behavior: 'Vérifier l’adresse complète de l’expéditeur, pas seulement son nom.' },
    DOMAIN_BRAND: { label: 'Domaine de l’expéditeur', explanation: 'Le nom du service peut sembler familier, mais le domaine de l’adresse ne correspond pas à celui du service annoncé. Certains domaines imitent même le nom avec des caractères proches.', behavior: 'Vérifier que le domaine correspond réellement au service attendu.' },
    DOMAIN_GENERIC: { label: 'Domaine à vérifier', explanation: 'Un domaine composé de mots génériques accolés ne prouve rien sur l’identité de l’expéditeur : n’importe qui peut l’enregistrer.', behavior: 'Vérifier que ce domaine est bien celui que vous connaissez pour ce service.' },
    LINK: { label: 'Lien du message', explanation: 'Le texte d’un lien peut être rassurant alors que sa destination réelle est différente. Ici, le lien menait vers un serveur de simulation, pas vers le domaine officiel du service.', behavior: 'Avant de cliquer, vérifier où le lien vous emmène (survol) — ou ouvrir le service par vos favoris.' },
    URGENCY: { label: 'Pression du temps', explanation: 'L’urgence réduit le temps consacré à la vérification.', behavior: 'Plus un message pousse à agir immédiatement, plus il mérite une vérification.' },
    AUTHORITY: { label: 'Appel à l’autorité', explanation: 'Un message prétendument émis par un service important nous pousse à faire confiance plus vite.', behavior: 'Vérifier une demande inhabituelle par un canal indépendant.' },
    REQUEST_LOGIN: { label: 'Demande de connexion', explanation: 'Se reconnecter depuis un lien reçu est une demande sensible : c’est exactement ce que cherche à provoquer le phishing d’identifiants.', behavior: 'Ne jamais se connecter depuis un lien reçu : ouvrir le service via vos favoris.' },
    REQUEST_PAYMENT: { label: 'Demande liée à un paiement', explanation: 'Les demandes de paiement, de facture ou de changement de coordonnées bancaires méritent toujours une vérification supplémentaire.', behavior: 'Confirmer auprès du fournisseur via un contact que vous connaissez déjà.' },
    REQUEST_DOCUMENT: { label: 'Demande de document ou d’installation', explanation: 'Signer, télécharger ou installer à la demande d’un message inattendu expose à des contenus malveillants.', behavior: 'Vérifier la demande par un canal indépendant avant d’ouvrir ou d’installer quoi que ce soit.' },
    REQUEST_VALIDATE: { label: 'Demande de validation', explanation: 'Les demandes de « valider » ou « confirmer » quelque chose sont sensibles quand elles arrivent sans que vous les ayez sollicitées.', behavior: 'Vérifier que vous êtes bien à l’origine de cette démarche.' },
    LANGUAGE: { label: 'Salutation générique', explanation: 'Un message qui ne s’adresse pas à vous par votre nom est souvent envoyé en masse.', behavior: 'Se demander pourquoi le message ne vous nomme pas alors qu’il prétend vous connaître.' },
    CONTEXT: { label: 'Est-ce attendu ?', explanation: 'Pris isolément, un message peut sembler plausible. Demandez-vous toujours : est-ce cohérent avec ce que j’attendais ?', behavior: 'Se demander si ce message et cette demande sont habituels.' },
    ATTACHMENT: { label: 'Pièce jointe ou document', explanation: 'Une pièce jointe inattendue mérite une vérification avant ouverture.', behavior: 'Ne pas ouvrir une pièce jointe non attendue sans vérifier avec l’expéditeur.' },
    DESTINATION: { label: 'Page de connexion', explanation: 'Ce lien menait vers une page qui ressemblait à un écran de connexion. Saisir ses identifiants sur une page atteinte par un lien reçu est le but du phishing d’identifiants.', behavior: 'Ne jamais saisir d’identifiants après un lien reçu ; passer par l’adresse officielle.' },
    AUTHOR: { label: 'Note de l’auteur du scénario', explanation: '', behavior: '' },
  },
  descriptions: {
    sender: (email) => `L’adresse réelle de l’expéditeur : ${email}`,
    domainBrand: (domain, expected) => `Le domaine « ${domain} » n’est pas « ${expected} »`,
    domainGeneric: (domain) => `Le domaine de l’expéditeur : ${domain}`,
    link: (text) => `Le texte du lien : « ${text} »`,
    urgency: (text) => `Formulation pressante : « ${text} »`,
    authority: (text) => `Le message se réclame de : « ${text} »`,
    request: (text) => `Ce que le message demande : « ${text} »`,
    language: (text) => `Le message commence par : « ${text} »`,
    context: 'Le sujet du message',
    attachment: (text) => `Le message évoque : « ${text} »`,
    destination: 'Le lien menait vers une page de connexion simulée',
  },
  attackerGoal: {
    steps: ['Vous faire confiance', 'Vous faire agir vite', 'Vous faire cliquer', 'Vous faire fournir une information'],
    note: 'Connaître ce mécanisme aide à le reconnaître : c’est un outil de défense, pas un mode d’emploi.',
  },
  fiveQuestions: [
    { key: 'who', question: 'Qui ?', text: 'Qui m’écrit réellement ?' },
    { key: 'why', question: 'Pourquoi ?', text: 'Pourquoi me demande-t-on cette action ?' },
    { key: 'what', question: 'Quoi ?', text: 'Que me demande-t-on exactement ?' },
    { key: 'where', question: 'Où ?', text: 'Où le lien va-t-il réellement m’emmener ?' },
    { key: 'expected', question: 'Est-ce attendu ?', text: 'Est-ce cohérent avec mon activité actuelle ?' },
  ],
  reflex: {
    title: 'Le réflexe des 10 secondes',
    steps: [
      { title: 'Stop', text: 'Ne cliquez pas tout de suite.' },
      { title: 'Regarder', text: 'Lisez l’expéditeur, l’objet, la demande.' },
      { title: 'Vérifier', text: 'Contrôlez l’adresse, le lien et le contexte.' },
      { title: 'Agir', text: 'Continuez, ou signalez le message.' },
    ],
    text: 'Avant de cliquer sur une demande inhabituelle, prenez quelques secondes pour vérifier l’expéditeur, le contexte et la destination.',
  },
  quiz: {
    firstCheck: {
      stem: 'Quel élément auriez-vous dû vérifier en premier ?',
      options: ['Le logo', 'L’adresse de l’expéditeur', 'La couleur du bouton', 'La signature'],
      ok: 'Le logo peut être copié facilement. L’adresse de l’expéditeur fournit un signal plus utile.',
      ko: 'Le logo, la couleur ou la signature se copient très facilement. L’adresse de l’expéditeur fournit un signal plus utile.',
    },
    situational: {
      M365: 'Demain, un e-mail urgent de votre service informatique vous demande de vous reconnecter à votre compte. Que faites-vous ?',
      INVOICE: 'Demain, un e-mail vous demande de payer rapidement une facture que vous n’attendiez pas. Que faites-vous ?',
      HR: 'Demain, un e-mail des RH vous demande de signer un document avant vendredi. Que faites-vous ?',
      IT: 'Demain, un e-mail urgent du support informatique vous demande d’installer un correctif via un lien. Que faites-vous ?',
      GENERIC: 'Demain, un e-mail urgent vous demande d’agir immédiatement sur votre compte. Que faites-vous ?',
    },
    situationalOptions: ['Je clique immédiatement', 'Je vérifie le domaine et le contexte', 'Je réponds à l’e-mail pour demander confirmation', 'Je transfère mon mot de passe'],
    situationalOk: 'Vérifier l’expéditeur et le contexte — et, si la demande est inhabituelle, la confirmer par un canal indépendant.',
    situationalKo: 'Répondre au message ou cliquer confirme à l’attaquant que vous êtes réactif. Le bon réflexe : vérifier le domaine et le contexte, puis confirmer par un canal indépendant.',
    transfer: {
      stem: 'Quels réflexes pouvez-vous réutiliser sur vos prochains e-mails ?',
      options: ['Vérifier l’expéditeur', 'Vérifier le lien', 'Vérifier le contexte', 'Se méfier de l’urgence', 'Se fier au logo'],
      ok: 'Ces quatre réflexes se transfèrent à presque tous les messages suspects. Le logo, lui, se copie facilement.',
      ko: 'Les quatre réflexes à retenir : vérifier l’expéditeur, le lien, le contexte, et se méfier de l’urgence. Le logo se copie facilement : il ne prouve rien.',
    },
  },
  actions: {
    title: 'Si vous avez un doute',
    base: ['Ne cliquez pas.', 'Vérifiez l’expéditeur.', 'Vérifiez le lien.', 'Vérifiez le contexte.'],
    report: {
      DEFAULT: 'Signalez le message via le moyen prévu par votre entreprise.',
      REPORT_BUTTON: 'Utilisez le bouton de signalement de votre messagerie.',
      IT_SUPPORT: 'Contactez le support informatique.',
      FORWARD: 'Transférez le message à l’équipe sécurité.',
      OTHER: 'Suivez la procédure de signalement de votre entreprise.',
    },
  },
  insight: {
    focus: (label) => `Dans cette simulation, l’indice le plus déterminant était : « ${label} ». C’est le point que nous vous recommandons de vérifier en priorité lors de vos prochains e-mails.`,
    recurring: (label) => `« ${label} » revient dans vos apprentissages : c’est une bonne occasion d’en faire un réflexe. Ce n’est pas un jugement, juste un point d’attention.`,
    detected: 'Vous avez repéré les bons signaux. Continuez à signaler : c’est ce qui protège le plus vos collègues.',
    none: 'Prenez quelques secondes pour vérifier avant d’agir : c’est le réflexe qui compte.',
  },
  learnedFallback: ['Vérifier l’adresse réelle de l’expéditeur', 'Se méfier des demandes urgentes', 'Vérifier la destination d’un lien'],
  deepDive: [
    { id: 'how', title: 'Comment fonctionnent les attaques de phishing', text: 'Elles imitent un service ou une personne de confiance et créent une raison d’agir vite : cliquer, se connecter, payer ou ouvrir un document.' },
    { id: 'social', title: 'Ingénierie sociale', text: 'Manipulation psychologique (confiance, urgence, autorité) plutôt que faille technique. C’est ce que vise l’ensemble du phishing.' },
    { id: 'spoofing', title: 'Usurpation d’expéditeur (spoofing)', text: 'Le nom affiché, voire l’adresse, peut être falsifié. Seule une vérification indépendante prouve l’identité.' },
    { id: 'domains', title: 'Domaines', text: 'Vérifiez la partie qui précède l’extension (ex. « exemple.com »). Un nom familier suivi d’autres mots n’est pas le domaine officiel.' },
    { id: 'qr', title: 'Phishing par QR code', text: 'Un QR code masque l’adresse du lien. Traitez-le comme un lien reçu : vérifiez la source avant de le scanner.' },
    { id: 'mfa', title: 'Phishing et double authentification', text: 'Une page piégée peut aussi demander le code de validation. Ne validez jamais une demande d’authentification que vous n’avez pas initiée.' },
    { id: 'smishing', title: 'Smishing (SMS)', text: 'Même logique par SMS : message court, lien raccourci, urgence. Les mêmes réflexes s’appliquent.' },
    { id: 'vishing', title: 'Vishing (appel)', text: 'Un appel prétendant venir du support ou de la banque peut aussi manipuler. Raccrochez et rappelez un numéro que vous connaissez.' },
  ],
  glossary: [
    { term: 'Phishing', definition: 'Message trompeur qui imite une source de confiance pour obtenir une action ou une information.' },
    { term: 'Spoofing', definition: 'Falsification de l’identité affichée d’un expéditeur.' },
    { term: 'Domaine', definition: 'Le nom situé après le « @ » d’une adresse ou dans l’adresse d’un site (ex. exemple.com).' },
    { term: 'Ingénierie sociale', definition: 'Manipulation psychologique pour obtenir une action.' },
    { term: 'MFA', definition: 'Authentification à plusieurs facteurs : un second élément en plus du mot de passe.' },
    { term: 'Phishing d’identifiants', definition: 'Phishing visant à obtenir vos identifiants via une fausse page de connexion.' },
  ],
  risks: {
    SENDER: 'Vous pourriez répondre, ou transmettre une information, à quelqu’un qui n’est pas celui qu’il prétend être.',
    DOMAIN: 'Un faux nom de domaine suffit pour faire passer un message pour celui d’un service que vous connaissez.',
    LINK: 'Un lien trompeur peut mener à une fausse page qui récupère vos identifiants, ou télécharger un logiciel malveillant.',
    URGENCY: 'Sous la pression, on vérifie moins : c’est précisément l’effet recherché par l’attaquant.',
    AUTHORITY: 'On exécute plus vite, et sans vérifier, une demande qui semble venir d’une direction ou d’un service important.',
    LANGUAGE: 'Un message écrit pour tout le monde n’a généralement pas été rédigé par quelqu’un qui vous connaît.',
    REQUEST: 'Une fois l’information donnée ou l’action faite, il est difficile de revenir en arrière : compte piraté, paiement perdu, logiciel installé.',
    CONTEXT: 'Une demande plausible mais inattendue est la plus dangereuse : on y répond par habitude, sans se poser la question.',
    VISUAL: 'Un logo ou une mise en page imités suffisent à donner confiance : l’apparence ne prouve rien.',
    ATTACHMENT: 'Ouvrir une pièce jointe piégée peut installer un logiciel malveillant ou voler vos accès.',
    DESTINATION: 'Saisir vos identifiants sur une fausse page les livre directement à l’attaquant.',
    SECURITY: 'Un message qui prétend vous alerter sur votre sécurité pousse à agir sans vérifier : c’est l’effet recherché.',
  },
  completion: 'Vous avez maintenant les bons réflexes. Avant de cliquer sur une demande inhabituelle : Qui ? Pourquoi ? Quoi ? Où ? Est-ce attendu ?',
  retest: 'Vous savez maintenant quoi vérifier. Un prochain exercice pourra vous permettre de mettre ce réflexe en pratique.',
  kept: {
    none: 'Ce que vous avez saisi sur la page de simulation n’a pas été enregistré : aucun mot de passe n’est conservé.',
    anonymous: 'Ce que vous avez saisi n’a pas été enregistré. Seul un niveau de robustesse du mot de passe (de faible à très fort) a été mesuré dans votre navigateur, sans être rattaché à votre nom.',
    identified: 'Ce que vous avez saisi n’a pas été enregistré. Seul un niveau de robustesse du mot de passe (de faible à très fort) a été mesuré dans votre navigateur et rattaché à votre profil ; le mot de passe lui-même n’a jamais été transmis.',
  },
  reportedAfter: 'Vous avez ensuite signalé ce message : c’est exactement le bon réflexe quand le doute arrive après coup. Ce signalement est pris en compte, à part du clic.',
  transparency: (org) => `Ces exercices permettent à ${org} de mesurer les réflexes face au phishing et d’adapter la sensibilisation. Selon sa politique, votre organisation peut consulter les résultats individuels.`,
};

const EN: Catalog = {
  reveal: {
    title: 'That page was a simulation.',
    body: (org) => `You just took part in a phishing awareness exercise run by ${org}.`,
    reassurance: 'What you typed on the simulated page was not recorded: no password is kept.',
    transition: 'You saw this message as if it were real. Now let’s look at it through the eyes of someone who knows how to check.',
    lead: 'Let’s take 60 seconds to see how you could spot the signals.',
    cta: 'See the clues',
  },
  paths: {
    DETECTED: { title: 'Well done.', lead: 'You identified and reported this simulation. Here is why the signals you probably noticed were relevant.', notice: null },
    CREDENTIAL: { title: 'It was a simulation.', lead: 'You opened the simulation link, then tried to submit information in the simulated form. Here is how to spot it next time.', notice: 'If you reuse this password on other services, now is a good time to change it — better to act now than if this had been a real attack.' },
    CLICKED: { title: 'It was a simulation.', lead: 'You opened the simulation link. Here is how to spot it next time.', notice: null },
    VIEWED: { title: 'It was a simulation.', lead: 'Let’s look together at the clues that made it detectable.', notice: null },
  },
  linkPlaceholder: '[simulation link]',
  timeline: {
    receive: 'You receive an email',
    familiar: (label) => `It seems to come from a familiar service: ${label}`,
    urgency: 'The message creates urgency',
    open: 'You open the link',
    loginPage: 'A sign-in page appears',
    reveal: 'This page explains what it really was',
    detectedNotice: 'You notice something unusual',
    detectedReport: 'You report the message instead of clicking',
  },
  objectives: {
    M365: ['Check the real domain of the sender', 'Be wary of an urgent request to sign in again', 'Reach the service through your bookmarks, not a received link'],
    INVOICE: ['Confirm a supplier’s identity before acting', 'Be wary of an unexpected invoice or bank-detail change', 'Verify through an independent channel'],
    HR: ['Be wary of an unexpected document to sign', 'Check who is really behind an HR message', 'Do not give in to an imposed deadline'],
    IT: ['Know that a security update is not installed from a link you received', 'Confirm a support request through a known channel', 'Be wary of an alarmist tone'],
    GENERIC: ['Check the sender', 'Check where a link really goes', 'Be wary of urgency'],
  },
  flags: {
    SENDER: { label: 'Sender address', explanation: 'The display name can be imitated. The real address is usually more reliable to check who is writing.', behavior: 'Check the full sender address, not just the name.' },
    DOMAIN_BRAND: { label: 'Sender domain', explanation: 'The service name may look familiar, but the address domain does not match the service announced. Some domains even imitate the name with look-alike characters.', behavior: 'Check that the domain really matches the expected service.' },
    DOMAIN_GENERIC: { label: 'Domain to check', explanation: 'A domain made of generic words strung together proves nothing about the sender’s identity: anyone can register it.', behavior: 'Check that this is the domain you know for this service.' },
    LINK: { label: 'Link in the message', explanation: 'A link’s text can be reassuring while its real destination is different. Here, the link led to a simulation server, not to the service’s official domain.', behavior: 'Before clicking, check where the link goes (hover) — or open the service through your bookmarks.' },
    URGENCY: { label: 'Time pressure', explanation: 'Urgency reduces the time spent verifying.', behavior: 'The more a message pushes you to act immediately, the more it deserves a check.' },
    AUTHORITY: { label: 'Appeal to authority', explanation: 'A message claiming to come from an important service makes us trust faster.', behavior: 'Verify an unusual request through an independent channel.' },
    REQUEST_LOGIN: { label: 'Sign-in request', explanation: 'Signing in from a received link is a sensitive request: it is exactly what credential phishing tries to trigger.', behavior: 'Never sign in from a received link: open the service through your bookmarks.' },
    REQUEST_PAYMENT: { label: 'Payment-related request', explanation: 'Payment, invoice or bank-detail change requests always deserve an extra check.', behavior: 'Confirm with the supplier through a contact you already know.' },
    REQUEST_DOCUMENT: { label: 'Document or install request', explanation: 'Signing, downloading or installing on the request of an unexpected message exposes you to malicious content.', behavior: 'Verify the request through an independent channel before opening or installing anything.' },
    REQUEST_VALIDATE: { label: 'Validation request', explanation: 'Requests to “validate” or “confirm” something are sensitive when you did not start the process.', behavior: 'Check that you really initiated this.' },
    LANGUAGE: { label: 'Generic greeting', explanation: 'A message that does not address you by name is often sent in bulk.', behavior: 'Ask why the message does not name you while claiming to know you.' },
    CONTEXT: { label: 'Is it expected?', explanation: 'On its own a message can look plausible. Always ask: is this consistent with what I expected?', behavior: 'Ask whether this message and request are usual.' },
    ATTACHMENT: { label: 'Attachment or document', explanation: 'An unexpected attachment deserves a check before opening.', behavior: 'Do not open an unexpected attachment without checking with the sender.' },
    DESTINATION: { label: 'Sign-in page', explanation: 'This link led to a page that looked like a sign-in screen. Typing credentials on a page reached from a received link is the goal of credential phishing.', behavior: 'Never enter credentials after a received link; use the official address.' },
    AUTHOR: { label: 'Note from the scenario author', explanation: '', behavior: '' },
  },
  descriptions: {
    sender: (email) => `The real sender address: ${email}`,
    domainBrand: (domain, expected) => `The domain “${domain}” is not “${expected}”`,
    domainGeneric: (domain) => `The sender’s domain: ${domain}`,
    link: (text) => `The link text: “${text}”`,
    urgency: (text) => `Pressing wording: “${text}”`,
    authority: (text) => `The message claims to come from: “${text}”`,
    request: (text) => `What the message asks: “${text}”`,
    language: (text) => `The message starts with: “${text}”`,
    context: 'The subject of the message',
    attachment: (text) => `The message mentions: “${text}”`,
    destination: 'The link led to a simulated sign-in page',
  },
  attackerGoal: {
    steps: ['Make you trust', 'Make you act fast', 'Make you click', 'Make you provide information'],
    note: 'Knowing this mechanism helps you recognise it: it is a defence tool, not a how-to.',
  },
  fiveQuestions: [
    { key: 'who', question: 'Who?', text: 'Who is really writing to me?' },
    { key: 'why', question: 'Why?', text: 'Why am I being asked to do this?' },
    { key: 'what', question: 'What?', text: 'What exactly am I asked to do?' },
    { key: 'where', question: 'Where?', text: 'Where will the link really take me?' },
    { key: 'expected', question: 'Expected?', text: 'Is this consistent with what I am doing right now?' },
  ],
  reflex: {
    title: 'The 10-second reflex',
    steps: [
      { title: 'Stop', text: 'Do not click right away.' },
      { title: 'Look', text: 'Read the sender, the subject, the request.' },
      { title: 'Check', text: 'Check the address, the link and the context.' },
      { title: 'Act', text: 'Carry on, or report the message.' },
    ],
    text: 'Before clicking an unusual request, take a few seconds to check the sender, the context and the destination.',
  },
  quiz: {
    firstCheck: {
      stem: 'What should you have checked first?',
      options: ['The logo', 'The sender’s address', 'The colour of the button', 'The signature'],
      ok: 'A logo is easy to copy. The sender’s address gives a more useful signal.',
      ko: 'The logo, the colour or the signature are all easy to copy. The sender’s address gives a more useful signal.',
    },
    situational: {
      M365: 'Tomorrow, an urgent email from your IT service asks you to sign in to your account again. What do you do?',
      INVOICE: 'Tomorrow, an email asks you to quickly pay an invoice you were not expecting. What do you do?',
      HR: 'Tomorrow, an email from HR asks you to sign a document before Friday. What do you do?',
      IT: 'Tomorrow, an urgent email from IT support asks you to install a fix through a link. What do you do?',
      GENERIC: 'Tomorrow, an urgent email asks you to act immediately on your account. What do you do?',
    },
    situationalOptions: ['I click right away', 'I check the domain and the context', 'I reply to the email to ask for confirmation', 'I forward my password'],
    situationalOk: 'Check the sender and the context — and, if the request is unusual, confirm it through an independent channel.',
    situationalKo: 'Replying or clicking tells the attacker you are responsive. The right reflex: check the domain and context, then confirm through an independent channel.',
    transfer: {
      stem: 'Which reflexes can you reuse on your next emails?',
      options: ['Check the sender', 'Check the link', 'Check the context', 'Be wary of urgency', 'Trust the logo'],
      ok: 'These four reflexes transfer to almost any suspicious message. A logo is easy to copy.',
      ko: 'The four reflexes to keep: check the sender, the link, the context, and be wary of urgency. A logo is easy to copy: it proves nothing.',
    },
  },
  actions: {
    title: 'If you have a doubt',
    base: ['Do not click.', 'Check the sender.', 'Check the link.', 'Check the context.'],
    report: {
      DEFAULT: 'Report the message using the method provided by your company.',
      REPORT_BUTTON: 'Use the report button in your mail client.',
      IT_SUPPORT: 'Contact IT support.',
      FORWARD: 'Forward the message to the security team.',
      OTHER: 'Follow your company’s reporting procedure.',
    },
  },
  insight: {
    focus: (label) => `In this simulation, the most decisive clue was: “${label}”. That is the point we recommend checking first on your next emails.`,
    recurring: (label) => `“${label}” keeps coming up in your learning: a good chance to make it a reflex. This is not a judgement, just a point of attention.`,
    detected: 'You spotted the right signals. Keep reporting: it is what protects your colleagues the most.',
    none: 'Take a few seconds to check before acting: that is the reflex that counts.',
  },
  learnedFallback: ['Check the real address of the sender', 'Be wary of urgent requests', 'Check where a link goes'],
  deepDive: [
    { id: 'how', title: 'How phishing attacks work', text: 'They imitate a trusted service or person and create a reason to act fast: click, sign in, pay or open a document.' },
    { id: 'social', title: 'Social engineering', text: 'Psychological manipulation (trust, urgency, authority) rather than a technical flaw. It is what all phishing aims at.' },
    { id: 'spoofing', title: 'Sender spoofing', text: 'The display name, and even the address, can be forged. Only an independent check proves identity.' },
    { id: 'domains', title: 'Domains', text: 'Look at the part before the extension (e.g. “example.com”). A familiar name followed by other words is not the official domain.' },
    { id: 'qr', title: 'QR code phishing', text: 'A QR code hides the link address. Treat it like a received link: check the source before scanning.' },
    { id: 'mfa', title: 'Phishing and multi-factor authentication', text: 'A fake page may also ask for the verification code. Never approve an authentication request you did not start.' },
    { id: 'smishing', title: 'Smishing (SMS)', text: 'Same logic by SMS: short message, shortened link, urgency. The same reflexes apply.' },
    { id: 'vishing', title: 'Vishing (phone calls)', text: 'A call claiming to be support or your bank can also manipulate you. Hang up and call back a number you know.' },
  ],
  glossary: [
    { term: 'Phishing', definition: 'A deceptive message imitating a trusted source to obtain an action or information.' },
    { term: 'Spoofing', definition: 'Forging the identity displayed for a sender.' },
    { term: 'Domain', definition: 'The name after the “@” of an address, or in a website address (e.g. example.com).' },
    { term: 'Social engineering', definition: 'Psychological manipulation to obtain an action.' },
    { term: 'MFA', definition: 'Multi-factor authentication: a second element on top of the password.' },
    { term: 'Credential phishing', definition: 'Phishing aiming to obtain your credentials through a fake sign-in page.' },
  ],
  risks: {
    SENDER: 'You could reply to, or give information to, someone who is not who they claim to be.',
    DOMAIN: 'A fake domain name is enough to pass a message off as coming from a service you know.',
    LINK: 'A misleading link can lead to a fake page that collects your credentials, or download malicious software.',
    URGENCY: 'Under pressure we check less: that is exactly the effect the attacker is after.',
    AUTHORITY: 'We act faster, and without checking, on a request that seems to come from management or an important service.',
    LANGUAGE: 'A message written for everyone was usually not written by someone who knows you.',
    REQUEST: 'Once the information is given or the action taken, it is hard to undo: a hacked account, a lost payment, installed software.',
    CONTEXT: 'A plausible but unexpected request is the most dangerous: we answer it out of habit, without asking ourselves.',
    VISUAL: 'An imitated logo or layout is enough to inspire trust: appearance proves nothing.',
    ATTACHMENT: 'Opening a booby-trapped attachment can install malicious software or steal your access.',
    DESTINATION: 'Typing your credentials on a fake page hands them straight to the attacker.',
    SECURITY: 'A message claiming to warn you about your security pushes you to act without checking: that is the intended effect.',
  },
  completion: 'You now have the right reflexes. Before clicking an unusual request: Who? Why? What? Where? Expected?',
  retest: 'You now know what to check. A future exercise will let you put this reflex into practice.',
  kept: {
    none: 'What you typed on the simulated page was not recorded: no password is kept.',
    anonymous: 'What you typed was not recorded. Only a password-strength level (weak to very strong) was measured in your browser, without being linked to your name.',
    identified: 'What you typed was not recorded. Only a password-strength level (weak to very strong) was measured in your browser and linked to your profile; the password itself was never sent.',
  },
  reportedAfter: 'You then reported this message: exactly the right reflex when doubt comes afterwards. This report is counted, separately from the click.',
  transparency: (org) => `These exercises let ${org} measure reflexes against phishing and adapt its awareness programme. Depending on its policy, your organisation may see individual results.`,
};

export const CATALOGS: Record<Locale, Catalog> = { fr: FR, en: EN };
