import type { TemplateFactory } from '../types';
import { field, foot, submit } from '../landing-kit';

/** 06 — Finance: a supplier invoice through a "new portal". Hard: plausible amounts, subtle sender and process drift. */
export const build: TemplateFactory = (ctx) => {
  const host = `factures.${ctx.domain}`;
  return {
    slug: 'facture-fournisseur-portail',
    version: 1,
    name: 'Nouvelle facture fournisseur',
    description: 'Une facture fournisseur est « disponible sur le nouveau portail ». Montants crédibles, aucun coordonnée bancaire : la vérification porte sur le fournisseur et le circuit.',
    category: 'Finance & Comptabilité',
    libraryCategory: 'Finance',
    difficulty: 'HARD',
    channel: 'EMAIL',
    motivations: ['FINANCIAL', 'ROUTINE', 'DOCUMENT'],
    targetAudience: 'Comptabilité, achats, assistants de direction',
    estimatedMinutes: 5,
    objective: 'Vérifier le fournisseur et le circuit de facturation',
    learningObjectiveKeys: ['verify_sender', 'verify_context', 'verify_process'],
    tags: ['finance', 'invoice', 'attachment', 'credential', 'sender', 'process', 'link', 'social-engineering'],
    sender: { name: 'Facturation — Groupe Delmas Fournitures', subdomain: 'factures', local: 'comptabilite-clients', replyToLocal: 'comptabilite-clients' },
    email: {
      subject: 'Nouvelle facture FA-2026-0417 disponible — validation attendue',
      preheader: 'Facture de 4 860,00 € TTC échéance à 30 jours. Consultez-la sur notre portail.',
      brand: { name: 'Delmas Fournitures', color: '#0d7a5f' },
      greeting: 'Bonjour {{first_name}},',
      paragraphs: [
        'Nous vous informons qu’une nouvelle facture est disponible pour votre commande du mois dernier.',
        'Afin d’améliorer le suivi de nos échanges, nos factures sont désormais déposées sur notre nouveau portail fournisseurs. Merci de la consulter et de confirmer sa réception.',
      ],
      facts: [['Facture', 'FA-2026-0417'], ['Montant', '4 860,00 € TTC'], ['Échéance', '30 jours fin de mois'], ['Objet', 'Fournitures de bureau — commande mensuelle']],
      cta: { label: 'Consulter la facture (PDF, 214 Ko)' },
      after: ['Pour toute question, notre service comptabilité reste à votre disposition.'],
      signature: ['Cordialement,', 'Service comptabilité clients', 'Groupe Delmas Fournitures'],
      footer: ['Groupe Delmas Fournitures — Service comptabilité clients.', 'Ce message et ses pièces jointes sont confidentiels. Si vous n’êtes pas le destinataire, merci de le supprimer.'],
    },
    landing: {
      name: 'Portail fournisseurs — consultation d’une facture',
      description: 'Portail de facturation simulé : récapitulatif de facture, lignes détaillées et connexion. Aucune coordonnée bancaire.',
      documentName: 'Facture FA-2026-0417',
      body: `<div class="hx-page hx-t-invoice"><div class="hx-topbar"><div class="hx-brand"><span class="hx-dot" style="background-color:#34d399"></span><span>Portail Fournisseurs</span></div><span class="hx-small" style="color:#cbd5e1">Delmas Fournitures</span></div>
<div class="hx-main"><div class="hx-panel"><div class="hx-row"><h1 style="font-size:20px;font-weight:700">Facture FA-2026-0417</h1><span class="hx-pill hx-pill-warn">En attente de validation</span></div>
<table class="hx-tbl" style="margin-top:14px"><thead><tr><th>Désignation</th><th class="r">Qté</th><th class="r">Montant HT</th></tr></thead><tbody><tr><td>Papier et consommables</td><td class="r">12</td><td class="r">1 640,00 €</td></tr><tr><td>Mobilier de bureau</td><td class="r">4</td><td class="r">1 980,00 €</td></tr><tr><td>Fournitures diverses</td><td class="r">—</td><td class="r">430,00 €</td></tr><tr><td><b>Total TTC</b></td><td></td><td class="r"><b>4 860,00 €</b></td></tr></tbody></table></div>
<div class="hx-panel"><h2 style="font-size:18px;font-weight:700;margin-bottom:6px">Accès au portail fournisseurs</h2><p class="hx-muted" style="margin-bottom:16px">Identifiez-vous pour télécharger la facture et confirmer sa réception.</p>
<form class="hx-form">${field('Adresse e-mail', 'email', 'Votre adresse e-mail')}${field('Mot de passe', 'password', 'Mot de passe')}${submit('Accéder à la facture')}</form>${foot(['Assistance', 'Confidentialité'])}</div></div></div>`,
    },
    curated: {
      title: 'Une facture par un nouveau circuit',
      intro: 'Les factures sont un sujet de tous les jours en comptabilité : la moindre anomalie de circuit est facile à laisser passer.',
      whatHappened: 'Le message annonçait une facture crédible, mais expliquait que les factures passeraient désormais par un « nouveau portail ». La page demandait vos identifiants pour la « consulter ». Aucune coordonnée bancaire n’était en jeu, mais une vraie campagne enchaînerait souvent sur un changement de RIB.',
      correctBehavior: ['Vérifiez que la commande et la facture existent dans vos outils habituels.', 'Contactez votre interlocuteur fournisseur avec un numéro que vous connaissez.', 'Ne suivez pas un changement de circuit (portail, coordonnées) annoncé par simple e-mail.'],
      takeaways: ['Un changement de circuit de facturation se confirme avec le fournisseur, jamais par le message qui l’annonce.', 'Une facture sans bon de commande connu est un signal.', 'Un lien présenté comme une pièce jointe reste un lien.'],
      recommendation: 'Commande connue ? Fournisseur habituel ? Circuit habituel ? En cas de changement, confirmer par téléphone avec un contact enregistré.',
      learningObjectives: ['Vérifier le fournisseur par un canal connu', 'Reconnaître un changement de circuit', 'Ne pas ouvrir aveuglément une « pièce jointe » qui est un lien'],
      redFlags: [
        { code: 'SENDER', where: 'email', severity: 'MEDIUM', subtle: true, label: 'Un expéditeur qui ne correspond pas à votre contact habituel', description: 'Le message vient d’une adresse générique de comptabilité, pas de votre interlocuteur habituel.', explanation: 'Les vraies factures arrivent en général de la même adresse ou du même contact. Une adresse générique nouvelle mérite une vérification.', recommendedAction: 'Comparer avec l’adresse de vos échanges précédents.', target: { field: 'sender', text: host } },
        { code: 'CONTEXT', where: 'email', severity: 'MEDIUM', label: 'Une commande sans référence', description: '« votre commande du mois dernier » : aucune référence de commande.', explanation: 'Une vraie facture rappelle le numéro de commande ou le bon de commande. Un message vague fonctionne sur un grand nombre de personnes.', recommendedAction: 'Chercher la commande dans vos outils avant toute action.', target: { field: 'body', text: 'votre commande du mois dernier' } },
        { code: 'PROCESS', where: 'email', severity: 'HIGH', label: 'Un nouveau circuit de facturation', description: 'Les factures seraient « désormais déposées sur notre nouveau portail ».', explanation: 'Un changement de circuit est une étape classique des fraudes à la facture : il ne se valide jamais par le message qui l’annonce.', recommendedAction: 'Confirmer le changement avec le fournisseur par téléphone.', target: { field: 'body', text: 'désormais déposées sur notre nouveau portail' } },
        { code: 'ATTACHMENT', where: 'email', severity: 'MEDIUM', label: 'Une « pièce jointe » qui est un lien', description: 'Le bouton indique « PDF, 214 Ko » mais ouvre une page web.', explanation: 'Présenter un lien comme un fichier rassure. Un vrai PDF serait joint au message ou téléchargeable après vérification.', recommendedAction: 'Ne pas ouvrir : vérifier la facture dans votre circuit habituel.', target: { field: 'link' } },
        { code: 'UNEXPECTED_REQUEST', where: 'email', severity: 'MEDIUM', label: 'Une confirmation de réception demandée', description: 'Le message demande de « confirmer sa réception » sur le portail.', explanation: 'C’est le prétexte pour vous faire vous identifier. Une facture n’a pas besoin d’accusé de réception sur un site tiers.', recommendedAction: 'Ne confirmer que par votre circuit habituel.', target: { field: 'body', text: 'confirmer sa réception' } },
      ],
      quiz: [
        { id: 'q1', kind: 'single', stem: 'Quel élément est le plus important à vérifier avant d’ouvrir ce message ?', options: ['Le montant de la facture', 'Si la commande et le circuit de facturation existent dans mes outils', 'Le nom du signataire', 'La taille du PDF'], correct: [1], explanationCorrect: 'Oui : la cohérence avec vos commandes et votre circuit habituel.', explanationIncorrect: 'Le montant et la taille ne prouvent rien. La cohérence avec vos commandes et votre circuit est ce qui compte.' },
        { id: 'q2', kind: 'single', stem: 'Un fournisseur annonce par e-mail un nouveau portail. Comment réagissez-vous ?', options: ['Je m’y connecte, c’est plus pratique', 'Je le contacte avec un numéro que je connais pour confirmer', 'Je transfère l’e-mail à toute l’équipe', 'Je réponds en demandant le mot de passe'], correct: [1], explanationCorrect: 'Oui : un changement se confirme avec un contact que vous connaissez.', explanationIncorrect: 'Le seul moyen fiable de valider un changement est de contacter le fournisseur par un canal connu.' },
        { id: 'q3', kind: 'multiple', stem: 'Quels signaux vous auraient fait vous arrêter ? (plusieurs réponses)', options: ['Aucune référence de commande', 'Un nouveau portail annoncé par e-mail', 'Une pièce jointe qui est en réalité un lien', 'Une signature « Cordialement »'], correct: [0, 1, 2], explanationCorrect: 'Trois signaux cumulés : pas de référence, nouveau circuit, lien déguisé en pièce jointe.', explanationIncorrect: 'La formule de politesse n’est pas un indice. Les trois autres, oui.' },
      ],
    },
    riskSignals: ['EXPOSED', 'OPENED', 'CLICKED', 'LANDING_VISITED', 'CREDENTIAL_INTERACTION', 'ATTACHMENT_INTERACTION', 'REPORTED'],
    retest: { afterDays: 60, recommendedDifficulty: 'EXPERT', focus: ['verify_process', 'verify_sender'], successCriteria: 'REPORTED_OR_NO_INTERACTION' },
    qualityScore: 91,
  };
};
