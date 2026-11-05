import type { TemplateFactory } from '../types';
import { field, foot, submit } from '../landing-kit';

/** 02 — Collaboration: a shared document nobody was expecting. Easy: several visible inconsistencies. */
export const build: TemplateFactory = (ctx) => {
  const host = `partage.${ctx.domain}`;
  return {
    slug: 'document-partage-collaboratif',
    version: 1,
    name: 'Document partagé à consulter',
    description: 'Un collègue supposé vous a partagé un document sur une plateforme collaborative : le document n’était pas attendu.',
    category: 'Collaboration',
    libraryCategory: 'Collaboration',
    difficulty: 'EASY',
    channel: 'EMAIL',
    motivations: ['CURIOSITY', 'COLLABORATION'],
    targetAudience: 'Tous les collaborateurs',
    estimatedMinutes: 3,
    objective: 'Vérifier si un document partagé était attendu',
    learningObjectiveKeys: ['verify_sender', 'verify_context', 'verify_link'],
    tags: ['collaboration', 'document', 'cloud', 'credential', 'sender', 'link', 'social-engineering'],
    sender: { name: 'Atelier Docs', subdomain: 'partage', local: 'notifications', replyToLocal: 'no-reply' },
    email: {
      subject: 'Un document a été partagé avec vous',
      preheader: 'Marc Delorme vous a donné accès à « Points en suspens — à relire ».',
      brand: { name: 'Atelier Docs', color: '#3367d6' },
      greeting: 'Bonjour,',
      paragraphs: [
        '<strong>Marc Delorme</strong> a partagé un document avec vous et vous invite à le consulter.',
        'Un commentaire est associé : « Peux-tu regarder ça rapidement ? Merci d’avance. »',
      ],
      facts: [['Document', 'Points en suspens — à relire'], ['Partagé par', 'Marc Delorme'], ['Accès', 'Lecture et commentaires']],
      cta: { label: 'Ouvrir le document' },
      after: ['Vous recevez ce message car quelqu’un a saisi votre adresse e-mail pour vous partager un fichier.'],
      footer: ['Atelier Docs — Édition collaborative de documents.', 'Vous ne souhaitez plus recevoir ces notifications ? Gérez vos préférences.'],
    },
    landing: {
      name: 'Document partagé — visionneuse collaborative',
      description: 'Visionneuse de document partagé floutée, avec invitation à se connecter pour l’afficher.',
      documentName: 'Points en suspens — à relire',
      body: `<div class="hx-page hx-t-docs"><div class="hx-topbar"><div class="hx-brand"><span class="hx-doc-icon">D</span><span>Points en suspens — à relire</span></div><span class="hx-pill">Partagé avec vous</span></div>
<div class="hx-stage"><div class="hx-doc hx-paper"><h2 style="font-size:26px;font-weight:700">Points en suspens</h2><div class="hx-line w80"></div><div class="hx-line"></div><div class="hx-line w90"></div><div class="hx-line w60"></div><div class="hx-line"></div><div class="hx-line w80"></div><div class="hx-line w40"></div><div class="hx-line"></div><div class="hx-line w90"></div></div>
<div class="hx-overlay"><div class="hx-card"><span class="hx-doc-icon">D</span><h1 class="hx-title">Connectez-vous pour afficher le document</h1><p class="hx-sub">Le propriétaire a limité l’accès aux personnes identifiées.</p>
<form class="hx-form">${field('Adresse e-mail', 'email', 'Votre adresse e-mail')}${field('Mot de passe', 'password', 'Mot de passe')}${submit('Afficher le document')}</form>${foot(['Aide', 'Confidentialité', 'Conditions'])}</div></div></div></div>`,
    },
    curated: {
      title: 'Un document que vous n’attendiez pas',
      intro: 'Un partage de fichier est un geste banal : c’est pour cela qu’il sert si souvent de prétexte.',
      whatHappened: 'Le message prétendait qu’un collègue vous partageait un document, avec un commentaire très court. Le lien menait à une fausse visionneuse qui demandait de se connecter pour « afficher » le fichier.',
      correctBehavior: ['Ne cliquez pas tant que vous n’avez pas vérifié.', 'Demandez à la personne, par un autre canal, si elle vous a bien partagé ce document.', 'Ouvrez vos documents depuis votre espace habituel, pas depuis le lien.'],
      takeaways: ['Un document non attendu se vérifie auprès de la personne, par un autre canal.', 'Une adresse d’expéditeur qui ne ressemble pas à celle de la personne annoncée est un signal fort.', 'Un service de documents ne devrait pas vous redemander votre mot de passe pour afficher un fichier.'],
      recommendation: 'Attendais-je ce document ? Connais-je vraiment cet expéditeur ? Où mène réellement le lien ? Trois questions, dix secondes.',
      learningObjectives: ['Vérifier si un document était attendu', 'Contrôler l’expéditeur réel', 'Vérifier la destination du lien'],
      redFlags: [
        { code: 'UNEXPECTED_DOCUMENT', where: 'email', severity: 'MEDIUM', label: 'Un document que vous n’attendiez pas', description: 'Le message annonce un document « à relire » sans contexte.', explanation: 'Aucun projet, aucune réunion ni échange préalable ne l’explique. Un partage sans contexte doit se vérifier.', recommendedAction: 'Demander à la personne, par un autre canal, si le partage est de sa part.', target: { field: 'body', text: 'a partagé un document avec vous' } },
        { code: 'SENDER', where: 'email', severity: 'HIGH', label: 'Le nom annoncé et l’adresse réelle', description: 'Le message cite un collègue, mais provient d’une plateforme au nom générique.', explanation: 'Une notification de partage vient toujours de la plateforme, pas de la personne : le nom d’un collègue dans le texte ne prouve rien.', recommendedAction: 'Comparer le nom cité avec l’adresse réelle de l’expéditeur.', target: { field: 'sender', text: host } },
        { code: 'CONTEXT', where: 'email', severity: 'MEDIUM', label: 'Un commentaire vague et pressant', description: 'Le commentaire « Peux-tu regarder ça rapidement ? » ne précise rien.', explanation: 'Un message volontairement vague pousse à ouvrir pour comprendre. Une vraie demande dit de quoi il s’agit.', recommendedAction: 'Se méfier d’une demande qui ne dit pas de quoi elle parle.', target: { field: 'body', text: 'regarder ça rapidement' } },
        { code: 'LINK', where: 'email', severity: 'HIGH', label: 'Le lien « Ouvrir le document »', description: 'Le bouton mène à une page de connexion, pas au document.', explanation: 'Un vrai document s’ouvre sans nouvelle saisie de mot de passe si vous êtes déjà connecté à la plateforme.', recommendedAction: 'Ouvrir la plateforme vous-même plutôt que passer par le lien.', target: { field: 'link' } },
        { code: 'LANGUAGE', where: 'email', severity: 'LOW', subtle: true, label: 'Une formule d’accueil générique', description: 'Le message commence par « Bonjour, » sans votre nom.', explanation: 'Une notification réelle de votre plateforme vous nomme généralement. Ce n’est pas une preuve, c’est un indice de plus.', recommendedAction: 'Croiser plusieurs indices avant de conclure.', target: { field: 'body', text: 'Bonjour,' } },
      ],
      quiz: [
        { id: 'q1', kind: 'single', stem: 'Quelle vérification aurait suffi à repérer ce message ?', options: ['Compter le nombre de mots', 'Demander à Marc s’il avait bien partagé ce document', 'Regarder l’heure d’envoi', 'Vérifier la taille du fichier'], correct: [1], explanationCorrect: 'Oui : un message de vérification à la personne, par un autre canal, règle la question en une minute.', explanationIncorrect: 'Seule la personne concernée peut confirmer qu’elle a partagé le document.' },
        { id: 'q2', kind: 'single', stem: 'La page demande votre mot de passe pour afficher un document partagé. Que pensez-vous ?', options: ['C’est normal, c’est pour la sécurité', 'C’est suspect : je fermerai la page et vérifierai autrement', 'Je saisis un mot de passe différent du mien', 'Je réessaie plus tard'], correct: [1], explanationCorrect: 'Oui : afficher un document partagé ne devrait pas vous demander de mot de passe si vous êtes déjà connecté.', explanationIncorrect: 'Saisir un autre mot de passe ne protège pas : le bon réflexe est de fermer la page et de vérifier.' },
      ],
    },
    riskSignals: ['EXPOSED', 'OPENED', 'CLICKED', 'LANDING_VISITED', 'CREDENTIAL_INTERACTION', 'REPORTED'],
    retest: { afterDays: 30, recommendedDifficulty: 'MEDIUM', focus: ['verify_sender', 'verify_context'], successCriteria: 'REPORTED_OR_NO_INTERACTION' },
    qualityScore: 82,
  };
};
