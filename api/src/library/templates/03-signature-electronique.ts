import type { TemplateFactory } from '../types';
import { field, foot, submit } from '../landing-kit';

/** 03 — Documents: an e-signature request. Medium: plausible process, wrong requester and context. */
export const build: TemplateFactory = (ctx) => {
  const host = `signature.${ctx.domain}`;
  return {
    slug: 'signature-electronique-avenant',
    version: 1,
    name: 'Document à signer électroniquement',
    description: 'Une demande de signature électronique pour un « avenant » émane d’un demandeur inconnu, via un service de signature.',
    category: 'Documents & Signature',
    libraryCategory: 'Documents',
    difficulty: 'MEDIUM',
    channel: 'EMAIL',
    motivations: ['DOCUMENT', 'ROUTINE'],
    targetAudience: 'Managers, assistants, services support',
    estimatedMinutes: 4,
    objective: 'Reconnaître une demande de signature inattendue',
    learningObjectiveKeys: ['verify_requester', 'verify_context', 'verify_link'],
    tags: ['document', 'signature', 'credential', 'link', 'sender', 'social-engineering'],
    sender: { name: 'SignaPro', subdomain: 'signature', local: 'envoi', replyToLocal: 'no-reply' },
    email: {
      subject: 'Document à signer : Avenant au contrat de prestation',
      preheader: 'Une signature électronique est attendue pour finaliser ce document.',
      brand: { name: 'SignaPro', color: '#12294a' },
      heading: 'Vous avez un document à signer',
      paragraphs: [
        '<strong>Claire Vasseur</strong> vous a envoyé un document pour signature électronique.',
        'Merci de relire le document puis d’apposer votre signature. Le document restera disponible pendant 7 jours.',
      ],
      facts: [['Document', 'Avenant au contrat de prestation'], ['Demandeur', 'Claire Vasseur — Direction juridique'], ['Signataires', '2 (dont vous)']],
      cta: { label: 'Consulter et signer' },
      after: ['Pour protéger la confidentialité du document, ne transférez pas ce message.'],
      footer: ['SignaPro — Signature électronique de documents.', 'Ce message contient un lien personnel. Conditions d’utilisation · Confidentialité'],
    },
    landing: {
      name: 'Signature électronique — visionneuse de document',
      description: 'Interface de signature simulée : aperçu du document, zone de signature et identification du signataire.',
      documentName: 'Avenant au contrat de prestation',
      body: `<div class="hx-page hx-t-sign"><div class="hx-topbar"><div class="hx-brand"><span class="hx-dot" style="background-color:#f2b705"></span><span>SignaPro</span></div><span class="hx-small" style="color:#cbd5e1">Signature électronique — session sécurisée</span></div>
<div class="hx-main"><div class="hx-paper"><p class="hx-small">DOCUMENT 1 SUR 1</p><h2 style="font-size:22px;font-weight:700;margin-top:6px;margin-bottom:16px">Avenant au contrat de prestation</h2><div class="hx-line w90"></div><div class="hx-line"></div><div class="hx-line w80"></div><div class="hx-line w60"></div><div class="hx-line w90"></div><div class="hx-line w40"></div><div class="hx-sign-box">Signature du destinataire — zone à signer</div></div>
<div class="hx-panel"><h1 style="font-size:19px;font-weight:700;margin-bottom:6px">Identifiez-vous pour signer</h1><p class="hx-muted" style="margin-bottom:16px">Demande de Claire Vasseur — Direction juridique</p>
<form class="hx-form">${field('Adresse e-mail', 'email', 'Votre adresse e-mail')}${field('Mot de passe de votre messagerie', 'password', 'Mot de passe')}<label class="hx-check"><input type="checkbox" /><span>J’accepte de signer ce document par voie électronique.</span></label>${submit('Commencer')}</form>${foot(['Aide', 'Confidentialité'])}</div></div></div>`,
    },
    curated: {
      title: 'Une signature demandée sans contexte',
      intro: 'Les demandes de signature sont courantes en entreprise : c’est ce qui les rend crédibles.',
      whatHappened: 'Le message mimait une notification de signature électronique pour un avenant. La page ouverte vous demandait de saisir le mot de passe de votre messagerie « pour signer » : un service de signature n’a pas à le connaître.',
      correctBehavior: ['Ne signez rien et ne cliquez pas depuis un message que vous n’attendiez pas.', 'Contactez le demandeur annoncé par un canal que vous connaissez (téléphone, messagerie interne).', 'Vérifiez auprès de votre équipe juridique si un avenant est en cours.'],
      takeaways: ['Une signature demandée sans échange préalable se vérifie avec le demandeur.', 'Aucun service de signature ne vous demande le mot de passe de votre messagerie.', 'Le nom d’un demandeur crédible dans le texte ne remplace pas la vérification de l’expéditeur réel.'],
      recommendation: 'Demandeur connu ? Dossier en cours ? Adresse cohérente ? Si l’une des réponses est « non » ou « je ne sais pas », vérifier avant de cliquer.',
      learningObjectives: ['Reconnaître une demande de signature inattendue', 'Vérifier le demandeur par un autre canal', 'Comprendre pourquoi un mot de passe de messagerie n’a rien à faire ici'],
      redFlags: [
        { code: 'UNEXPECTED_REQUEST', where: 'email', severity: 'HIGH', label: 'Une signature que personne ne vous a annoncée', description: 'Un avenant est à signer sans échange préalable.', explanation: 'Un document contractuel est presque toujours annoncé par ses interlocuteurs avant l’envoi. Ici rien ne l’explique.', recommendedAction: 'Contacter le demandeur par un autre canal avant de faire quoi que ce soit.', target: { field: 'body', text: 'vous a envoyé un document pour signature électronique' } },
        { code: 'SENDER', where: 'email', severity: 'MEDIUM', subtle: true, label: 'Le demandeur et l’expéditeur réel', description: 'Le message cite une personne de la direction juridique, mais l’adresse est celle d’un service.', explanation: 'Un nom de demandeur crédible dans le texte n’est pas une preuve : il se copie en un instant.', recommendedAction: 'Vérifier le demandeur dans l’annuaire de l’entreprise.', target: { field: 'sender', text: host } },
        { code: 'CONTEXT', where: 'email', severity: 'MEDIUM', label: 'Un dossier dont vous n’avez pas entendu parler', description: 'L’« avenant au contrat de prestation » ne correspond à aucun dossier que vous suivez.', explanation: 'Même très plausible, un document sans dossier connu est un signal. Les messages efficaces choisissent des sujets banals.', recommendedAction: 'Se demander : suis-je concerné par ce contrat ?', target: { field: 'subject', text: 'Avenant au contrat de prestation' } },
        { code: 'LINK_DESTINATION', where: 'email', severity: 'HIGH', label: 'Où mène « Consulter et signer »', description: 'Le bouton renvoie vers une page qui demande une identification.', explanation: 'Le service de signature réel identifie par un lien personnel, pas par le mot de passe de votre messagerie.', recommendedAction: 'Ne jamais saisir de mot de passe sur une page ouverte depuis un message.', target: { field: 'link' } },
        { code: 'UNEXPECTED_LOGIN', where: 'landing', severity: 'HIGH', label: 'Le mot de passe de votre messagerie', description: 'La page demande « le mot de passe de votre messagerie » pour signer.', explanation: 'Un service de signature n’a aucune raison de le connaître. C’est le vrai piège du scénario.', recommendedAction: 'Fermer la page et signaler le message.', target: { field: 'none' } },
      ],
      quiz: [
        { id: 'q1', kind: 'single', stem: 'Qu’auriez-vous dû vérifier avant de cliquer sur « Consulter et signer » ?', options: ['La taille du document', 'Si ce document était attendu, et auprès du demandeur annoncé', 'La couleur de l’interface', 'La date de création du message'], correct: [1], explanationCorrect: 'Oui : le contexte et le demandeur, avec un canal que vous choisissez.', explanationIncorrect: 'Ces éléments ne prouvent rien. Il faut confirmer avec le demandeur par un autre canal.' },
        { id: 'q2', kind: 'single', stem: 'La page vous demande le mot de passe de votre messagerie pour signer. Que faites-vous ?', options: ['Je le saisis, c’est un service sécurisé', 'Je m’arrête : ce service n’a pas à le connaître', 'Je saisis un ancien mot de passe', 'Je le saisis mais je change de mot de passe ensuite'], correct: [1], explanationCorrect: 'Exactement. Un mot de passe saisi sur une fausse page est déjà compromis.', explanationIncorrect: 'Le mot de passe saisi serait déjà compromis. Le bon réflexe est de s’arrêter et de signaler.' },
        { id: 'q3', kind: 'multiple', stem: 'Dans votre environnement professionnel, quels réflexes avez-vous face à une demande de signature inattendue ?', options: ['Appeler le demandeur avec un numéro connu', 'Vérifier le dossier auprès du service concerné', 'Signaler le message', 'Signer pour ne pas bloquer le dossier'], correct: [0, 1, 2], explanationCorrect: 'Vérifier avec le demandeur, contrôler le dossier et signaler : c’est la bonne combinaison.', explanationIncorrect: 'Signer « pour ne pas bloquer » est précisément ce que l’attaquant cherche. Vérifiez d’abord et signalez.' },
      ],
    },
    riskSignals: ['EXPOSED', 'OPENED', 'CLICKED', 'LANDING_VISITED', 'CREDENTIAL_INTERACTION', 'REPORTED'],
    retest: { afterDays: 45, recommendedDifficulty: 'HARD', focus: ['verify_requester', 'verify_context'], successCriteria: 'REPORTED_OR_NO_INTERACTION' },
    qualityScore: 86,
  };
};
