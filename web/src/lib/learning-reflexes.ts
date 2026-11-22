import type { FlagType, LearningPath, Locale, RedFlag, TeachableMoment } from './learning-types';

// Content of the « Les réflexes à garder » step that does not depend on the scenario: why each reflex matters, how to apply it, a few
// workplace situations to practise on, and what to do after a click. The scenario-specific parts (the four reflexes themselves,
// the five questions, the attacker's path, the organisation's reporting channel, the clues of THIS message) stay server-built and are
// read from the moment — see ReflexStep. Situations are practice only: they are graded locally, never sent, and never scored.

/** A piece of text where some characters are emphasised (and flagged to assistive technology, never by colour alone). */
export type Part = string | { mark: string };

export type Demo = { title: string; rows: Array<{ label: string; value: Part[] }>; note?: string };
export type Gesture = { why: string; how: string; demo?: Demo };

export type Tone = 'best' | 'partial' | 'risky';
export type SituationOption = { text: string; tone: Tone; why: string };
/**
 * A message as the miniature mail client shows it. What a real client hides behind a hover or a click is data here: the sender's address
 * and where replies go (sender card), where a link really leads (status bar), what an attachment really is (its properties).
 */
export type SituationMail = {
  fromName: string;
  fromAddress: string;
  replyTo?: string;
  date: string;
  subject: string;
  lines: string[];
  link?: { text: string; href: string; as: 'button' | 'text' };
  attachment?: { name: string; kind: string; size: string };
  signature?: string[];
};

export type Situation = {
  id: string;
  /** Index (in the server-built list) of the reflex this situation trains. */
  reflex: number;
  place: string;
  mail: SituationMail;
  question: string;
  options: [SituationOption, SituationOption, SituationOption];
  takeaway: string;
  /** Shown once answered: the address the person knows against the one received. */
  reveal?: { genuine: string; received: Part[] };
};

export type MistakeTab = 'clicked' | 'entered';
export type MistakeStep = { title: string; text: string };

export type ReflexGuideUi = {
  heroLead: string;
  mistakeLink: string;
  trapTitle: string;
  trapLead: string;
  gesturesTitle: string;
  gesturesLead: string;
  gesturesAria: string;
  /** The guided walk through the four reflexes. */
  stepOf: (n: number, total: number) => string;
  gotIt: string;
  gotItNext: string;
  previous: string;
  allSeenTitle: string;
  allSeenBody: string;
  revisit: string;
  /** The four parts of the page, in order, and what is still missing before the next one opens. */
  partNames: [string, string, string, string];
  partOf: (n: number, total: number) => string;
  continueNext: string;
  partBack: string;
  lockGestures: string;
  lockPractice: string;
  lockMistake: string;
  mistakeProgress: (seen: number) => string;
  seenCount: (seen: number, total: number) => string;
  seen: string;
  what: string;
  why: string;
  how: string;
  inYourExercise: string;
  realDomain: string;
  expectedDomain: string;
  practiceTitle: string;
  practiceLead: string;
  fictional: string;
  situationOf: (n: number, total: number) => string;
  tone: Record<Tone, string>;
  yourChoice: string;
  reflexToKeep: string;
  usualAddress: string;
  receivedAddress: string;
  nextSituation: string;
  seeResult: string;
  resultTitle: string;
  resultBest: (best: number, total: number) => string;
  resultAll: string;
  resultSome: string;
  retry: string;
  recapTitle: string;
  /** The miniature mail client around each situation. */
  mail: {
    window: string;
    folders: { inbox: string; sent: string; drafts: string; spam: string; trash: string };
    actions: { reply: string; forward: string; delete: string; report: string };
    toMe: string;
    me: string;
    from: string;
    name: string;
    details: string;
    hideDetails: string;
    senderCard: string;
    address: string;
    replyTo: string;
    to: string;
    date: string;
    destination: string;
    attachmentProps: string;
    kind: string;
    size: string;
    hint: string;
    seen: string;
    items: { sender: string; link: string; attachment: string };
    linkNotice: string;
    attachmentNotice: string;
  };
  mistakeTitle: string;
  mistakeLead: string;
  mistakeTabsAria: string;
  mistakeTabs: Record<MistakeTab, string>;
  mistakeByPath: Record<LearningPath, string>;
  avoidTitle: string;
  procedure: string;
  reportFallback: string;
  essentialsTitle: string;
  fiveTitle: string;
  nextLead: string;
  next: string;
};

export type ReflexGuide = {
  ui: ReflexGuideUi;
  /** Aligned with the reflexes the server sends (Stop, Look, Check, Act): used only when the counts match. */
  gestures: Gesture[];
  situations: Situation[];
  avoid: string[];
  mistake: Record<MistakeTab, MistakeStep[]>;
};

const FR: ReflexGuide = {
  ui: {
    heroLead: 'Quatre gestes, dix secondes. De quoi éviter la plupart des pièges : vous allez les découvrir, les essayer sur des cas concrets, puis savoir quoi faire si vous avez déjà cliqué.',
    mistakeLink: 'J’ai déjà cliqué : que faire ?',
    trapTitle: 'Le chemin habituel d’une attaque',
    trapLead: 'Chaque réflexe vous arrête avant la fin du chemin.',
    gesturesTitle: 'Les 4 réflexes',
    gesturesLead: 'Choisissez un geste pour voir pourquoi il compte et comment l’appliquer.',
    gesturesAria: 'Les quatre réflexes',
    stepOf: (n, total) => `Réflexe ${n} sur ${total}`,
    gotIt: 'J’ai compris',
    gotItNext: 'J’ai compris, réflexe suivant',
    previous: 'Réflexe précédent',
    allSeenTitle: 'Les 4 réflexes sont vus',
    allSeenBody: 'Vous les avez parcourus un par un. Passez maintenant aux situations pour les mettre en pratique.',
    revisit: 'Revoir le premier réflexe',
    partNames: ['Les 4 réflexes', 'Entraînez-vous', 'Si vous avez cliqué', 'L’essentiel'],
    partOf: (n, total) => `Étape ${n} sur ${total}`,
    continueNext: 'Continuer',
    partBack: 'Étape précédente',
    lockGestures: 'Parcourez les 4 réflexes, un par un, pour continuer.',
    lockPractice: 'Répondez aux 4 situations pour continuer.',
    lockMistake: 'Consultez les deux parcours (cliqué et saisi) pour continuer.',
    mistakeProgress: (seen) => `${seen} sur 2 parcours consultés`,
    seenCount: (seen, total) => `${seen} sur ${total} découverts`,
    seen: 'déjà vu',
    what: 'Ce qu’il faut faire',
    why: 'Pourquoi c’est important',
    how: 'Comment l’appliquer',
    inYourExercise: 'Dans votre exercice',
    realDomain: 'Domaine réel',
    expectedDomain: 'Domaine attendu',
    practiceTitle: 'Entraînez-vous',
    practiceLead: 'Quatre situations de bureau. Choisissez ce que vous feriez : il n’y a pas de note, seulement des explications.',
    fictional: 'Exemple fictif',
    situationOf: (n, total) => `Situation ${n} sur ${total}`,
    tone: { best: 'Le bon réflexe', partial: 'Insuffisant', risky: 'À éviter' },
    yourChoice: 'Votre choix',
    reflexToKeep: 'Réflexe à retenir',
    usualAddress: 'Adresse habituelle',
    receivedAddress: 'Adresse reçue',
    nextSituation: 'Situation suivante',
    seeResult: 'Voir ce que j’en retiens',
    resultTitle: 'Ce que vous en retenez',
    resultBest: (best, total) => `${best} bon${best > 1 ? 's' : ''} réflexe${best > 1 ? 's' : ''} sur ${total}`,
    resultAll: 'Les bons réflexes sont déjà là. Gardez-les en tête pour votre prochain message inhabituel.',
    resultSome: 'Ces situations sont précisément faites pour hésiter : l’important est de savoir pourquoi, pour le refaire au bon moment.',
    retry: 'Refaire les situations',
    recapTitle: 'À retenir de ces situations',
    mail: {
      window: 'Messagerie fictive',
      folders: { inbox: 'Boîte de réception', sent: 'Envoyés', drafts: 'Brouillons', spam: 'Courrier indésirable', trash: 'Corbeille' },
      actions: { reply: 'Répondre', forward: 'Transférer', delete: 'Supprimer', report: 'Signaler' },
      toMe: 'à moi',
      me: 'moi',
      from: 'De',
      name: 'Nom',
      details: 'Afficher les détails',
      hideDetails: 'Masquer les détails',
      senderCard: 'Détails de l’expéditeur',
      address: 'Adresse',
      replyTo: 'Réponses envoyées à',
      to: 'À',
      date: 'Date',
      destination: 'Destination du lien',
      attachmentProps: 'Propriétés de la pièce jointe',
      kind: 'Type',
      size: 'Taille',
      hint: 'Comme dans une vraie messagerie, vous pouvez tout examiner avant de choisir : survolez ou touchez l’expéditeur, le lien, la pièce jointe.',
      seen: 'examiné',
      items: { sender: 'Expéditeur', link: 'Lien', attachment: 'Pièce jointe' },
      linkNotice: 'Exemple fictif : rien ne s’ouvre. Dans un vrai message, ce clic vous aurait emmené sur la page indiquée en bas.',
      attachmentNotice: 'Exemple fictif : le fichier ne s’ouvre pas. Dans un vrai message, ce clic l’aurait ouvert.',
    },
    mistakeTitle: 'Et si vous avez déjà cliqué ?',
    mistakeLead: 'Cela arrive à tout le monde, même aux personnes les plus prudentes. Ce qui compte, c’est de prévenir vite : une alerte rapide permet souvent d’éviter les conséquences.',
    mistakeTabsAria: 'Votre situation',
    mistakeTabs: { clicked: 'J’ai cliqué ou ouvert un fichier', entered: 'J’ai saisi des informations' },
    mistakeByPath: {
      CLICKED: 'Vous avez cliqué sur le lien de cette simulation : rien de grave ici, c’est fait pour s’entraîner. Voici la conduite à tenir si cela arrivait pour de vrai.',
      CREDENTIAL: 'Vous avez saisi des informations sur la page simulée : rien n’a été conservé. Voici la conduite à tenir si cela arrivait pour de vrai.',
      VIEWED: 'Ce message était un exercice. Voici la conduite à tenir si cela arrivait pour de vrai.',
      DETECTED: 'Vous avez signalé ce message : c’est exactement le bon réflexe. Voici la conduite à tenir si un jour vous cliquiez malgré tout.',
    },
    avoidTitle: 'Surtout, ne pas',
    procedure: 'Respectez toujours la procédure de votre organisation : c’est elle qui décide des mesures à prendre.',
    reportFallback: 'Aucun contact précis n’est indiqué ici : prévenez votre service informatique ou votre référent sécurité.',
    essentialsTitle: 'L’essentiel à retenir',
    fiveTitle: 'Cinq questions avant de cliquer',
    nextLead: 'Prêt ? Quelques questions rapides pour vérifier que les réflexes sont là.',
    next: 'Continuer vers le quiz',
  },
  gestures: [
    {
      why: 'Un message qui presse, qui menace ou qui flatte cherche une chose : vous faire agir avant de réfléchir. Quelques secondes de pause suffisent à casser l’effet.',
      how: 'Laissez le message ouvert, sans cliquer ni répondre. Demandez-vous : « Est-ce que j’attendais cela ? » Une vraie demande peut attendre dix secondes.',
    },
    {
      why: 'Le nom affiché peut être celui d’un collègue ou d’un service que vous connaissez : il se falsifie facilement. L’adresse complète en dit plus.',
      how: 'Affichez l’adresse complète de l’expéditeur (en touchant ou en survolant son nom) et comparez-la à celles que vous connaissez : une lettre changée suffit à tromper.',
      demo: {
        title: 'Un nom familier, une adresse différente',
        rows: [
          { label: 'Nom affiché', value: ['Marie Durand'] },
          { label: 'Adresse réelle', value: ['marie.durand@soc', { mark: 'l' }, 'ete.example'] },
        ],
        note: 'Ici, un « l » a pris la place du « i » de « societe ».',
      },
    },
    {
      why: 'Un bouton ou un lien peut afficher un texte rassurant et mener ailleurs. Une demande inhabituelle, même crédible, se confirme ailleurs que dans le message.',
      how: 'Survolez le lien sans cliquer (appui long sur mobile) pour lire sa vraie destination. Dans le doute, n’utilisez pas le lien : ouvrez le site vous-même, ou confirmez par un canal que vous connaissez (téléphone, messagerie interne).',
      demo: {
        title: 'Le texte affiché ne prouve rien',
        rows: [
          { label: 'Texte du bouton', value: ['Accéder à mon compte'] },
          { label: 'Destination réelle', value: ['https://', { mark: 'acces-compte.verif-securite.example' }, '/connexion'] },
        ],
        note: 'Seule la destination compte, pas le texte du bouton.',
      },
    },
    {
      why: 'Un doute signalé tôt protège aussi vos collègues : le même message arrive souvent chez plusieurs personnes. Signaler n’est jamais une perte de temps, ni un aveu.',
      how: 'Utilisez le bouton ou la procédure de signalement de votre organisation, puis ne donnez pas suite au message. Si vous avez déjà cliqué ou répondu, prévenez sans attendre.',
    },
  ],
  situations: [
    {
      id: 'password-expiry',
      reflex: 0,
      place: 'Mardi, 9 h 40 — vous prenez votre premier café.',
      mail: {
        fromName: 'Support informatique',
        fromAddress: 'assistance@it-securite-compte.example',
        date: 'Mar. 9 h 38',
        subject: 'Votre mot de passe expire dans 30 minutes',
        lines: ['Bonjour,', 'Votre mot de passe arrive à expiration. Sans action de votre part, votre compte sera bloqué dans 30 minutes.'],
        link: { text: 'Conserver mon accès', href: 'https://connexion-it-securite-compte.example/reinitialiser?ref=8F3K2', as: 'button' },
        signature: ['Le support informatique'],
      },
      question: 'Que faites-vous ?',
      options: [
        { text: 'Je clique sur le bouton tout de suite pour ne pas perdre l’accès.', tone: 'risky', why: 'Le « blocage dans 30 minutes » est le piège : la pression pousse à cliquer avant de vérifier, et le bouton peut mener à une fausse page de connexion.' },
        { text: 'Je n’utilise pas le bouton : j’ouvre moi-même le site habituel, ou je contacte le service informatique par un canal que je connais.', tone: 'best', why: 'Vous gardez la main. Si votre mot de passe expirait vraiment, le site habituel vous le dirait. Sinon, vous venez d’éviter le piège.' },
        { text: 'Je réponds à l’e-mail pour demander si c’est bien vrai.', tone: 'partial', why: 'Répondre, c’est interroger la personne dont vous doutez : elle confirmera. La confirmation doit passer par un autre canal que le message.' },
      ],
      takeaway: 'Un message qui presse n’a pas à être obéi : on vérifie ailleurs que dans le message.',
    },
    {
      id: 'lookalike-colleague',
      reflex: 1,
      place: 'Jeudi, 14 h 15 — un message d’une collègue que vous connaissez bien.',
      mail: {
        fromName: 'Marie Durand',
        fromAddress: 'marie.durand@soclete.example', // not emphasised in the mailbox: the difference is revealed after the answer
        date: 'Jeu. 14 h 12',
        subject: 'Planning du trimestre à valider',
        lines: ['Salut, je te partage le planning du trimestre. Tu peux le valider avant ce soir ?'],
        link: { text: 'Ouvrir le document', href: 'https://partage-documents-soclete.example/s/planning-t4', as: 'button' },
        signature: ['Marie'],
      },
      question: 'Que faites-vous ?',
      options: [
        { text: 'Je lis l’adresse complète : elle ne correspond pas à celle de Marie. Je n’ouvre rien et je la préviens par la messagerie habituelle.', tone: 'best', why: 'Un nom connu ne suffit pas : c’est l’adresse qui trahit l’imitation. Prévenir Marie par un canal sûr protège aussi le reste de l’équipe.' },
        { text: 'Je supprime le message sans rien dire.', tone: 'partial', why: 'Vous êtes à l’abri, mais ni Marie ni votre équipe ne sont prévenues, et d’autres ont pu recevoir le même message. Signaler protège tout le monde.' },
        { text: 'J’ouvre le document : c’est Marie, je la connais.', tone: 'risky', why: 'Le nom affiché est celui de Marie, mais pas l’adresse. Une personne connue peut être imitée très facilement.' },
      ],
      takeaway: 'Un nom connu ne suffit pas : lisez l’adresse complète.',
      reveal: { genuine: 'marie.durand@societe.example', received: ['marie.durand@soc', { mark: 'l' }, 'ete.example'] },
    },
    {
      id: 'urgent-request',
      reflex: 2,
      place: 'Vendredi, 17 h 50 — vous finissez la semaine.',
      mail: {
        fromName: 'Direction générale',
        fromAddress: 'j.martin@direction-societe.example',
        replyTo: 'j.martin.direction@messagerie-privee.example',
        date: 'Ven. 17 h 46',
        subject: 'Urgent et confidentiel',
        lines: ['Je suis en réunion et je ne peux pas appeler. Envoie-moi dès maintenant la liste des coordonnées bancaires de nos fournisseurs, par retour de mail.', 'Merci de rester discret.'],
        signature: ['Jean Martin', 'Envoyé depuis mon téléphone'],
      },
      question: 'Que faites-vous ?',
      options: [
        { text: 'J’envoie les informations : c’est la direction, je ne peux pas refuser.', tone: 'risky', why: 'Le titre de l’expéditeur crée une pression, pas de la légitimité. Une fois les informations envoyées, impossible de les reprendre.' },
        { text: 'Je réponds : « C’est bien vous ? »', tone: 'partial', why: 'Si l’adresse est usurpée, la réponse arrive à l’auteur du message, qui confirmera. Ici, les réponses partiraient même vers une autre adresse que celle de l’expéditeur affiché. Le contrôle doit se faire par un autre canal.' },
        { text: 'Je ne réponds pas dans le message : je confirme la demande par un autre canal (appel, messagerie interne) avant tout envoi.', tone: 'best', why: 'Urgence, confidentialité, autorité : un grand classique. Un appel à un numéro que vous connaissez lève le doute en une minute.' },
      ],
      takeaway: 'Plus une demande presse et vient de haut, plus elle mérite un contrôle.',
    },
    {
      id: 'unexpected-invoice',
      reflex: 3,
      place: 'Lundi, 11 h 05 — vous n’attendiez aucune facture.',
      mail: {
        fromName: 'Comptabilité fournisseurs',
        fromAddress: 'factures@compta-fournisseurs.example',
        date: 'Lun. 11 h 02',
        subject: 'Facture n° 2026-0412 — règlement sous 48 h',
        lines: ['Bonjour, veuillez trouver ci-joint la facture en attente de règlement.', 'Sans paiement sous 48 h, des pénalités seront appliquées.'],
        attachment: { name: 'Facture_2026-0412.pdf.zip', kind: 'Archive compressée (.zip)', size: '214 Ko' },
        signature: ['Service comptabilité'],
      },
      question: 'Que faites-vous ?',
      options: [
        { text: 'Je la transfère à un collègue de la comptabilité pour qu’il regarde.', tone: 'partial', why: 'Vous passez le risque à quelqu’un d’autre, sans le prévenir. Mieux vaut signaler le message que le faire circuler.' },
        { text: 'Je ne l’ouvre pas, je signale le message avec la procédure de mon organisation, et je vérifie auprès du fournisseur par un contact que je connais.', tone: 'best', why: 'Vous protégez votre poste, et le signalement permet de bloquer le message chez les autres destinataires.' },
        { text: 'J’ouvre la pièce jointe pour voir de quelle facture il s’agit.', tone: 'risky', why: 'Ouvrir une pièce jointe inattendue est l’un des gestes les plus risqués : cela peut suffire à compromettre votre poste. Ici, le nom se termine par « .pdf.zip » : ce n’est pas un simple PDF.' },
      ],
      takeaway: 'Pièce jointe inattendue : on ne l’ouvre pas, on signale.',
    },
  ],
  avoid: ['Cacher l’incident ou attendre pour voir', 'Continuer sur le site suspect', 'Tout réparer seul, sans prévenir'],
  mistake: {
    clicked: [
      { title: 'Arrêtez-vous là', text: 'Fermez la page sans rien saisir ni télécharger. N’entrez aucune information, même si la page vous le demande.' },
      { title: 'Prévenez rapidement', text: 'Contactez le service informatique ou le référent sécurité, sans attendre de voir s’il se passe quelque chose.' },
      { title: 'Dites ce qui s’est passé', text: 'Indiquez ce que vous avez fait : lien ouvert, fichier téléchargé, à quel moment. Gardez le message : il aide à comprendre. Aucun jugement : ces précisions permettent de réagir juste.' },
      { title: 'Suivez leurs consignes', text: 'Ils vous diront quoi faire. Ne tentez pas de tout réparer seul.' },
    ],
    entered: [
      { title: 'Ne saisissez rien de plus', text: 'Fermez la page et ne poursuivez pas la démarche demandée.' },
      { title: 'Prévenez immédiatement', text: 'Quand des identifiants ont été communiqués, chaque minute compte : alertez le service informatique ou le référent sécurité tout de suite.' },
      { title: 'Précisez ce qui a été saisi', text: 'Identifiant, mot de passe, code de vérification… Savoir exactement quoi permet de choisir la bonne mesure. Gardez le message.' },
      { title: 'Suivez leurs consignes', text: 'Ils vous guideront, par exemple pour changer un mot de passe. Attendez leurs indications plutôt que d’agir seul.' },
    ],
  },
};

const EN: ReflexGuide = {
  ui: {
    heroLead: 'Four moves, ten seconds. Enough to avoid most traps: you will discover them, try them on real-life cases, then know what to do if you have already clicked.',
    mistakeLink: 'I already clicked: what now?',
    trapTitle: 'How an attack usually unfolds',
    trapLead: 'Each reflex stops you before the end of the path.',
    gesturesTitle: 'The 4 reflexes',
    gesturesLead: 'Pick a move to see why it matters and how to apply it.',
    gesturesAria: 'The four reflexes',
    stepOf: (n, total) => `Reflex ${n} of ${total}`,
    gotIt: 'I understand',
    gotItNext: 'I understand, next reflex',
    previous: 'Previous reflex',
    allSeenTitle: 'All 4 reflexes are covered',
    allSeenBody: 'You went through them one by one. Now move on to the situations to put them into practice.',
    revisit: 'Review the first reflex',
    partNames: ['The 4 reflexes', 'Practise', 'If you clicked', 'The essentials'],
    partOf: (n, total) => `Step ${n} of ${total}`,
    continueNext: 'Continue',
    partBack: 'Previous step',
    lockGestures: 'Go through the 4 reflexes, one by one, to continue.',
    lockPractice: 'Answer the 4 situations to continue.',
    lockMistake: 'Look at both paths (clicked and entered) to continue.',
    mistakeProgress: (seen) => `${seen} of 2 paths viewed`,
    seenCount: (seen, total) => `${seen} of ${total} discovered`,
    seen: 'already seen',
    what: 'What to do',
    why: 'Why it matters',
    how: 'How to apply it',
    inYourExercise: 'In your exercise',
    realDomain: 'Actual domain',
    expectedDomain: 'Expected domain',
    practiceTitle: 'Practise',
    practiceLead: 'Four workplace situations. Choose what you would do: there is no grade, only explanations.',
    fictional: 'Fictional example',
    situationOf: (n, total) => `Situation ${n} of ${total}`,
    tone: { best: 'The right reflex', partial: 'Not enough', risky: 'Avoid' },
    yourChoice: 'Your choice',
    reflexToKeep: 'Reflex to keep',
    usualAddress: 'Usual address',
    receivedAddress: 'Address received',
    nextSituation: 'Next situation',
    seeResult: 'See what I keep from it',
    resultTitle: 'What you keep from it',
    resultBest: (best, total) => `${best} right reflex${best > 1 ? 'es' : ''} out of ${total}`,
    resultAll: 'The right reflexes are already there. Keep them in mind for your next unusual message.',
    resultSome: 'These situations are made to make you hesitate: what matters is knowing why, so you can do it again at the right moment.',
    retry: 'Do the situations again',
    recapTitle: 'To remember from these situations',
    mail: {
      window: 'Fictional mailbox',
      folders: { inbox: 'Inbox', sent: 'Sent', drafts: 'Drafts', spam: 'Junk email', trash: 'Bin' },
      actions: { reply: 'Reply', forward: 'Forward', delete: 'Delete', report: 'Report' },
      toMe: 'to me',
      me: 'me',
      from: 'From',
      name: 'Name',
      details: 'Show details',
      hideDetails: 'Hide details',
      senderCard: 'Sender details',
      address: 'Address',
      replyTo: 'Replies go to',
      to: 'To',
      date: 'Date',
      destination: 'Link destination',
      attachmentProps: 'Attachment properties',
      kind: 'Type',
      size: 'Size',
      hint: 'As in a real mailbox, you can examine everything before choosing: hover or tap the sender, the link, the attachment.',
      seen: 'examined',
      items: { sender: 'Sender', link: 'Link', attachment: 'Attachment' },
      linkNotice: 'Fictional example: nothing opens. In a real message, this click would have taken you to the page shown at the bottom.',
      attachmentNotice: 'Fictional example: the file does not open. In a real message, this click would have opened it.',
    },
    mistakeTitle: 'What if you already clicked?',
    mistakeLead: 'It happens to everyone, even the most careful people. What matters is to tell someone quickly: a fast alert often prevents the consequences.',
    mistakeTabsAria: 'Your situation',
    mistakeTabs: { clicked: 'I clicked or opened a file', entered: 'I entered information' },
    mistakeByPath: {
      CLICKED: 'You clicked the link in this simulation: nothing serious here, it is meant for practice. Here is what to do if it happened for real.',
      CREDENTIAL: 'You entered information on the simulated page: nothing was kept. Here is what to do if it happened for real.',
      VIEWED: 'This message was an exercise. Here is what to do if it happened for real.',
      DETECTED: 'You reported this message: exactly the right reflex. Here is what to do if you ever clicked anyway.',
    },
    avoidTitle: 'Above all, do not',
    procedure: 'Always follow your organisation’s procedure: it decides which measures to take.',
    reportFallback: 'No specific contact is given here: tell your IT service or your security contact.',
    essentialsTitle: 'The essentials to remember',
    fiveTitle: 'Five questions before you click',
    nextLead: 'Ready? A few quick questions to check the reflexes are there.',
    next: 'Continue to the quiz',
  },
  gestures: [
    {
      why: 'A message that rushes, threatens or flatters wants one thing: to make you act before you think. A few seconds of pause is enough to break the spell.',
      how: 'Leave the message open, without clicking or replying. Ask yourself: “Was I expecting this?” A genuine request can wait ten seconds.',
    },
    {
      why: 'The displayed name can be that of a colleague or a service you know: it is easy to fake. The full address says more.',
      how: 'Show the sender’s full address (by tapping or hovering over their name) and compare it with those you know: one changed letter is enough to fool you.',
      demo: {
        title: 'A familiar name, a different address',
        rows: [
          { label: 'Displayed name', value: ['Marie Durand'] },
          { label: 'Actual address', value: ['marie.durand@soc', { mark: 'l' }, 'ete.example'] },
        ],
        note: 'Here an “l” has replaced the “i” of “societe”.',
      },
    },
    {
      why: 'A button or link can show reassuring text and lead elsewhere. An unusual request, even a believable one, is confirmed somewhere other than in the message.',
      how: 'Hover over the link without clicking (long-press on mobile) to read its real destination. When in doubt, do not use the link: open the site yourself, or confirm through a channel you know (phone, internal messaging).',
      demo: {
        title: 'The displayed text proves nothing',
        rows: [
          { label: 'Button text', value: ['Access my account'] },
          { label: 'Actual destination', value: ['https://', { mark: 'acces-compte.verif-securite.example' }, '/connexion'] },
        ],
        note: 'Only the destination matters, not the button text.',
      },
    },
    {
      why: 'A doubt reported early also protects your colleagues: the same message often reaches several people. Reporting is never a waste of time, nor a confession.',
      how: 'Use your organisation’s report button or procedure, then do not follow up on the message. If you already clicked or replied, tell someone without waiting.',
    },
  ],
  situations: [
    {
      id: 'password-expiry',
      reflex: 0,
      place: 'Tuesday, 9:40 am — you are having your first coffee.',
      mail: {
        fromName: 'IT support',
        fromAddress: 'assistance@it-securite-compte.example',
        date: 'Tue. 9:38 am',
        subject: 'Your password expires in 30 minutes',
        lines: ['Hello,', 'Your password is about to expire. Unless you act, your account will be locked in 30 minutes.'],
        link: { text: 'Keep my access', href: 'https://connexion-it-securite-compte.example/reinitialiser?ref=8F3K2', as: 'button' },
        signature: ['IT support'],
      },
      question: 'What do you do?',
      options: [
        { text: 'I click the button right away so I do not lose access.', tone: 'risky', why: 'The “lock in 30 minutes” is the trap: pressure pushes you to click before checking, and the button can lead to a fake sign-in page.' },
        { text: 'I do not use the button: I open the usual site myself, or contact IT through a channel I know.', tone: 'best', why: 'You stay in control. If your password were really expiring, the usual site would tell you. If not, you just avoided the trap.' },
        { text: 'I reply to the email to ask whether it is genuine.', tone: 'partial', why: 'Replying means asking the person you doubt: they will confirm. Confirmation must go through a channel other than the message.' },
      ],
      takeaway: 'A message that rushes you does not have to be obeyed: check somewhere other than in the message.',
    },
    {
      id: 'lookalike-colleague',
      reflex: 1,
      place: 'Thursday, 2:15 pm — a message from a colleague you know well.',
      mail: {
        fromName: 'Marie Durand',
        fromAddress: 'marie.durand@soclete.example',
        date: 'Thu. 2:12 pm',
        subject: 'Quarter schedule to approve',
        lines: ['Hi, I am sharing the quarter schedule with you. Can you approve it before tonight?'],
        link: { text: 'Open the document', href: 'https://partage-documents-soclete.example/s/planning-t4', as: 'button' },
        signature: ['Marie'],
      },
      question: 'What do you do?',
      options: [
        { text: 'I read the full address: it does not match Marie’s. I open nothing and warn her through the usual messaging tool.', tone: 'best', why: 'A familiar name is not enough: the address gives the imitation away. Warning Marie through a safe channel also protects the rest of the team.' },
        { text: 'I delete the message without telling anyone.', tone: 'partial', why: 'You are safe, but neither Marie nor your team is warned, and others may have received the same message. Reporting protects everyone.' },
        { text: 'I open the document: it is Marie, I know her.', tone: 'risky', why: 'The displayed name is Marie’s, but the address is not. Someone you know can be imitated very easily.' },
      ],
      takeaway: 'A familiar name is not enough: read the full address.',
      reveal: { genuine: 'marie.durand@societe.example', received: ['marie.durand@soc', { mark: 'l' }, 'ete.example'] },
    },
    {
      id: 'urgent-request',
      reflex: 2,
      place: 'Friday, 5:50 pm — you are wrapping up the week.',
      mail: {
        fromName: 'General management',
        fromAddress: 'j.martin@direction-societe.example',
        replyTo: 'j.martin.direction@messagerie-privee.example',
        date: 'Fri. 5:46 pm',
        subject: 'Urgent and confidential',
        lines: ['I am in a meeting and cannot call. Send me the list of our suppliers’ bank details right now, by return email.', 'Please keep this discreet.'],
        signature: ['Jean Martin', 'Sent from my phone'],
      },
      question: 'What do you do?',
      options: [
        { text: 'I send the information: it is management, I cannot refuse.', tone: 'risky', why: 'The sender’s title creates pressure, not legitimacy. Once the information is sent, it cannot be taken back.' },
        { text: 'I reply: “Is this really you?”', tone: 'partial', why: 'If the address is spoofed, your reply reaches the author of the message, who will confirm. Here, replies would even go to a different address from the sender shown. The check must go through another channel.' },
        { text: 'I do not reply in the message: I confirm the request through another channel (call, internal messaging) before sending anything.', tone: 'best', why: 'Urgency, confidentiality, authority: a classic. A call to a number you know clears the doubt in a minute.' },
      ],
      takeaway: 'The more a request rushes you and comes from above, the more it deserves a check.',
    },
    {
      id: 'unexpected-invoice',
      reflex: 3,
      place: 'Monday, 11:05 am — you were not expecting any invoice.',
      mail: {
        fromName: 'Supplier accounts',
        fromAddress: 'factures@compta-fournisseurs.example',
        date: 'Mon. 11:02 am',
        subject: 'Invoice no. 2026-0412 — payment within 48 h',
        lines: ['Hello, please find attached the invoice awaiting payment.', 'Without payment within 48 h, penalties will apply.'],
        attachment: { name: 'Invoice_2026-0412.pdf.zip', kind: 'Compressed archive (.zip)', size: '214 KB' },
        signature: ['Accounts department'],
      },
      question: 'What do you do?',
      options: [
        { text: 'I forward it to an accounting colleague so they can look.', tone: 'partial', why: 'You pass the risk to someone else without warning them. It is better to report the message than to circulate it.' },
        { text: 'I do not open it, I report the message with my organisation’s procedure, and I check with the supplier through a contact I know.', tone: 'best', why: 'You protect your computer, and reporting lets the message be blocked for the other recipients.' },
        { text: 'I open the attachment to see which invoice it is.', tone: 'risky', why: 'Opening an unexpected attachment is one of the riskiest moves: it can be enough to compromise your computer. Here the name ends in “.pdf.zip”: it is not a plain PDF.' },
      ],
      takeaway: 'Unexpected attachment: do not open it, report it.',
    },
  ],
  avoid: ['Hide the incident or wait and see', 'Carry on on the suspicious site', 'Fix everything alone, without telling anyone'],
  mistake: {
    clicked: [
      { title: 'Stop right there', text: 'Close the page without entering or downloading anything. Enter no information, even if the page asks for it.' },
      { title: 'Tell someone quickly', text: 'Contact IT or your security contact, without waiting to see whether anything happens.' },
      { title: 'Say what happened', text: 'Explain what you did: link opened, file downloaded, at what time. Keep the message: it helps understand. No judgement: these details allow the right response.' },
      { title: 'Follow their instructions', text: 'They will tell you what to do. Do not try to fix everything alone.' },
    ],
    entered: [
      { title: 'Enter nothing more', text: 'Close the page and do not carry on with what it asks.' },
      { title: 'Tell someone immediately', text: 'When credentials have been given, every minute counts: alert IT or your security contact right away.' },
      { title: 'Say what was entered', text: 'Username, password, verification code… Knowing exactly what lets them choose the right measure. Keep the message.' },
      { title: 'Follow their instructions', text: 'They will guide you, for example to change a password. Wait for their guidance rather than acting alone.' },
    ],
  },
};

export const REFLEX_GUIDES: Record<Locale, ReflexGuide> = { fr: FR, en: EN };

/** Which kinds of clue the exercise's own message can illustrate for each reflex (by position: Stop, Look, Check, Act). */
const FLAG_TYPES_BY_GESTURE: FlagType[][] = [
  ['URGENCY', 'AUTHORITY', 'SECURITY'],
  ['SENDER', 'DOMAIN', 'VISUAL', 'LANGUAGE'],
  ['LINK', 'DESTINATION', 'REQUEST', 'ATTACHMENT', 'CONTEXT'],
  [],
];

/**
 * The clue of THIS exercise that best illustrates a reflex, or null. Only a message that really exists and was really analysed
 * qualifies: a generic fallback list says nothing about the person's own exercise.
 */
export function flagForGesture(moment: Pick<TeachableMoment, 'redFlags' | 'flagsSource' | 'scenario'>, gesture: number): RedFlag | null {
  if (!moment.scenario.present || moment.flagsSource === 'generic') return null;
  const candidates = (FLAG_TYPES_BY_GESTURE[gesture] ?? []).flatMap((type) => moment.redFlags.filter((flag) => flag.type === type));
  // A clue that shows the real value next to the expected one teaches more than one that only describes the risk.
  return candidates.find((flag) => flag.comparison) ?? candidates[0] ?? null;
}

/** Someone who typed into the simulated page starts on the « I entered information » path; everyone else on the lighter one. */
export function defaultMistakeTab(path: LearningPath): MistakeTab {
  return path === 'CREDENTIAL' ? 'entered' : 'clicked';
}

/** How many of the answers were the strongest one. Never shown as a grade: only to choose the tone of the closing sentence. */
export function countBest(situations: Situation[], chosen: Array<number | null>): number {
  return situations.reduce((sum, situation, index) => sum + (chosen[index] != null && situation.options[chosen[index]]?.tone === 'best' ? 1 : 0), 0);
}

/** Plain text of an emphasised string (for assistive technology and tests). */
export function plain(parts: Part[]): string {
  return parts.map((part) => (typeof part === 'string' ? part : part.mark)).join('');
}
