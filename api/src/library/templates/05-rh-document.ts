import type { TemplateFactory } from '../types';
import { field, foot, submit } from '../landing-kit';

/** 05 — HR: a routine HR document notification. Hard: no urgency at all, credibility comes from routine and authority. */
export const build: TemplateFactory = (ctx) => {
  const host = `rh-documents.${ctx.domain}`;
  return {
    slug: 'rh-document-disponible',
    version: 1,
    name: 'Document RH disponible',
    description: 'Une notification du « service RH » indique qu’un document personnel est disponible sur le portail. Aucune urgence : le scénario repose sur la routine.',
    category: 'Ressources humaines',
    libraryCategory: 'HR',
    difficulty: 'HARD',
    channel: 'EMAIL',
    motivations: ['AUTHORITY', 'ROUTINE', 'CURIOSITY'],
    targetAudience: 'Tous les collaborateurs',
    estimatedMinutes: 5,
    objective: 'Ne pas faire confiance d’office à une communication RH',
    learningObjectiveKeys: ['verify_process', 'verify_context', 'verify_domain'],
    tags: ['hr', 'document', 'credential', 'authority', 'process', 'link', 'social-engineering'],
    sender: { name: 'Service RH — Ressources humaines', subdomain: 'rh-documents', local: 'ressources-humaines', replyToLocal: 'no-reply' },
    email: {
      subject: 'Votre document RH est disponible sur le portail',
      preheader: 'Un nouveau document a été déposé dans votre espace personnel.',
      brand: { name: 'Espace Collaborateur', color: '#0f766e' },
      heading: 'Nouveau document dans votre espace',
      greeting: 'Bonjour {{first_name}},',
      paragraphs: [
        'Un nouveau document vous concernant a été déposé dans votre espace personnel par le service des Ressources humaines.',
        'Il contient des informations relatives à votre situation. Nous vous invitons à le consulter dès que possible via le portail collaborateur.',
      ],
      facts: [['Document', 'Situation individuelle — {{campaign_date}}'], ['Déposé par', 'Ressources humaines'], ['Confidentialité', 'Document personnel']],
      cta: { label: 'Consulter le document' },
      after: ['Ce document est strictement personnel. Merci de ne pas transférer ce message.'],
      signature: ['Le service Ressources humaines', '{{company_name}}'],
      footer: ['Message automatique du portail collaborateur — merci de ne pas répondre.', 'Vos données personnelles sont traitées conformément à la politique de confidentialité de {{company_name}}.'],
    },
    landing: {
      name: 'Portail RH — consultation d’un document',
      description: 'Portail RH simulé : notification, fiche du document (date, référence) et authentification pour le consulter.',
      documentName: 'Situation individuelle',
      body: `<div class="hx-page hx-t-hr"><div class="hx-topbar"><div class="hx-brand"><span class="hx-dot" style="background-color:#5eead4"></span><span>Espace Collaborateur</span></div><span class="hx-small" style="color:#ccfbf1">Ressources humaines</span></div>
<div class="hx-main"><div class="hx-banner"><span class="hx-dot" style="background-color:#0f766e;width:22px;height:22px;border-radius:50%"></span><div><b>1 nouveau document</b><br />Déposé par le service des Ressources humaines dans votre espace personnel.</div></div>
<div class="hx-panel"><h1 style="font-size:20px;font-weight:700;margin-bottom:14px">Situation individuelle</h1><div class="hx-kv"><span>Date de dépôt</span><b>{{campaign_date}}</b><span>Référence</span><b>RH-2026-0418</b><span>Type</span><b>Document personnel</b><span>Statut</span><b>Non consulté</b></div></div>
<div class="hx-panel"><h2 style="font-size:17px;font-weight:700;margin-bottom:6px">Authentification requise</h2><p class="hx-muted" style="margin-bottom:16px">Pour protéger vos données personnelles, identifiez-vous avant de consulter ce document.</p>
<form class="hx-form">${field('Identifiant ou adresse e-mail', 'email', 'prenom.nom')}${field('Mot de passe', 'password', 'Mot de passe')}${submit('Consulter le document')}</form>${foot(['Aide', 'Protection des données', 'Mentions légales'])}</div></div></div>`,
    },
    curated: {
      title: 'Une notification RH qui n’avait rien d’urgent',
      intro: 'Ce message n’imposait aucun délai. Il s’appuyait sur autre chose : la confiance que l’on accorde par défaut aux RH.',
      whatHappened: 'Le message imitait une notification de dépôt de document personnel. Rien ne pressait, mais l’envie de savoir ce que contient un « document vous concernant » suffit à faire cliquer. La page demandait ensuite vos identifiants.',
      correctBehavior: ['Passez par le portail RH habituel (favoris, intranet) plutôt que par le lien du message.', 'Si aucun document n’y figure, contactez les RH par un canal connu.', 'Signalez le message : il concerne potentiellement tous les collaborateurs.'],
      takeaways: ['Une communication RH se vérifie comme les autres : expéditeur, contexte, chemin habituel.', 'Un document personnel arrive par le canal habituel de votre entreprise, pas par un lien inattendu.', 'L’absence d’urgence n’est pas un gage de sécurité.'],
      recommendation: 'Vérifier le chemin habituel : mon entreprise dépose-t-elle les documents ainsi ? Si je n’en suis pas certain, j’ouvre le portail par mes favoris.',
      learningObjectives: ['Ne pas faire confiance automatiquement à une communication RH', 'Vérifier le chemin habituel de dépôt', 'Reconnaître un domaine d’expéditeur qui ne correspond pas'],
      redFlags: [
        { code: 'AUTHORITY', where: 'email', severity: 'MEDIUM', label: 'Une source d’autorité : les Ressources humaines', description: 'Le message se présente comme émanant du service des Ressources humaines.', explanation: 'On ouvre plus volontiers un message des RH, surtout s’il parle de « votre situation ». C’est un levier de confiance, pas une preuve.', recommendedAction: 'Appliquer la même vérification qu’à n’importe quel message.', target: { field: 'body', text: 'service des Ressources humaines' } },
        { code: 'CONTEXT', where: 'email', severity: 'MEDIUM', label: 'Aucune annonce préalable', description: 'Un document « vous concernant » sans échange préalable.', explanation: 'Le message reste volontairement vague sur le contenu pour attiser la curiosité. Un vrai dépôt est généralement annoncé ou prévisible.', recommendedAction: 'Se demander si un document était attendu à cette période.', target: { field: 'body', text: 'informations relatives à votre situation' } },
        { code: 'PROCESS', where: 'email', severity: 'MEDIUM', subtle: true, label: 'Un chemin inhabituel pour un document personnel', description: 'Le lien du message remplace le chemin habituel du portail.', explanation: 'Vos documents personnels sont accessibles par un chemin que vous connaissez. Passer par un lien reçu par e-mail contourne cette habitude.', recommendedAction: 'Ouvrir le portail par vos favoris ou l’intranet.', target: { field: 'body', text: 'via le portail collaborateur' } },
        { code: 'SENDER_DOMAIN', where: 'email', severity: 'MEDIUM', subtle: true, label: 'Le domaine de l’expéditeur', description: `Le message vient de « ${host} ».`, explanation: 'Le nom « Service RH » est affiché, mais le domaine réel n’est pas celui de votre entreprise. Il faut afficher l’adresse complète pour le voir.', recommendedAction: 'Comparer le domaine à celui de vos e-mails internes habituels.', target: { field: 'sender', text: host } },
        { code: 'LINK_DESTINATION', where: 'email', severity: 'HIGH', label: 'Où mène « Consulter le document »', description: 'Le bouton mène à une page d’authentification.', explanation: 'La page copie un portail RH et demande vos identifiants pour « protéger vos données ». C’est l’inverse.', recommendedAction: 'Ne pas s’authentifier depuis un lien reçu par e-mail.', target: { field: 'link' } },
      ],
      quiz: [
        { id: 'q1', kind: 'single', stem: 'Ce message n’était pas urgent. Pourquoi était-il quand même dangereux ?', options: ['Parce qu’il était long', 'Parce qu’il jouait sur la confiance envers les RH et la curiosité', 'Parce qu’il contenait un logo', 'Parce qu’il était envoyé en semaine'], correct: [1], explanationCorrect: 'Oui : la confiance et la curiosité remplacent ici l’urgence.', explanationIncorrect: 'L’absence d’urgence ne veut pas dire absence de risque : le levier était la confiance envers les RH et la curiosité.' },
        { id: 'q2', kind: 'single', stem: 'Comment vérifier qu’un document RH existe vraiment ?', options: ['Cliquer sur le lien du message', 'Ouvrir le portail par mes favoris et regarder', 'Répondre au message', 'Demander à un collègue de cliquer d’abord'], correct: [1], explanationCorrect: 'Oui : le chemin habituel vous dit ce qui existe réellement.', explanationIncorrect: 'Seul le portail ouvert par vos soins permet de savoir si un document existe.' },
        { id: 'q3', kind: 'multiple', stem: 'Vous recevez ce message au travail. Quels réflexes sont pertinents ?', options: ['Vérifier l’adresse complète de l’expéditeur', 'Ouvrir le portail RH par mes favoris', 'Signaler le message à l’équipe sécurité', 'Cliquer pour « juste regarder »'], correct: [0, 1, 2], explanationCorrect: 'Vérifier, passer par le chemin habituel, signaler : trois gestes courts.', explanationIncorrect: '« Juste regarder » suffit à ouvrir la page piégée. Les trois autres gestes protègent.' },
      ],
    },
    riskSignals: ['EXPOSED', 'OPENED', 'CLICKED', 'LANDING_VISITED', 'CREDENTIAL_INTERACTION', 'REPORTED'],
    retest: { afterDays: 60, recommendedDifficulty: 'HARD', focus: ['verify_process', 'verify_domain'], successCriteria: 'REPORTED_OR_NO_INTERACTION' },
    qualityScore: 90,
  };
};
