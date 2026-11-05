import type { TemplateFactory } from '../types';
import { field, foot, submit } from '../landing-kit';

/** 10 — Business application: a plausible CRM notification. Expert: several independent checks are needed. */
export const build: TemplateFactory = (ctx) => {
  const host = `crm-alertes.${ctx.domain}`;
  return {
    slug: 'crm-notification-opportunite',
    version: 1,
    name: 'Notification d’activité CRM',
    description: 'Une notification d’application métier annonce la mise à jour d’une opportunité commerciale et demande de se ré-authentifier pour la consulter.',
    category: 'Applications métier',
    libraryCategory: 'General',
    difficulty: 'EXPERT',
    channel: 'EMAIL',
    motivations: ['ROUTINE', 'FINANCIAL', 'AUTHORITY'],
    targetAudience: 'Commerciaux, avant-vente, direction commerciale',
    estimatedMinutes: 6,
    objective: 'Ne pas faire confiance à une application connue par défaut',
    learningObjectiveKeys: ['verify_context', 'verify_process', 'verify_domain'],
    tags: ['crm', 'business-app', 'credential', 'context', 'process', 'timing', 'social-engineering'],
    sender: { name: 'PipeCRM — Notifications', subdomain: 'crm-alertes', local: 'notifications', replyToLocal: 'no-reply' },
    email: {
      subject: 'Opportunité mise à jour : « Renouvellement contrat cadre » (+ 18 500 €)',
      preheader: 'Le montant de l’opportunité a été modifié par la direction commerciale.',
      brand: { name: 'PipeCRM', color: '#4b3fd8' },
      greeting: 'Bonjour {{first_name}},',
      heading: 'Une opportunité a été mise à jour',
      paragraphs: [
        'La direction commerciale a modifié une opportunité de votre portefeuille : le montant a été révisé et la date de clôture avancée.',
        'Pour consulter le détail des modifications et confirmer les nouveaux éléments, une nouvelle authentification est requise (session expirée).',
      ],
      facts: [['Opportunité', 'Renouvellement contrat cadre'], ['Montant', '+ 18 500 € (révisé)'], ['Étape', 'Négociation → Contractualisation'], ['Modifié par', 'Direction commerciale']],
      cta: { label: 'Voir les modifications' },
      after: ['Vous recevez cette notification car vous suivez cette opportunité.'],
      footer: ['PipeCRM — Gestion de la relation client.', 'Gérer mes notifications · Confidentialité'],
    },
    landing: {
      name: 'CRM — notification d’opportunité',
      description: 'Application CRM simulée : tableau de bord flouté et fenêtre de ré-authentification.',
      body: `<div class="hx-page hx-t-crm"><div class="hx-app"><div class="hx-nav"><span></span><span></span><span></span><span></span></div>
<div class="hx-content"><div class="hx-bgcards"><div class="hx-panel"><b>Prospection</b><div class="hx-line w80"></div><div class="hx-line w60"></div><div class="hx-line w90"></div></div><div class="hx-panel"><b>Négociation</b><div class="hx-line w90"></div><div class="hx-line w40"></div><div class="hx-line w80"></div></div><div class="hx-panel"><b>Contractualisation</b><div class="hx-line w60"></div><div class="hx-line w90"></div><div class="hx-line w40"></div></div></div>
<div class="hx-overlay"><div class="hx-card"><div class="hx-brand"><span class="hx-dot"></span><span>PipeCRM</span></div><h1 class="hx-title">Votre session a expiré</h1><p class="hx-sub">Reconnectez-vous pour consulter les modifications de « Renouvellement contrat cadre ».</p>
<form class="hx-form">${field('Adresse e-mail professionnelle', 'email', 'Votre adresse e-mail')}${field('Mot de passe', 'password', 'Mot de passe')}${submit('Se reconnecter')}</form>${foot(['Aide', 'Confidentialité'])}</div></div></div></div></div>`,
    },
    curated: {
      title: 'Une notification d’application connue',
      intro: 'Vous utilisez cette application tous les jours : c’est ce qui rend la notification si naturelle.',
      whatHappened: 'Le message imitait une notification de votre application métier annonçant une modification importante d’une opportunité. Pour « voir les modifications », il fallait se ré-authentifier depuis le lien : la page recueillait alors vos identifiants.',
      correctBehavior: ['Ouvrez votre CRM par vos favoris et consultez l’opportunité mentionnée.', 'Si elle n’existe pas ou n’a pas changé, signalez le message.', 'Vérifiez auprès de la direction commerciale si une modification a bien été faite.'],
      takeaways: ['Une application connue peut être imitée : la confiance envers l’outil ne vérifie pas le message.', 'Une notification qui exige une ré-authentification par lien se contrôle depuis l’application.', 'Un montant ou une modification importante est un appât : vérifier dans l’outil.'],
      recommendation: 'Aller dans l’application par mes favoris : la notification y figure-t-elle ? Sinon, ne pas cliquer et signaler.',
      learningObjectives: ['Ne pas faire confiance à une application connue par défaut', 'Vérifier le contexte dans l’outil lui-même', 'Repérer une ré-authentification injustifiée'],
      redFlags: [
        { code: 'CONTEXT', where: 'email', severity: 'MEDIUM', label: 'Une modification difficile à vérifier de tête', description: 'Le message annonce un montant révisé (+ 18 500 €) sur une opportunité.', explanation: 'Un montant précis et un nom d’opportunité crédible donnent envie de vérifier vite. Le vrai moyen est de regarder dans l’application, pas dans le message.', recommendedAction: 'Ouvrir le CRM par vos favoris et chercher l’opportunité.', target: { field: 'subject', text: 'Renouvellement contrat cadre' } },
        { code: 'UNEXPECTED_REQUEST', where: 'email', severity: 'HIGH', label: 'Une ré-authentification demandée', description: 'Une nouvelle authentification est requise « session expirée ».', explanation: 'Une application ne vous demande pas de vous reconnecter à travers un message : la session expire dans l’application.', recommendedAction: 'Se reconnecter uniquement depuis l’application ouverte par vous.', target: { field: 'body', text: 'une nouvelle authentification est requise' } },
        { code: 'PROCESS', where: 'email', severity: 'MEDIUM', subtle: true, label: 'Une confirmation demandée hors de l’outil', description: 'Le message demande de « confirmer les nouveaux éléments ».', explanation: 'Les modifications d’une opportunité se valident dans le CRM. Une confirmation via un lien externe contourne le circuit habituel.', recommendedAction: 'Valider uniquement depuis le CRM.', target: { field: 'body', text: 'confirmer les nouveaux éléments' } },
        { code: 'SENDER_DOMAIN', where: 'email', severity: 'MEDIUM', subtle: true, label: 'Le domaine des notifications', description: `Le message vient de « ${host} ».`, explanation: 'Les notifications de votre outil viennent du domaine de l’éditeur ou de votre organisation. Ici ce n’est pas celui que vous connaissez.', recommendedAction: 'Comparer avec une notification réelle de votre CRM.', target: { field: 'sender', text: host } },
        { code: 'TIMING', where: 'email', severity: 'LOW', subtle: true, label: 'Une date de clôture avancée', description: 'La date de clôture a été « avancée ».', explanation: 'Une information qui crée l’impression d’un enjeu imminent incite à agir avant de vérifier.', recommendedAction: 'Vérifier l’information dans l’outil avant de réagir.', target: { field: 'body', text: 'date de clôture avancée' } },
        { code: 'LINK_DESTINATION', where: 'email', severity: 'HIGH', label: 'Où mène « Voir les modifications »', description: 'Le bouton mène à une fenêtre de reconnexion.', explanation: 'Le lien n’ouvre pas directement l’opportunité : il vous demande d’abord vos identifiants.', recommendedAction: 'Ne pas s’identifier depuis ce lien.', target: { field: 'link' } },
      ],
      quiz: [
        { id: 'q1', kind: 'single', stem: 'Comment vérifier une notification de votre CRM sans risque ?', options: ['Cliquer sur le lien de la notification', 'Ouvrir le CRM par mes favoris et chercher l’opportunité', 'Répondre à la notification', 'Attendre la prochaine notification'], correct: [1], explanationCorrect: 'Oui : l’application ouverte par vous est la seule source fiable.', explanationIncorrect: 'La notification ne peut pas se valider elle-même : ouvrez l’application par vos favoris.' },
        { id: 'q2', kind: 'single', stem: 'Pourquoi ce scénario est-il difficile à repérer ?', options: ['Parce qu’il contient beaucoup de fautes', 'Parce qu’il utilise un outil que vous connaissez et un sujet crédible', 'Parce qu’il est très long', 'Parce qu’il arrive le week-end'], correct: [1], explanationCorrect: 'Oui : la familiarité de l’outil et la crédibilité du sujet demandent une vérification active.', explanationIncorrect: 'Ici, il n’y a pas de faute : c’est la familiarité qui désarme.' },
        { id: 'q3', kind: 'multiple', stem: 'Quelles vérifications combinées auriez-vous faites ? (plusieurs réponses)', options: ['Regarder le domaine de l’expéditeur', 'Chercher l’opportunité dans le CRM', 'Demander à la direction commerciale', 'Se ré-authentifier depuis le lien'], correct: [0, 1, 2], explanationCorrect: 'Plusieurs vérifications indépendantes : c’est ce qui distingue un scénario expert.', explanationIncorrect: 'Se ré-authentifier depuis le lien est justement ce que l’attaquant attend.' },
      ],
    },
    riskSignals: ['EXPOSED', 'OPENED', 'CLICKED', 'LANDING_VISITED', 'CREDENTIAL_INTERACTION', 'REPORTED'],
    retest: { afterDays: 90, recommendedDifficulty: 'EXPERT', focus: ['verify_context', 'verify_process'], successCriteria: 'REPORTED_OR_NO_INTERACTION' },
    qualityScore: 92,
  };
};
