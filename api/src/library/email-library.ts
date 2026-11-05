import { renderClassicEmail } from './classic-email';
import { buildLibrary } from './registry';
import type { TemplateContext } from './types';

/**
 * Ten standalone e-mail templates for the "E-mails" library. Each is the twin of one landing-page template of the
 * scenario library: same simulated brand, same colour, same story — so an e-mail chosen here leads coherently to the
 * matching page. Brand and colour are read from the scenario definition (single source of truth).
 * Note: a campaign shows the template NAME as the sender's display name, so names read like a sender.
 */
interface Copy {
  scenario: string;
  topic: string;
  subject: string;
  preheader: string;
  paragraphs: string[];
  cta: string;
  ctaStyle?: { background: string; color: string };
  signoff: string;
}

const COPIES: Copy[] = [
  { scenario: 'cloud-session-a-valider', topic: 'Validation de session', subject: 'Votre session professionnelle doit être validée', preheader: 'Confirmez votre identité pour conserver l’accès à vos services.',
    paragraphs: ['La session associée à votre compte professionnel {{company_name}} n’a pas été renouvelée depuis plusieurs semaines.', 'Pour conserver l’accès à votre messagerie et à vos documents partagés, merci de confirmer votre identité. Cela ne prend que quelques instants.'], cta: 'Valider ma session', signoff: 'L’équipe Sécurité des comptes' },
  { scenario: 'document-partage-collaboratif', topic: 'Document partagé', subject: 'Un document a été partagé avec vous', preheader: '« Comparatif prestataires — version 3 » vous attend.',
    paragraphs: ['Un membre de votre organisation a partagé avec vous le document « Comparatif prestataires — version 3 ».', 'Il attend vos commentaires avant la prochaine réunion d’équipe. Ouvrez-le directement avec le bouton ci-dessous.'], cta: 'Ouvrir le document', signoff: 'Bonne collaboration !' },
  { scenario: 'signature-electronique-avenant', topic: 'Signature demandée', subject: 'Un document attend votre signature', preheader: 'Avenant au contrat de prestation — une signature est attendue.',
    paragraphs: ['Un document a été envoyé pour signature électronique : « Avenant au contrat de prestation ».', 'Merci de le relire puis de le signer. Le document reste disponible pendant 7 jours.'], cta: 'Consulter et signer', ctaStyle: { background: '#f2b705', color: '#12294a' }, signoff: 'Le service Signature' },
  { scenario: 'dossier-partage-stockage-cloud', topic: 'Dossier partagé', subject: 'Un dossier a été partagé avec vous', preheader: '« Documents entreprise » — 14 fichiers.',
    paragraphs: ['Un dossier intitulé « Documents entreprise » a été partagé avec vous. Il contient 14 fichiers (38 Mo).', 'Le partage reste actif pendant 5 jours.'], cta: 'Accéder au dossier', signoff: 'L’équipe Coffre Partagé' },
  { scenario: 'rh-document-disponible', topic: 'Nouveau document RH', subject: 'Un nouveau document est disponible dans votre espace', preheader: 'Déposé par le service des Ressources humaines.',
    paragraphs: ['Le service des Ressources humaines a déposé un nouveau document dans votre espace personnel.', 'Ce document est strictement personnel. Vous pouvez le consulter depuis le portail collaborateur.'], cta: 'Consulter le document', signoff: 'Le service Ressources humaines' },
  { scenario: 'facture-fournisseur-portail', topic: 'Facture disponible', subject: 'Nouvelle facture disponible sur le portail fournisseurs', preheader: 'Facture FA-2026-0417 — 4 860,00 € TTC.',
    paragraphs: ['Une nouvelle facture (FA-2026-0417, 4 860,00 € TTC) est disponible sur notre portail fournisseurs.', 'Merci de la consulter et de confirmer sa réception afin que nous puissions poursuivre le suivi de votre commande.'], cta: 'Consulter la facture', signoff: 'Le service comptabilité clients' },
  { scenario: 'colis-livraison-frais', topic: 'Livraison impossible', subject: 'Votre colis n’a pas pu être livré', preheader: 'Choisissez un nouveau créneau de livraison.',
    paragraphs: ['Notre livreur n’a pas pu vous remettre votre colis (suivi CE 7842 1190 04 FR).', 'Reprogrammez la livraison en choisissant un nouveau créneau. Sans action de votre part, le colis sera retourné à l’expéditeur sous 3 jours.'], cta: 'Reprogrammer la livraison', signoff: 'Bonne réception !' },
  { scenario: 'it-verification-acces', topic: 'Vérification d’accès', subject: 'Vérification de votre accès professionnel', preheader: 'Revue trimestrielle des comptes de l’organisation.',
    paragraphs: ['Dans le cadre de la revue trimestrielle des accès de {{company_name}}, une vérification de votre compte est attendue.', 'Elle prend environ une minute et concerne l’ensemble des collaborateurs.'], cta: 'Vérifier mon accès', signoff: 'Le Support Informatique' },
  { scenario: 'reunion-visio-invitation', topic: 'Invitation à une réunion', subject: 'Vous êtes invité(e) à une réunion', preheader: 'Point de suivi — dossier partenaire, jeudi 10 h.',
    paragraphs: ['Vous êtes invité(e) à rejoindre la réunion « Point de suivi — dossier partenaire », jeudi à 10 h 00 (30 minutes).', 'Cliquez sur le bouton ci-dessous pour rejoindre la réunion depuis votre navigateur, sans installation.'], cta: 'Rejoindre la réunion', signoff: 'Bonnes réunions !' },
  { scenario: 'crm-notification-opportunite', topic: 'Opportunité mise à jour', subject: 'Une opportunité de votre portefeuille a été mise à jour', preheader: '« Renouvellement contrat cadre » — étape Négociation.',
    paragraphs: ['L’opportunité « Renouvellement contrat cadre » a été mise à jour par la direction commerciale : le montant et la date de clôture ont changé.', 'Consultez le détail des modifications depuis votre espace.'], cta: 'Voir les modifications', signoff: 'L’équipe PipeCRM' },
];

export interface EmailTemplateDefinition {
  slug: string;
  scenarioSlug: string;
  name: string;
  subject: string;
  category: string;
  brand: { name: string; color: string };
  html: string;
}

export function buildEmailLibrary(ctx: TemplateContext): EmailTemplateDefinition[] {
  const scenarios = new Map(buildLibrary(ctx).map((t) => [t.slug, t]));
  return COPIES.map((copy) => {
    const scenario = scenarios.get(copy.scenario);
    if (!scenario) throw new Error(`Unknown scenario ${copy.scenario}`);
    const brand = scenario.email.brand;
    return {
      slug: `mail-${copy.scenario}`,
      scenarioSlug: copy.scenario,
      name: `${brand.name} — ${copy.topic}`,
      subject: copy.subject,
      category: scenario.category,
      brand,
      html: renderClassicEmail({
        brand,
        preheader: copy.preheader,
        paragraphs: copy.paragraphs,
        cta: { label: copy.cta, ...(copy.ctaStyle ?? {}) },
        help: { lead: 'Des questions ? Veuillez consulter notre', linkLabel: 'centre d’assistance' },
        signoff: copy.signoff,
        footer: [`© ${brand.name} — Tous droits réservés`, 'Vous recevez ce message car votre adresse est associée à un compte professionnel.'],
      }),
    };
  });
}
