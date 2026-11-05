import type { TemplateFactory } from '../types';
import { field, foot, submit } from '../landing-kit';

/** 07 — Delivery: a parcel notification with a small fee. Easy: nothing ordered, generic greeting, fee request. */
export const build: TemplateFactory = (ctx) => {
  const host = `suivi.${ctx.domain}`;
  return {
    slug: 'colis-livraison-frais',
    version: 1,
    name: 'Colis en attente de livraison',
    description: 'Une notification de transporteur annonce un colis impossible à livrer et demande de replanifier avec de petits frais.',
    category: 'Livraison',
    libraryCategory: 'General',
    difficulty: 'EASY',
    channel: 'EMAIL',
    motivations: ['CONVENIENCE', 'FINANCIAL'],
    targetAudience: 'Tous les collaborateurs',
    estimatedMinutes: 3,
    objective: 'Identifier un lien inattendu et une demande de paiement',
    learningObjectiveKeys: ['verify_context', 'recognize_payment_request', 'verify_link'],
    tags: ['delivery', 'link', 'sender', 'payment', 'credential', 'social-engineering'],
    sender: { name: 'Colis Express — Suivi', subdomain: 'suivi', local: 'livraison', replyToLocal: 'no-reply' },
    email: {
      subject: 'Votre colis n’a pas pu être livré — replanifiez la livraison',
      preheader: 'Frais de redistribution de 1,49 € pour reprogrammer votre livraison.',
      brand: { name: 'Colis Express', color: '#d9480f' },
      greeting: 'Cher client,',
      paragraphs: [
        'Notre livreur n’a pas pu vous remettre votre colis ce matin : personne n’était présent à l’adresse indiquée.',
        'Pour reprogrammer la livraison, des frais de redistribution de <strong>1,49 €</strong> sont à régler. Sans action de votre part, le colis sera retourné à l’expéditeur sous 3 jours.',
      ],
      facts: [['Numéro de suivi', 'CE 7842 1190 04 FR'], ['Statut', 'Livraison impossible'], ['Frais de redistribution', '1,49 €']],
      cta: { label: 'Reprogrammer la livraison' },
      after: ['Ce message est envoyé automatiquement. Ne répondez pas à cet e-mail.'],
      footer: ['Colis Express — Service de livraison de colis.', 'Suivi · Aide · Conditions générales'],
    },
    landing: {
      name: 'Suivi de colis — reprogrammation de livraison',
      description: 'Page de suivi de colis simulée : frise de suivi et panneau de reprogrammation avec connexion à l’espace client. Aucun paiement.',
      body: `<div class="hx-page hx-t-track"><div class="hx-topbar"><div class="hx-brand"><span class="hx-dot" style="background-color:#d9480f"></span><span>Colis Express</span></div><span class="hx-small" style="color:#3a2f00">Suivi de colis</span></div>
<div class="hx-main"><div class="hx-panel"><h1 style="font-size:20px;font-weight:700;margin-bottom:4px">Suivi du colis CE 7842 1190 04 FR</h1><p class="hx-muted" style="margin-bottom:18px">Dernière mise à jour aujourd’hui, 09:42</p>
<ol class="hx-steps"><li class="done"><b>Colis pris en charge</b>Centre de tri régional</li><li class="done"><b>En cours de livraison</b>Départ du dépôt local</li><li class="now"><b>Livraison impossible</b>Personne n’était présent à l’adresse</li><li><b>Livraison reprogrammée</b>En attente de votre action</li></ol></div>
<div class="hx-panel"><h2 style="font-size:18px;font-weight:700;margin-bottom:6px">Reprogrammer la livraison</h2><p class="hx-muted" style="margin-bottom:16px">Connectez-vous à votre espace Colis pour choisir un nouveau créneau.</p>
<form class="hx-form">${field('Adresse e-mail', 'email', 'Votre adresse e-mail')}${field('Mot de passe', 'password', 'Mot de passe de l’espace Colis')}${submit('Continuer')}</form>${foot(['Aide', 'Conditions', 'Confidentialité'])}</div></div></div>`,
    },
    curated: {
      title: 'Un colis que vous n’attendiez peut-être pas',
      intro: 'Presque tout le monde attend un colis : le scénario est utilisé en permanence parce qu’il marche.',
      whatHappened: 'Le message annonçait une livraison échouée et demandait de régler de petits frais. Le lien menait à une fausse page de suivi qui demandait de se connecter. Les frais faibles servent à faire baisser votre vigilance.',
      correctBehavior: ['Ne cliquez pas : ouvrez le site du transporteur en saisissant vous-même l’adresse.', 'Cherchez le numéro de suivi dans vos commandes réelles.', 'Ne payez jamais de frais demandés via un lien reçu par message.'],
      takeaways: ['Un colis se suit depuis le site du transporteur ou l’application que vous avez installée.', 'Une petite somme demandée par lien est un signal fort.', 'Un message qui s’adresse à « cher client » ne vous connaît pas.'],
      recommendation: 'Avais-je commandé quelque chose ? Le transporteur est-il celui que j’ai choisi ? Où mène le lien ? Puis passer par l’application ou le site officiel.',
      learningObjectives: ['Identifier un lien de livraison inattendu', 'Reconnaître une demande de paiement suspecte', 'Vérifier la source via le site officiel'],
      redFlags: [
        { code: 'CONTEXT', where: 'email', severity: 'MEDIUM', label: 'Aucune commande en cours', description: 'Le colis n’est relié à aucune commande précise.', explanation: 'Le message ne cite ni expéditeur ni contenu. Il vise un maximum de personnes : quelqu’un attend forcément un colis.', recommendedAction: 'Vérifier dans vos commandes avant de cliquer.', target: { field: 'body', text: 'pas pu vous remettre votre colis' } },
        { code: 'LANGUAGE', where: 'email', severity: 'LOW', subtle: true, label: 'Une formule d’accueil générique', description: 'Le message commence par « Cher client, ».', explanation: 'Un transporteur qui a votre adresse connaît en général votre nom. Une formule générique est un indice classique.', recommendedAction: 'Comparer avec les messages habituels du transporteur.', target: { field: 'body', text: 'Cher client,' } },
        { code: 'UNEXPECTED_REQUEST', where: 'email', severity: 'HIGH', label: 'Une petite somme à régler', description: 'Des frais de 1,49 € sont demandés pour reprogrammer.', explanation: 'Une somme minime rend la demande anodine. Une vraie reprogrammation ne se paie pas via un lien reçu.', recommendedAction: 'Ne jamais payer via un lien reçu ; passer par le site officiel.', target: { field: 'body', text: 'frais de redistribution de 1,49 €' } },
        { code: 'SENDER', where: 'email', severity: 'MEDIUM', label: 'Un expéditeur au nom générique', description: 'L’expéditeur est « Suivi » sur un domaine sans lien avec le transporteur.', explanation: 'Le nom affiché reprend celui d’un transporteur, l’adresse réelle non.', recommendedAction: 'Afficher l’adresse complète.', target: { field: 'sender', text: host } },
        { code: 'LINK_DESTINATION', where: 'email', severity: 'HIGH', label: 'Le lien de reprogrammation', description: 'Le bouton mène vers une page de connexion.', explanation: 'Une reprogrammation se fait depuis le site ou l’application du transporteur que vous avez déjà.', recommendedAction: 'Ouvrir le site officiel en saisissant l’adresse vous-même.', target: { field: 'link' } },
      ],
      quiz: [
        { id: 'q1', kind: 'single', stem: 'Vous attendez effectivement un colis. Que faire quand même ?', options: ['Cliquer, c’est probablement le mien', 'Suivre le colis depuis le site ou l’application du transporteur', 'Payer les frais, c’est peu', 'Transférer à l’expéditeur'], correct: [1], explanationCorrect: 'Oui : passez par le site ou l’application du transporteur, pas par le message.', explanationIncorrect: 'Même si vous attendez un colis, le message n’a pas à être votre point d’entrée.' },
        { id: 'q2', kind: 'single', stem: 'On vous demande 1,49 € via un lien. Quel est le bon réflexe ?', options: ['Payer, la somme est faible', 'Ne rien payer et vérifier sur le site officiel', 'Payer seulement avec une carte virtuelle', 'Demander à un collègue'], correct: [1], explanationCorrect: 'Exactement : une petite somme demandée par lien est un signal fort.', explanationIncorrect: 'Le montant faible est justement fait pour baisser votre vigilance. Ne payez pas via le lien.' },
      ],
    },
    riskSignals: ['EXPOSED', 'OPENED', 'CLICKED', 'LANDING_VISITED', 'CREDENTIAL_INTERACTION', 'REPORTED'],
    retest: { afterDays: 30, recommendedDifficulty: 'MEDIUM', focus: ['verify_context', 'recognize_payment_request'], successCriteria: 'REPORTED_OR_NO_INTERACTION' },
    qualityScore: 80,
  };
};
