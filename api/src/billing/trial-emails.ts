// The five e-mails of the trial sequence. Pure: the wording is unit-tested. Same rules as every message of the platform about a subscription (billing-email.ts):
// sober, one action, nothing promised that the product does not do. Facts come from the resolver (dates, read-only period), never from the wording; no
// pressure ("last chance", a countdown) and the same plain sentence in each: nothing is charged automatically.
import { renderBillingEmail, type RenderedEmail } from './billing-email';
import type { TrialStep } from './trial-sequence';

const dateFr = (d: Date) => d.toLocaleDateString('fr-FR', { day: 'numeric', month: 'long', year: 'numeric', timeZone: 'Europe/Paris' });
const NO_CHARGE = 'Aucun paiement n’est déclenché automatiquement : vous choisissez une offre, ou vous n’en choisissez pas.';

export type TrialEmailInput = {
  orgName: string;
  appUrl: string;
  subscriptionUrl: string;
  trialDays: number;
  readOnlyDays: number;
  trialEndsAt: Date;
  readOnlyEndsAt: Date | null;
  /** The next thing to do in the activation path (title), when there is one. */
  nextStepTitle: string | null;
  /** Share of the activation path done, 0–100. */
  activationPercent: number | null;
};

export function trialEmail(step: TrialStep, i: TrialEmailInput): RenderedEmail {
  const keeps = `Votre essai se termine le ${dateFr(i.trialEndsAt)}. Ensuite, vos données restent consultables ${i.readOnlyDays} jours (lecture et export, sans création ni envoi), et rien n’est supprimé.`;
  const next = i.nextStepTitle ? `Prochaine étape : ${i.nextStepTitle.toLowerCase()}.` : null;
  switch (step) {
    case 'WELCOME':
      return renderBillingEmail({
        subject: 'Bienvenue sur Humely : votre essai de 14 jours commence',
        preheader: 'Tout est ouvert, sans carte bancaire.',
        heading: `Bienvenue, ${i.orgName}`,
        paragraphs: [
          `Votre essai de ${i.trialDays} jours est ouvert : tous les produits sont disponibles, sans carte bancaire. ${NO_CHARGE}`,
          'Le plus rapide pour voir de la valeur : ajouter vos collaborateurs, configurer l’envoi des e-mails, puis lancer une première simulation. Le tableau de bord vous guide pas à pas.',
          ...(next ? [next] : []),
        ],
        cta: { label: 'Ouvrir mon tableau de bord', url: i.appUrl },
        orgName: i.orgName,
      });
    case 'MIDWAY':
      return renderBillingEmail({
        subject: 'Où en êtes-vous de votre essai Humely ?',
        preheader: i.activationPercent !== null ? `Mise en route : ${i.activationPercent} % faite.` : 'Un point sur votre essai.',
        heading: 'Où en êtes-vous ?',
        paragraphs: [
          i.activationPercent !== null ? `Votre mise en route est faite à ${i.activationPercent} %.` : 'Voici un point sur votre essai.',
          ...(next ? [next] : []),
          keeps,
          NO_CHARGE,
        ],
        cta: { label: 'Continuer ma mise en route', url: i.appUrl },
        orgName: i.orgName,
      });
    case 'ENDING_3':
    case 'ENDING_1': {
      const when = step === 'ENDING_1' ? 'demain' : 'dans 3 jours';
      return renderBillingEmail({
        subject: `Votre essai Humely se termine ${when}`,
        preheader: 'Ce qui se passe ensuite, en clair.',
        heading: `Votre essai se termine ${when}`,
        paragraphs: [keeps, NO_CHARGE, 'Pour continuer à créer et envoyer, choisissez l’offre qui vous convient : vous voyez le montant exact avant de confirmer.'],
        cta: { label: 'Choisir une offre', url: i.subscriptionUrl },
        orgName: i.orgName,
      });
    }
    case 'ENDED':
      return renderBillingEmail({
        subject: 'Votre essai Humely est terminé : vos données sont conservées',
        preheader: i.readOnlyEndsAt ? `Consultables jusqu’au ${dateFr(i.readOnlyEndsAt)}.` : 'Vos données sont conservées.',
        heading: 'Votre essai est terminé',
        paragraphs: [
          i.readOnlyEndsAt
            ? `Vos données restent consultables jusqu’au ${dateFr(i.readOnlyEndsAt)} : vous pouvez lire et exporter vos résultats. Créer, lancer ou envoyer demande une offre.`
            : 'Vos données sont conservées. Créer, lancer ou envoyer demande une offre.',
          'Rien n’est supprimé. Dès que vous choisissez une offre, tout reprend là où vous l’avez laissé.',
        ],
        cta: { label: 'Choisir une offre', url: i.subscriptionUrl },
        orgName: i.orgName,
      });
  }
}
