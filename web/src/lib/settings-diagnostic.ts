// Pure module (Vitest-testable): reads the state of the organisation's configuration and says, for each subject, whether it is in place, whether
// something stands in the way, or whether there is advice. Every line is read from a fact the product already holds — nothing is invented, and a
// fact that is unknown (still loading, or not readable by this member) produces no line at all rather than a guess.
import { tr } from './i18n';

export type SectionId = 'organization' | 'access' | 'billing' | 'simulations' | 'training' | 'integrations' | 'privacy' | 'modules';
/** `attention`: something prevents or endangers the intended use. `advice`: a sound practice that is not in place. `ok`: in place. */
export type DiagnosticState = 'attention' | 'advice' | 'ok';

/**
 * `title` is the situation, `detail` says why it matters (or, when in place, what is configured), `action` is the button that leads to the exact
 * setting (`href` + `anchor`: the page and the field on it, which the destination brings into view).
 */
export type DiagnosticItem = { id: string; section: SectionId; href: string; anchor?: string; state: DiagnosticState; title: string; detail: string; action: string };

export type DiagnosticFacts = {
  can: (permission: string) => boolean;
  org?: { requireMfa?: boolean; contacts?: { securityContact?: string | null; dpoContact?: string | null } | null };
  /** undefined: unknown. null: no SMTP configuration at all. */
  smtp?: { host: string; lastTestStatus: 'UNTESTED' | 'SUCCESS' | 'FAILED'; lastTestedAt: string | null } | null;
  /** undefined: unknown. null: none declared. */
  domain?: { domain: string; status: 'NOT_CONFIGURED' | 'PENDING' | 'VERIFIED' | 'FAILED' } | null;
  entitlements?: { phase: string; trialDaysLeft: number | null; effectivePlan: string | null; cancelAtPeriodEnd: boolean; currentPeriodEnd: string | null };
  privacy?: { minGroupSize: number; resultsRetentionMonths: number | null };
  /** Directories connected, all providers together. `failing`: those that need a new sign-in or whose last synchronisation failed. */
  directories?: { connected: number; failing: number; /** Connected but nobody imported yet. */ toFinish?: number; /** People imported through them. */ imported?: number };
  locale?: string;
};

const MANAGE = 'organization.settings.manage';
const PLAN_LABEL: Record<string, string> = { ESSENTIAL: 'Essentiel', PRO: 'Pro', ENTERPRISE: 'Entreprise' };
const date = (iso: string, locale?: string) => new Date(iso).toLocaleDateString(locale, { day: 'numeric', month: 'long', year: 'numeric' });

/** The `SECTION`s hrefs are the pages the line leads to; they are the same addresses as settings-nav.ts (a test checks they all exist). */
export function buildDiagnostic(facts: DiagnosticFacts): DiagnosticItem[] {
  const { can, locale } = facts;
  const items: DiagnosticItem[] = [];
  const add = (item: DiagnosticItem) => items.push(item);

  if (facts.smtp !== undefined && can('smtp.view')) {
    const smtp = facts.smtp;
    const at = { id: 'smtp', section: 'simulations' as const, href: '/settings/smtp' };
    if (smtp === null) add({ ...at, anchor: 'smtp-host', state: 'attention', title: tr('Serveur d’envoi non configuré'), detail: tr('Sans serveur d’envoi, aucune simulation ne peut partir : c’est lui qui expédie les e-mails à vos collaborateurs.'), action: tr('Configurer le serveur d’envoi') });
    else if (smtp.lastTestStatus === 'FAILED') add({ ...at, anchor: 'smtp-test', state: 'attention', title: tr('Le dernier test du serveur d’envoi a échoué'), detail: tr('Les simulations ne partiront pas tant que la connexion échoue. Vérifiez les paramètres, puis testez à nouveau.'), action: tr('Vérifier le serveur d’envoi') });
    else if (smtp.lastTestStatus === 'UNTESTED') add({ ...at, anchor: 'smtp-test', state: 'attention', title: tr('Serveur d’envoi jamais testé'), detail: tr('Un test confirme que les e-mails partent vraiment, avant de lancer une première simulation.'), action: tr('Tester la connexion') });
    else add({ ...at, anchor: 'smtp-host', state: 'ok', title: tr('Serveur d’envoi testé'), detail: smtp.lastTestedAt ? tr('{host} · testé le {date}', { host: smtp.host, date: date(smtp.lastTestedAt, locale) }) : smtp.host, action: tr('Voir le serveur d’envoi') });
  }

  if (facts.domain !== undefined && can(MANAGE)) {
    const domain = facts.domain;
    const href = '/settings/organization/domains';
    const at = { id: 'domain', section: 'simulations' as const, href, anchor: 'domain-form' };
    if (!domain || domain.status === 'NOT_CONFIGURED') add({ ...at, state: 'attention', title: tr('Aucun domaine d’envoi déclaré et vérifié'), detail: tr('Déclarer un domaine configure l’identité d’envoi de vos simulations et améliore leur délivrabilité.'), action: tr('Configurer mon domaine') });
    else if (domain.status === 'PENDING') add({ ...at, state: 'attention', title: tr('Domaine d’envoi en attente de vérification'), detail: tr('Ajoutez l’enregistrement DNS demandé chez votre hébergeur, puis lancez la vérification.'), action: tr('Vérifier le domaine') });
    else if (domain.status === 'FAILED') add({ ...at, state: 'attention', title: tr('La vérification du domaine d’envoi a échoué'), detail: tr('L’enregistrement DNS n’a pas été trouvé : vérifiez-le, puis relancez la vérification.'), action: tr('Relancer la vérification') });
    else add({ ...at, state: 'ok', title: tr('Domaine d’envoi vérifié'), detail: domain.domain, action: tr('Voir le domaine d’envoi') });
  }

  if (facts.org && can(MANAGE)) {
    const mfa = { id: 'mfa', section: 'access' as const, href: '/settings/organization/security', anchor: 'mfa-policy' };
    if (facts.org.requireMfa) add({ ...mfa, state: 'ok', title: tr('MFA exigée de tous les membres'), detail: tr('Chaque membre doit configurer une authentification à deux facteurs.'), action: tr('Voir l’authentification') });
    else add({ ...mfa, state: 'advice', title: tr('MFA facultative pour les membres'), detail: tr('L’exiger renforce la protection des comptes qui peuvent accéder aux résultats individuels.'), action: tr('Configurer l’authentification') });

    const contact = facts.org.contacts?.securityContact?.trim();
    const at = { id: 'contact', section: 'organization' as const, href: '/settings/organization/general', anchor: 'org-security-contact' };
    if (contact) add({ ...at, state: 'ok', title: tr('Contact sécurité renseigné'), detail: contact, action: tr('Voir le contact') });
    else add({ ...at, state: 'advice', title: tr('Contact sécurité non renseigné'), detail: tr('Après une simulation, vos collaborateurs doivent savoir vers qui se tourner face à un message suspect.'), action: tr('Ajouter un contact') });
  }

  const e = facts.entitlements;
  if (e && can(MANAGE)) {
    const href = '/settings/organization/subscription';
    const sub = { id: 'subscription', section: 'billing' as const, href, anchor: 'offres' };
    const plan = e.effectivePlan ? PLAN_LABEL[e.effectivePlan] ?? e.effectivePlan : null;
    if (e.phase === 'TRIAL') {
      const left = e.trialDaysLeft ?? 0;
      add({ ...sub, state: left <= 7 ? 'attention' : 'advice', title: tr('Essai gratuit : {count, plural, one {encore # jour} other {encore # jours}}', { count: left }), detail: tr('Aucun paiement n’est déclenché automatiquement : sans abonnement, l’accès s’arrête à la fin de l’essai.'), action: tr('Choisir une offre') });
    } else if (e.phase === 'GRACE') add({ ...sub, state: 'attention', title: tr('Abonnement à régulariser'), detail: tr('Votre accès est maintenu pour une durée limitée.'), action: tr('Régulariser l’abonnement') });
    else if (e.phase === 'READ_ONLY') add({ ...sub, state: 'attention', title: tr('Accès en lecture seule'), detail: tr('Vos données restent consultables : souscrivez pour reprendre vos campagnes.'), action: tr('Souscrire') });
    else if (e.phase === 'EXPIRED') add({ ...sub, state: 'attention', title: tr('Abonnement expiré'), detail: tr('Souscrivez pour retrouver l’accès à vos produits.'), action: tr('Souscrire') });
    else if (e.phase === 'SUBSCRIBED' && e.cancelAtPeriodEnd) add({ ...sub, state: 'attention', title: tr('Résiliation programmée'), detail: e.currentPeriodEnd ? tr('Votre accès prend fin le {date}.', { date: date(e.currentPeriodEnd, locale) }) : tr('Votre abonnement ne sera pas renouvelé.'), action: tr('Gérer l’abonnement') });
    else add({ ...sub, state: 'ok', title: plan ? tr('Offre {plan}', { plan }) : tr('Abonnement actif'), detail: e.currentPeriodEnd ? tr('Renouvelé le {date}.', { date: date(e.currentPeriodEnd, locale) }) : tr('Votre abonnement est en cours.'), action: tr('Voir l’abonnement') });
  }

  if (facts.privacy && can(MANAGE)) {
    const months = facts.privacy.resultsRetentionMonths;
    const href = '/settings/organization/human-risk';
    const at = { id: 'retention', section: 'privacy' as const, href, anchor: 'hr-retention' };
    if (months === null) add({ ...at, state: 'advice', title: tr('Résultats individuels conservés sans limite'), detail: tr('Définir une durée adaptée encadre la conservation des données et pseudonymise automatiquement les anciens résultats.'), action: tr('Gérer la conservation') });
    else add({ ...at, state: 'ok', title: tr('Résultats pseudonymisés après {months} mois', { months }), detail: tr('Seuil de confidentialité : {count} personnes.', { count: facts.privacy.minGroupSize }), action: tr('Voir la conservation') });
  }

  if (facts.directories && can(MANAGE)) {
    const { connected, failing } = facts.directories;
    const toFinish = facts.directories.toFinish ?? 0;
    const imported = facts.directories.imported ?? 0;
    const at = { id: 'directory', section: 'integrations' as const, href: '/settings/organization/integrations', anchor: 'integ-directories' };
    if (failing > 0) add({ ...at, state: 'attention', title: tr('{count, plural, one {Un annuaire demande} other {# annuaires demandent}} votre attention', { count: failing }), detail: tr('Sa synchronisation est arrêtée ou a échoué : reconnectez-le ou relancez-la pour garder vos collaborateurs à jour.'), action: tr('Voir les annuaires') });
    else if (toFinish > 0) add({ ...at, state: 'attention', title: tr('{count, plural, one {Un annuaire est relié sans collaborateur importé} other {# annuaires sont reliés sans collaborateur importé}}', { count: toFinish }), detail: tr('Se connecter n’importe personne : choisissez les collaborateurs à importer pour qu’ils soient suivis.'), action: tr('Choisir les collaborateurs') });
    else if (connected === 0) add({ ...at, state: 'advice', title: tr('Aucun annuaire connecté'), detail: tr('Connecter Microsoft 365 ou Google Workspace importe vos collaborateurs et maintient leurs informations à jour.'), action: tr('Connecter un annuaire') });
    else add({ ...at, state: 'ok', title: tr('{count, plural, one {# annuaire connecté} other {# annuaires connectés}}', { count: connected }), detail: facts.directories.imported === undefined ? tr('Vos annuaires sont reliés à Humely.') : imported > 0 ? tr('{count, plural, one {# collaborateur importé et synchronisé.} other {# collaborateurs importés et synchronisés.}}', { count: imported }) : tr('Aucun collaborateur n’est encore importé.'), action: tr('Voir les annuaires') });
  }

  return items;
}

/** How many lines of each section need attention (what the menu's badges show). */
export function attentionBySection(items: DiagnosticItem[]): Partial<Record<SectionId, number>> {
  const out: Partial<Record<SectionId, number>> = {};
  for (const item of items) if (item.state === 'attention') out[item.section] = (out[item.section] ?? 0) + 1;
  return out;
}

export const summarize = (items: DiagnosticItem[]) => ({
  attention: items.filter((i) => i.state === 'attention').length,
  advice: items.filter((i) => i.state === 'advice').length,
  ok: items.filter((i) => i.state === 'ok').length,
});
