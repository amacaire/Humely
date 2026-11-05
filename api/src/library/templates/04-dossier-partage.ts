import type { TemplateFactory } from '../types';
import { field, foot, submit } from '../landing-kit';

/** 04 — Cloud file sharing: a shared folder from an unusual sender, late in the evening. */
export const build: TemplateFactory = (ctx) => {
  const host = `depot.${ctx.domain}`;
  return {
    slug: 'dossier-partage-stockage-cloud',
    version: 1,
    name: 'Dossier partagé sur un espace de stockage',
    description: 'Un dossier « Documents entreprise » est partagé depuis un espace de stockage cloud par une personne extérieure, tard dans la soirée.',
    category: 'Partage de fichiers',
    libraryCategory: 'Cloud',
    difficulty: 'MEDIUM',
    channel: 'EMAIL',
    motivations: ['DOCUMENT', 'CURIOSITY'],
    targetAudience: 'Tous les collaborateurs',
    estimatedMinutes: 4,
    objective: 'Repérer un partage inhabituel et vérifier le lien',
    learningObjectiveKeys: ['verify_sender', 'verify_link', 'notice_timing'],
    tags: ['cloud', 'document', 'credential', 'sender', 'link', 'timing', 'social-engineering'],
    sender: { name: 'Coffre Partagé', subdomain: 'depot', local: 'partage', replyToLocal: 'no-reply' },
    email: {
      subject: 'Un dossier a été partagé avec vous : « Documents entreprise »',
      preheader: 'Jérémie Lambert (externe) vous donne accès à 14 fichiers.',
      brand: { name: 'Coffre Partagé', color: '#0a5bd6' },
      heading: 'Un dossier vous attend',
      greeting: 'Bonjour {{first_name}},',
      paragraphs: [
        '<strong>Jérémie Lambert</strong> a partagé le dossier « Documents entreprise » avec vous depuis un compte externe à {{company_name}}.',
        'Ce dossier contient 14 fichiers (contrats, tableaux de suivi, présentations). Le partage a été effectué à 22 h 47 et reste actif pendant 5 jours.',
      ],
      facts: [['Dossier', 'Documents entreprise'], ['Contenu', '14 fichiers · 38 Mo'], ['Partagé par', 'Jérémie Lambert (externe)']],
      cta: { label: 'Accéder au dossier' },
      after: ['Vous pouvez aussi copier ce lien dans votre navigateur si le bouton ne fonctionne pas.'],
      footer: ['Coffre Partagé — Stockage et partage sécurisés de documents.', 'Gérer les notifications · Confidentialité'],
    },
    landing: {
      name: 'Stockage documentaire — dossier partagé',
      description: 'Espace de stockage simulé : liste des fichiers du dossier partagé et panneau de connexion.',
      documentName: 'Documents entreprise',
      body: `<div class="hx-page hx-t-files"><div class="hx-topbar"><div class="hx-brand"><span class="hx-dot"></span><span>Coffre Partagé</span></div><span class="hx-pill">Dossier partagé</span></div>
<div class="hx-main"><div class="hx-panel"><p class="hx-small">PARTAGÉ PAR JÉRÉMIE LAMBERT</p><h2 style="font-size:22px;font-weight:700;margin-top:4px;margin-bottom:14px">Documents entreprise</h2>
<div class="hx-file"><span class="hx-ftype" style="background-color:#d64545">PDF</span><span>Contrat cadre — version finale.pdf</span></div>
<div class="hx-file"><span class="hx-ftype" style="background-color:#1d8f5b">XLS</span><span>Suivi des livrables T3.xlsx</span></div>
<div class="hx-file"><span class="hx-ftype" style="background-color:#e08a1e">PPT</span><span>Présentation direction.pptx</span></div>
<div class="hx-file"><span class="hx-ftype" style="background-color:#2f6fed">DOC</span><span>Compte rendu réunion.docx</span></div>
<p class="hx-muted" style="margin-top:12px">+ 10 autres fichiers</p></div>
<div class="hx-panel"><h1 style="font-size:20px;font-weight:700;margin-bottom:6px">Connectez-vous pour accéder au dossier</h1><p class="hx-muted" style="margin-bottom:16px">Utilisez votre compte professionnel pour télécharger les fichiers.</p>
<form class="hx-form">${field('Adresse e-mail', 'email', 'Votre adresse e-mail')}${field('Mot de passe', 'password', 'Mot de passe')}${submit('Se connecter')}</form>${foot(['Aide', 'Confidentialité', 'Conditions'])}</div></div></div>`,
    },
    curated: {
      title: 'Un partage qui arrive de l’extérieur',
      intro: 'Les espaces de stockage sont utilisés tous les jours : un partage semble anodin, surtout quand on y trouve des noms de fichiers familiers.',
      whatHappened: 'Le message annonçait un dossier partagé par une personne extérieure à votre organisation, envoyé tard le soir. La page imitait un espace de stockage et demandait de se connecter pour télécharger les fichiers.',
      correctBehavior: ['Ne cliquez pas : vérifiez d’abord qui est cette personne.', 'Interrogez votre interlocuteur habituel ou votre référent pour savoir si un partage est prévu.', 'Utilisez uniquement les espaces de stockage validés par votre entreprise.'],
      takeaways: ['Un partage venant d’un compte externe inconnu se traite comme un inconnu.', 'L’heure d’envoi et la liste de fichiers attrayants sont des éléments d’un scénario, pas des preuves.', 'Copier ou survoler le lien permet de lire sa destination sans l’ouvrir.'],
      recommendation: 'Qui est cet expéditeur ? Un partage était-il prévu ? Où mène vraiment ce lien ? Trois vérifications avant d’ouvrir.',
      learningObjectives: ['Repérer un partage inhabituel', 'Reconnaître un expéditeur externe inconnu', 'Vérifier le lien avant d’agir'],
      redFlags: [
        { code: 'SENDER', where: 'email', severity: 'HIGH', label: 'Un expéditeur externe inconnu', description: 'Le partage vient d’un « compte externe » à votre entreprise.', explanation: 'Le message le dit lui-même : la personne n’appartient pas à votre organisation. Vous n’avez peut-être jamais échangé avec elle.', recommendedAction: 'Rechercher cette personne dans votre annuaire ou vos échanges passés.', target: { field: 'body', text: 'depuis un compte externe' } },
        { code: 'CONTEXT', where: 'email', severity: 'MEDIUM', label: 'Un dossier dont rien ne justifie l’envoi', description: 'Contrats, tableaux de suivi, présentations : des fichiers volontairement attractifs.', explanation: 'Une liste de fichiers professionnels rend le partage crédible. Aucun échange préalable ne l’explique.', recommendedAction: 'Se demander : un partage était-il prévu ?', target: { field: 'body', text: 'contrats, tableaux de suivi, présentations' } },
        { code: 'TIMING', where: 'email', severity: 'LOW', subtle: true, label: 'Un envoi tardif', description: 'Le partage a été effectué à 22 h 47.', explanation: 'Un horaire inhabituel n’est pas une preuve, mais s’ajoute aux autres indices : les attaquants n’ont pas les mêmes horaires que vos partenaires.', recommendedAction: 'Prendre l’heure comme un indice parmi d’autres.', target: { field: 'body', text: 'à 22 h 47' } },
        { code: 'LINK_DESTINATION', where: 'email', severity: 'HIGH', label: 'La destination de « Accéder au dossier »', description: 'Le lien mène vers une page de connexion, pas vers le dossier.', explanation: 'Le lien affiché ne montre pas l’adresse réelle. Elle ne correspond pas à un espace de stockage que votre entreprise utilise.', recommendedAction: 'Survoler le lien pour lire son adresse, ou ne pas cliquer.', target: { field: 'link' } },
        { code: 'LANGUAGE', where: 'email', severity: 'LOW', subtle: true, label: 'Un vocabulaire qui ne colle pas', description: '« Documents entreprise » : un intitulé très générique.', explanation: 'Les dossiers réels portent le nom d’un projet ou d’un client. Un intitulé passe-partout se retrouve dans beaucoup de campagnes.', recommendedAction: 'Chercher un élément précis qui vous concerne.', target: { field: 'subject', text: 'Documents entreprise' } },
      ],
      quiz: [
        { id: 'q1', kind: 'single', stem: 'Quel élément du message auriez-vous dû relever en premier ?', options: ['Le nombre de fichiers', 'Le fait que le partage vienne d’un compte externe', 'Le nom du dossier', 'La taille en Mo'], correct: [1], explanationCorrect: 'Oui : l’origine externe est le premier fait à vérifier, avant de regarder le contenu.', explanationIncorrect: 'Le contenu annoncé est là pour rassurer. L’origine du partage est ce qui doit alerter.' },
        { id: 'q2', kind: 'single', stem: 'Comment vérifier où mène le bouton sans le cliquer ?', options: ['Je clique puis je ferme vite', 'Je survole (ou j’appuie longuement) pour lire l’adresse', 'Je le transfère à un collègue', 'Je réponds à l’expéditeur'], correct: [1], explanationCorrect: 'Oui : l’adresse réelle du lien s’affiche sans l’ouvrir.', explanationIncorrect: 'Cliquer « puis fermer » suffit parfois à déclencher l’attaque. Survoler ou appuyer longuement est plus sûr.' },
        { id: 'q3', kind: 'single', stem: 'Un partenaire vous partage un dossier depuis un service que votre entreprise n’utilise pas. Que faites-vous ?', options: ['J’ouvre : c’est un partenaire', 'Je le préviens par un canal connu et j’utilise l’outil validé par l’entreprise', 'Je transfère au service informatique sans regarder', 'Je saisis mon mot de passe pour voir'], correct: [1], explanationCorrect: 'Oui : vérifier par un canal connu et rester sur les outils validés.', explanationIncorrect: 'Le bon réflexe est d’échanger avec le partenaire par un canal connu et de rester sur les outils validés.' },
      ],
    },
    riskSignals: ['EXPOSED', 'OPENED', 'CLICKED', 'LANDING_VISITED', 'CREDENTIAL_INTERACTION', 'REPORTED'],
    retest: { afterDays: 45, recommendedDifficulty: 'HARD', focus: ['verify_sender', 'verify_link'], successCriteria: 'REPORTED_OR_NO_INTERACTION' },
    qualityScore: 84,
  };
};
