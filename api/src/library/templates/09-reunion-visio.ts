import type { TemplateFactory } from '../types';
import { field, foot, submit } from '../landing-kit';

/** 09 — Collaboration: a meeting invitation from someone you don't know. Hard: calm, plausible, no urgency. */
export const build: TemplateFactory = (ctx) => {
  const host = `invitations.${ctx.domain}`;
  return {
    slug: 'reunion-visio-invitation',
    version: 1,
    name: 'Invitation à une réunion en visioconférence',
    description: 'Une invitation à une réunion « Point de suivi — dossier partenaire » est envoyée par un organisateur externe inconnu.',
    category: 'Visioconférence',
    libraryCategory: 'Collaboration',
    difficulty: 'HARD',
    channel: 'EMAIL',
    motivations: ['COLLABORATION', 'ROUTINE', 'CURIOSITY'],
    targetAudience: 'Tous les collaborateurs, managers',
    estimatedMinutes: 4,
    objective: 'Vérifier l’organisateur et le contexte d’une invitation',
    learningObjectiveKeys: ['verify_organizer', 'verify_context', 'question_unexpected_login'],
    tags: ['collaboration', 'meeting', 'credential', 'sender', 'context', 'link', 'social-engineering'],
    sender: { name: 'MeetHub — Invitations', subdomain: 'invitations', local: 'reunions', replyToLocal: 'no-reply' },
    email: {
      subject: 'Invitation : Point de suivi — dossier partenaire (jeudi 10 h)',
      preheader: 'Antoine Renaud vous invite à une réunion en visioconférence.',
      brand: { name: 'MeetHub', color: '#5b5fc7' },
      heading: 'Vous êtes invité(e) à une réunion',
      greeting: 'Bonjour {{first_name}},',
      paragraphs: [
        '<strong>Antoine Renaud</strong> (Partenariats) vous invite à une réunion en visioconférence pour faire le point sur le dossier en cours.',
        'Vous pouvez rejoindre la réunion depuis votre navigateur, sans installation. Un ordre du jour sera partagé pendant la réunion.',
      ],
      facts: [['Réunion', 'Point de suivi — dossier partenaire'], ['Date', 'Jeudi, 10 h 00 (30 min)'], ['Organisateur', 'Antoine Renaud'], ['Participants', '4']],
      cta: { label: 'Rejoindre la réunion' },
      after: ['Si vous ne pouvez pas participer, ignorez simplement cette invitation.'],
      footer: ['MeetHub — Réunions en ligne.', 'Cette invitation contient un lien personnel. Ne la transférez pas.'],
    },
    landing: {
      name: 'Visioconférence — écran de pré-connexion',
      description: 'Écran « prêt à participer » d’une visioconférence simulée : aperçu caméra, participants et connexion.',
      body: `<div class="hx-page hx-t-meet"><div class="hx-main"><div><div class="hx-cam"><span class="hx-avatar">{{first_name}}</span><div class="hx-cam-bar"><span>Micro</span><span>Vidéo</span><span>Effets</span></div></div><p class="hx-small" style="margin-top:12px">Aperçu — votre caméra est désactivée</p></div>
<div class="hx-panel"><div class="hx-brand" style="margin-bottom:14px"><span class="hx-dot"></span><span>MeetHub</span></div><h1 style="font-size:21px;font-weight:700;margin-bottom:4px">Point de suivi — dossier partenaire</h1><p class="hx-muted" style="margin-bottom:16px">Jeudi, 10 h 00 · 4 participants</p>
<div class="hx-row hx-start" style="margin-bottom:16px"><span class="hx-avatar">AR</span><span class="hx-avatar">MC</span><span class="hx-avatar">JP</span><span class="hx-small">Antoine Renaud et 3 autres</span></div>
<form class="hx-form">${field('Adresse e-mail professionnelle', 'email', 'Votre adresse e-mail')}${field('Mot de passe', 'password', 'Mot de passe')}${submit('Se connecter et rejoindre')}</form>${foot(['Confidentialité', 'Aide'])}</div></div></div>`,
    },
    curated: {
      title: 'Une invitation d’un organisateur inconnu',
      intro: 'Une invitation à une réunion est un message de routine : il se lit vite et s’ouvre sans y penser.',
      whatHappened: 'Le message ressemblait à une invitation de visioconférence avec un organisateur crédible. La page demandait de « se connecter pour rejoindre » : de vraies invitations vous connectent avec votre compte habituel ou vous laissent entrer en invité, sans saisie sur une page inconnue.',
      correctBehavior: ['Ne cliquez pas : vérifiez si vous connaissez l’organisateur et si une réunion était prévue.', 'Ouvrez votre agenda ou votre outil de visioconférence habituel.', 'Répondez par un canal connu si l’invitation vous concerne réellement.'],
      takeaways: ['Une invitation d’un organisateur inconnu se vérifie avant de cliquer.', 'Un agenda fiable est plus sûr qu’un message : la réunion y figure ou non.', 'Se connecter pour rejoindre depuis un lien reçu est un signal.'],
      recommendation: 'Connais-je l’organisateur ? La réunion figure-t-elle dans mon agenda ? Sinon, ne pas cliquer et vérifier.',
      learningObjectives: ['Vérifier l’organisateur', 'Vérifier le contexte de la réunion', 'Reconnaître une invitation inhabituelle'],
      redFlags: [
        { code: 'SENDER', where: 'email', severity: 'MEDIUM', label: 'Un organisateur que vous ne connaissez pas', description: 'Le message cite une personne « de l’équipe Partenariats ».', explanation: 'Une invitation crédible cite souvent un service précis pour être plausible. Le nom seul ne prouve pas que la personne existe dans votre entreprise.', recommendedAction: 'Rechercher l’organisateur dans l’annuaire ou vos échanges.', target: { field: 'body', text: 'Antoine Renaud' } },
        { code: 'CONTEXT', where: 'email', severity: 'HIGH', label: 'Une réunion qui n’est pas dans votre agenda', description: 'Une réunion sur un « dossier en cours » dont vous n’avez pas connaissance.', explanation: 'Les invitations réelles apparaissent dans votre agenda et sont généralement annoncées. Ici, rien ne l’explique.', recommendedAction: 'Consulter votre agenda et interroger vos collègues.', target: { field: 'subject', text: 'dossier partenaire' } },
        { code: 'SENDER_DOMAIN', where: 'email', severity: 'MEDIUM', subtle: true, label: 'Un service d’invitation sans lien avec vos outils', description: `Le message vient de « ${host} ».`, explanation: 'Votre organisation utilise un outil de visioconférence précis. Une invitation venant d’un autre service est à vérifier.', recommendedAction: 'Comparer avec l’outil de visioconférence utilisé par votre entreprise.', target: { field: 'sender', text: host } },
        { code: 'UNEXPECTED_LOGIN', where: 'landing', severity: 'HIGH', label: 'Se connecter pour rejoindre', description: 'La page demande un mot de passe pour rejoindre la réunion.', explanation: 'Rejoindre une réunion ne nécessite pas de saisir un mot de passe sur une page ouverte par un message.', recommendedAction: 'Ne pas saisir de mot de passe : rejoindre depuis l’outil habituel.', target: { field: 'none' } },
        { code: 'LINK_DESTINATION', where: 'email', severity: 'MEDIUM', subtle: true, label: 'Le lien « Rejoindre la réunion »', description: 'Le bouton mène vers une page de connexion.', explanation: 'Son adresse n’est pas celle de votre outil de visioconférence.', recommendedAction: 'Survoler le lien avant de cliquer.', target: { field: 'link' } },
      ],
      quiz: [
        { id: 'q1', kind: 'single', stem: 'Quelle vérification simple aurait révélé le problème ?', options: ['Regarder si la réunion figure dans mon agenda', 'Compter les participants', 'Vérifier l’heure', 'Regarder la couleur du bouton'], correct: [0], explanationCorrect: 'Oui : votre agenda est la source la plus fiable des réunions qui vous concernent.', explanationIncorrect: 'Ces éléments se copient facilement. Votre agenda est la vérification la plus simple.' },
        { id: 'q2', kind: 'single', stem: 'La page demande de vous connecter pour rejoindre. Que faites-vous ?', options: ['Je me connecte pour rejoindre', 'Je ferme la page et je vérifie avec l’organisateur', 'Je saisis un mot de passe temporaire', 'Je partage le lien à mon équipe'], correct: [1], explanationCorrect: 'Exactement : fermer et vérifier.', explanationIncorrect: 'Ne pas se connecter depuis ce lien, et vérifier avec l’organisateur par un autre canal.' },
      ],
    },
    riskSignals: ['EXPOSED', 'OPENED', 'CLICKED', 'LANDING_VISITED', 'CREDENTIAL_INTERACTION', 'REPORTED'],
    retest: { afterDays: 60, recommendedDifficulty: 'EXPERT', focus: ['verify_organizer', 'verify_context'], successCriteria: 'REPORTED_OR_NO_INTERACTION' },
    qualityScore: 85,
  };
};
