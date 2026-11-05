import type { TemplateFactory } from '../types';
import { field, foot, submit } from '../landing-kit';

/** 08 — IT: a "verification of your access" from the IT service. Hard: authority + plausible policy, no shouting. */
export const build: TemplateFactory = (ctx) => {
  const host = `helpdesk-si.${ctx.domain}`;
  return {
    slug: 'it-verification-acces',
    version: 1,
    name: 'Vérification de votre accès professionnel',
    description: 'Le « service informatique » demande de vérifier l’accès professionnel dans le cadre d’une revue trimestrielle des comptes.',
    category: 'IT & Sécurité',
    libraryCategory: 'IT',
    difficulty: 'HARD',
    channel: 'EMAIL',
    motivations: ['AUTHORITY', 'ACCOUNT', 'ROUTINE'],
    targetAudience: 'Tous les collaborateurs',
    estimatedMinutes: 5,
    objective: 'Reconnaître l’autorité simulée du service informatique',
    learningObjectiveKeys: ['verify_authority', 'verify_process', 'verify_domain'],
    tags: ['it', 'identity', 'credential', 'authority', 'process', 'sender', 'timing', 'social-engineering'],
    sender: { name: 'Support Informatique — Sécurité des accès', subdomain: 'helpdesk-si', local: 'securite-acces', replyToLocal: 'securite-acces' },
    email: {
      subject: 'Votre accès professionnel nécessite une vérification',
      preheader: 'Revue trimestrielle des comptes : une action est attendue de votre part.',
      brand: { name: 'Support Informatique', color: '#0e7490' },
      heading: 'Revue trimestrielle des accès',
      greeting: 'Bonjour {{first_name}},',
      paragraphs: [
        'Dans le cadre de la revue trimestrielle des accès de {{company_name}}, les comptes n’ayant pas été vérifiés seront suspendus ce vendredi à 18 h.',
        'Nous vous demandons de confirmer votre accès professionnel en vous connectant au portail de vérification. L’opération prend environ une minute.',
        'Cette procédure est obligatoire et s’applique à l’ensemble des collaborateurs.',
      ],
      facts: [['Procédure', 'Revue trimestrielle des accès'], ['Échéance', 'Vendredi, 18 h'], ['Ticket', 'SI-2026-3308']],
      cta: { label: 'Vérifier mon accès' },
      after: ['Si vous avez déjà confirmé votre accès, vous pouvez ignorer ce message. Aucune réponse par e-mail n’est nécessaire.'],
      signature: ['Le Support Informatique'],
      footer: ['Support Informatique — Direction des systèmes d’information.', 'Ne communiquez jamais votre mot de passe par e-mail ou par téléphone.'],
    },
    landing: {
      name: 'Portail IT — vérification de l’accès',
      description: 'Portail de vérification IT simulé : panneau explicatif à gauche, formulaire de connexion à droite.',
      body: `<div class="hx-page hx-t-it"><div class="hx-split"><div class="hx-side"><div class="hx-brand" style="color:#fff"><span class="hx-dot" style="background-color:#22d3ee"></span><span>Support Informatique</span></div><h2 style="font-size:28px;font-weight:700;line-height:1.25">Vérification de vos accès</h2><p style="color:#94a3b8">Revue trimestrielle des comptes de l’organisation.</p><ul style="margin:0;padding-left:18px"><li>Confirmation de votre identité</li><li>Contrôle des droits d’accès</li><li>Mise à jour de la sécurité du compte</li></ul></div>
<div class="hx-form-wrap"><div class="hx-card"><h1 class="hx-title" style="margin-top:0">Connexion au portail</h1><p class="hx-sub">Identifiez-vous, {{first_name}}, pour confirmer votre accès.</p>
<form class="hx-form">${field('Identifiant professionnel', 'email', 'prenom.nom@entreprise')}${field('Mot de passe', 'password', 'Mot de passe')}${submit('Confirmer mon accès')}</form>${foot(['Assistance', 'Politique de sécurité'])}</div></div></div></div>`,
    },
    curated: {
      title: 'Le service informatique qui demande votre mot de passe',
      intro: 'L’autorité du service informatique rend le message crédible. Mais ce service ne demande pas ce genre de vérification par lien.',
      whatHappened: 'Le message reprenait le vocabulaire d’une procédure interne (« revue trimestrielle ») et fixait une échéance raisonnable. La page ouverte demandait vos identifiants pour « confirmer votre accès » : une vraie équipe informatique n’en a pas besoin.',
      correctBehavior: ['Ne cliquez pas : contactez le support informatique par le canal habituel (ticket, téléphone interne).', 'Vérifiez sur l’intranet si une revue des accès est annoncée.', 'Ne communiquez jamais votre mot de passe, même au « support ».'],
      takeaways: ['Le support informatique ne demande jamais votre mot de passe.', 'Une procédure obligatoire est annoncée sur des canaux internes, pas seulement par un lien.', 'Un compte « suspendu vendredi » est un levier de pression, même modéré.'],
      recommendation: 'Autorité annoncée ? Chemin habituel ? Échéance ? Si la demande passe par un lien de connexion, vérifier par le canal officiel avant d’agir.',
      learningObjectives: ['Reconnaître l’autorité simulée', 'Vérifier l’expéditeur et le domaine', 'Ne pas se reconnecter depuis un lien reçu'],
      redFlags: [
        { code: 'AUTHORITY', where: 'email', severity: 'MEDIUM', label: 'Le poids du service informatique', description: 'Le message se présente comme une procédure obligatoire du service informatique.', explanation: 'Une consigne du support est plus facilement suivie sans vérification. C’est précisément pour cela qu’elle est imitée.', recommendedAction: 'Confirmer auprès du support par un canal officiel.', target: { field: 'body', text: 'Cette procédure est obligatoire' } },
        { code: 'SENDER_DOMAIN', where: 'email', severity: 'MEDIUM', subtle: true, label: 'Un domaine qui ressemble à un support interne', description: `Le message vient de « ${host} ».`, explanation: 'Le préfixe évoque un « helpdesk », mais le domaine réel n’est pas celui de votre organisation. Sans afficher l’adresse complète, on ne le voit pas.', recommendedAction: 'Comparer le domaine à celui de vos e-mails internes.', target: { field: 'sender', text: host } },
        { code: 'PROCESS', where: 'email', severity: 'HIGH', label: 'Une vérification demandée par lien', description: 'Il est demandé de confirmer l’accès en se connectant à un portail.', explanation: 'Une équipe informatique n’a pas besoin de votre mot de passe pour vérifier un accès : elle gère les droits depuis l’administration.', recommendedAction: 'Ne pas se connecter depuis un lien reçu ; passer par le portail habituel.', target: { field: 'body', text: 'en vous connectant au portail de vérification' } },
        { code: 'TIMING', where: 'email', severity: 'LOW', subtle: true, label: 'Une échéance placée en fin de semaine', description: 'Les comptes seraient suspendus « ce vendredi à 18 h ».', explanation: 'Une échéance en fin de semaine laisse peu de possibilités de vérifier auprès du support. Le délai est modéré, mais réel.', recommendedAction: 'Ne pas laisser l’échéance décider de la vérification.', target: { field: 'body', text: 'ce vendredi à 18 h' } },
        { code: 'LINK_DESTINATION', where: 'email', severity: 'HIGH', label: 'La destination de « Vérifier mon accès »', description: 'Le bouton mène à une page de connexion qui imite un portail interne.', explanation: 'Un portail interne s’ouvre depuis l’intranet ou vos favoris, pas depuis un message.', recommendedAction: 'Ouvrir le portail vous-même.', target: { field: 'link' } },
      ],
      quiz: [
        { id: 'q1', kind: 'single', stem: 'Le service informatique vous demande de vous reconnecter par lien. Quelle est la bonne réaction ?', options: ['Je me connecte, c’est obligatoire', 'Je contacte le support par le canal habituel pour confirmer', 'Je réponds avec mon mot de passe', 'J’attends vendredi pour voir'], correct: [1], explanationCorrect: 'Oui : vérifier par le canal habituel, pas par le message.', explanationIncorrect: 'Un message ne prouve pas sa propre légitimité. Il faut vérifier par le canal habituel.' },
        { id: 'q2', kind: 'single', stem: 'Que ne vous demandera jamais un vrai support informatique ?', options: ['Un numéro de ticket', 'Votre mot de passe', 'Une description du problème', 'Votre poste de travail'], correct: [1], explanationCorrect: 'Exactement : votre mot de passe ne se donne à personne, même au support.', explanationIncorrect: 'Le mot de passe est la seule information qu’un support légitime ne réclame pas.' },
        { id: 'q3', kind: 'multiple', stem: 'Vous recevez ce message. Quels contrôles ont du sens ? (plusieurs réponses)', options: ['Afficher l’adresse complète de l’expéditeur', 'Chercher l’annonce de la procédure sur l’intranet', 'Appeler le support avec un numéro connu', 'Se connecter vite avant vendredi'], correct: [0, 1, 2], explanationCorrect: 'Trois vérifications indépendantes valent mieux qu’un délai subi.', explanationIncorrect: 'Se connecter vite est précisément ce que le message cherche à obtenir.' },
      ],
    },
    riskSignals: ['EXPOSED', 'OPENED', 'CLICKED', 'LANDING_VISITED', 'CREDENTIAL_INTERACTION', 'REPORTED'],
    retest: { afterDays: 60, recommendedDifficulty: 'EXPERT', focus: ['verify_authority', 'verify_process'], successCriteria: 'REPORTED_OR_NO_INTERACTION' },
    qualityScore: 89,
  };
};
