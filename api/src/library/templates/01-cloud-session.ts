import type { TemplateFactory } from '../types';
import { field, foot, mark4, submit } from '../landing-kit';

/** 01 — Identity: "your session must be validated again". Plausible and calm; the clues are spread out. */
export const build: TemplateFactory = (ctx) => {
  const host = `notify.${ctx.domain}`;
  return {
    slug: 'cloud-session-a-valider',
    version: 1,
    name: 'Session professionnelle à valider',
    description: 'Un e-mail de la « sécurité des comptes » demande de valider à nouveau la session professionnelle avant le renouvellement des licences.',
    category: 'Identité & Cloud',
    libraryCategory: 'Identity',
    difficulty: 'MEDIUM',
    channel: 'EMAIL',
    motivations: ['ACCOUNT', 'ROUTINE'],
    targetAudience: 'Tous les collaborateurs',
    estimatedMinutes: 4,
    objective: 'Vérifier l’expéditeur et refuser une reconnexion par lien',
    learningObjectiveKeys: ['verify_sender', 'verify_domain', 'question_unexpected_login'],
    tags: ['identity', 'credential', 'cloud', 'sender', 'link', 'urgency', 'social-engineering'],
    recommended: true,
    sender: { name: 'Cloud Office — Sécurité des comptes', subdomain: 'notify', local: 'securite', replyToLocal: 'no-reply' },
    email: {
      subject: 'Votre session professionnelle nécessite une nouvelle validation',
      preheader: 'Confirmez votre identité avant le renouvellement des licences de votre organisation.',
      brand: { name: 'Cloud Office', color: '#0f6cbd' },
      heading: 'Validation de session requise',
      paragraphs: [
        'Dans le cadre du renouvellement annuel des licences de {{company_name}}, la session professionnelle associée à votre compte doit être validée à nouveau.',
        'Sans cette validation, l’accès à votre messagerie et à vos documents partagés sera limité. La démarche prend moins de deux minutes et doit être effectuée avant la fin de la journée.',
      ],
      facts: [['Type de demande', 'Validation de session'], ['Référence', 'CO-2841-77'], ['Échéance', 'Avant la fin de la journée']],
      cta: { label: 'Valider ma session' },
      after: ['Si vous avez déjà effectué cette validation, vous pouvez ignorer ce message.'],
      signature: ['L’équipe Sécurité des comptes', 'Cloud Office'],
      footer: ['Ce message est envoyé automatiquement, merci de ne pas y répondre.', 'Cloud Office — Gestion des comptes professionnels · Confidentialité · Conditions d’utilisation'],
    },
    landing: {
      name: 'Connexion — suite bureautique cloud',
      description: 'Page de connexion simulée d’une suite bureautique cloud (carte centrée, logo à quatre carrés, e-mail + mot de passe).',
      body: `<div class="hx-page hx-t-cloud"><div class="hx-center"><div class="hx-card">
<div class="hx-brand">${mark4}<span>Cloud Office</span></div>
<h1 class="hx-title">Se connecter</h1>
<p class="hx-sub">Validez votre session professionnelle, {{first_name}}.</p>
<form class="hx-form">${field('Adresse e-mail professionnelle', 'email', 'prenom.nom@entreprise')}${field('Mot de passe', 'password', 'Mot de passe')}
<div class="hx-row" style="margin-bottom:18px"><a href="#" class="hx-link">Mot de passe oublié ?</a><a href="#" class="hx-link">Options de connexion</a></div>${submit('Se connecter')}</form>
<hr class="hx-hr" /><p class="hx-muted">Pas encore de compte ? <a href="#" class="hx-link">Créer un compte</a></p>
${foot(['Conditions d’utilisation', 'Confidentialité et cookies', '···'])}</div></div></div>`,
    },
    curated: {
      title: 'Une reconnexion demandée par e-mail',
      intro: 'Ce message ressemblait à une notification de routine : c’est ce qui le rend efficace. Voici comment le lire autrement.',
      whatHappened: 'Le message annonçait un « renouvellement annuel » pour vous inciter à vous reconnecter depuis un lien. La page qui s’ouvrait imitait l’écran de connexion d’une suite cloud : c’est là qu’un mot de passe réel aurait été récupéré.',
      correctBehavior: ['Ne cliquez pas sur le lien du message.', 'Ouvrez votre service en saisissant l’adresse vous-même ou depuis vos favoris.', 'Vérifiez auprès de votre équipe informatique si la démarche existe.'],
      takeaways: [
        'Une demande de reconnexion reçue par e-mail se vérifie par un autre canal.',
        'Le domaine de l’expéditeur doit correspondre au service annoncé, pas seulement son nom affiché.',
        'Un renouvellement de licences ne demande jamais d’action individuelle par lien.',
      ],
      recommendation: 'Avant d’agir : vérifier l’expéditeur, le contexte (attendais-je cette demande ?) et la destination du lien. En cas de doute, ouvrir le service par vos favoris.',
      learningObjectives: ['Vérifier l’adresse et le domaine de l’expéditeur', 'Reconnaître une demande de reconnexion inattendue', 'Ne pas se laisser guider par le délai annoncé'],
      redFlags: [
        { code: 'SENDER_DOMAIN', where: 'email', severity: 'HIGH', label: 'Le domaine de l’expéditeur', description: `Le message vient de « ${host} ».`, explanation: 'Le nom affiché peut être celui d’un service connu, mais le domaine réel de l’adresse est ce qui compte. Ici il n’a aucun lien avec l’éditeur du service.', recommendedAction: 'Afficher l’adresse complète et comparer son domaine à celui du service.', target: { field: 'sender', text: host } },
        { code: 'UNEXPECTED_LOGIN', where: 'email', severity: 'MEDIUM', label: 'Une reconnexion que vous n’avez pas demandée', description: 'Le message demande de valider à nouveau la session.', explanation: 'Vous n’avez rien déclenché : c’est le message qui crée le besoin de vous reconnecter. C’est le schéma classique du vol d’identifiants.', recommendedAction: 'Se reconnecter uniquement depuis un accès que vous ouvrez vous-même.', target: { field: 'body', text: 'doit être validée à nouveau' } },
        { code: 'PROCESS', where: 'email', severity: 'LOW', subtle: true, label: 'Une démarche collective présentée comme individuelle', description: 'Le renouvellement des licences de l’organisation est mentionné.', explanation: 'Les licences sont gérées par l’administrateur, pas par chaque utilisateur. Un argument administratif crédible est justement fait pour rassurer.', recommendedAction: 'Demander à l’équipe informatique si une action utilisateur est réellement attendue.', target: { field: 'body', text: 'renouvellement annuel des licences' } },
        { code: 'URGENCY', where: 'email', severity: 'MEDIUM', label: 'Un délai qui limite la réflexion', description: 'La démarche doit être faite « avant la fin de la journée ».', explanation: 'Le délai n’est pas extrême, mais il suffit à vous faire agir avant de vérifier.', recommendedAction: 'Prendre le temps de vérifier : un délai ne justifie jamais de sauter la vérification.', target: { field: 'body', text: 'avant la fin de la journée' } },
        { code: 'LINK_DESTINATION', where: 'email', severity: 'HIGH', label: 'Le bouton et sa destination', description: 'Le bouton « Valider ma session » renvoie vers un lien reçu par e-mail.', explanation: 'Le texte d’un bouton ne dit rien de sa destination. Elle ne correspond pas au service annoncé.', recommendedAction: 'Survoler le lien (ou appui long) pour lire son adresse avant d’agir.', target: { field: 'link' } },
        { code: 'DOMAIN', where: 'landing', severity: 'HIGH', label: 'L’adresse de la page de connexion', description: 'La page qui s’ouvre imite un écran de connexion connu.', explanation: 'Une page peut copier fidèlement un écran de connexion : seule l’adresse dans la barre du navigateur permet de la distinguer.', recommendedAction: 'Regarder l’adresse de la page avant de saisir quoi que ce soit.', target: { field: 'none' } },
      ],
      quiz: [
        { id: 'q1', kind: 'single', stem: 'Quelle information auriez-vous dû vérifier en premier avant de cliquer ?', options: ['Le logo dans l’en-tête du message', 'Le domaine réel de l’adresse de l’expéditeur', 'La couleur du bouton', 'Le nombre de destinataires'], correct: [1], explanationCorrect: 'Oui : le domaine de l’adresse est la première vérification, avant même de lire le contenu.', explanationIncorrect: 'Le logo et les couleurs se copient facilement. Le domaine réel de l’adresse est le premier indice fiable.' },
        { id: 'q2', kind: 'single', stem: 'Un message vous demande de valider à nouveau votre session. Que faites-vous ?', options: ['Je clique vite pour ne pas perdre mon accès', 'Je réponds au message pour demander confirmation', 'J’ouvre le service depuis mes favoris et je vérifie s’il me demande quelque chose', 'Je transfère le message à un collègue'], correct: [2], explanationCorrect: 'Exactement : vous contrôlez le point d’entrée, pas le message.', explanationIncorrect: 'Répondre ou transférer ne vérifie rien. Passer par vos favoris permet de savoir si la demande est réelle.' },
        { id: 'q3', kind: 'multiple', stem: 'Que feriez-vous si ce message arrivait dans votre environnement professionnel ? (plusieurs réponses)', options: ['Ne pas cliquer sur le lien', 'Le signaler avec le moyen prévu par mon entreprise', 'Vérifier la demande auprès du support informatique', 'Saisir un mot de passe « de test » pour voir'], correct: [0, 1, 2], explanationCorrect: 'Ne pas cliquer, signaler et vérifier : les trois réflexes ensemble. Saisir un mot de passe, même faux, n’est jamais un bon test.', explanationIncorrect: 'Les bons réflexes sont : ne pas cliquer, signaler, vérifier par un autre canal. Ne saisissez jamais de mot de passe, même « de test ».' },
      ],
      attackerGoal: { steps: ['Vous faire ouvrir une fausse page de connexion', 'Récupérer l’identifiant et le mot de passe saisis', 'Accéder à votre messagerie et à vos documents'], note: 'Un compte professionnel donne accès à bien plus que ce que la personne imagine.' },
    },
    riskSignals: ['EXPOSED', 'OPENED', 'CLICKED', 'LANDING_VISITED', 'CREDENTIAL_INTERACTION', 'REPORTED'],
    retest: { afterDays: 45, recommendedDifficulty: 'HARD', focus: ['verify_domain', 'question_unexpected_login'], successCriteria: 'REPORTED_OR_NO_INTERACTION' },
    qualityScore: 88,
  };
};
