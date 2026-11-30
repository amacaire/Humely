// What the settings search knows: one entry per individual, nameable setting (not just per page), so that typing "note de réussite" or "SMTP" lands on
// the field that matters. The page, the section and the permission of an entry are NOT written here: they are read from the navigation model
// (settings-nav.ts) through the entry's address, so that moving a page cannot leave the search out of date. `anchor` is the id of the element to land
// on; a test checks that every anchor exists in the page it points to. Texts are hand-maintained: keep them in step when a setting changes.

import { tx } from '../../lib/i18n';
import { ACCOUNT_NAV, CONFIGURATION_PAGES, CONFIGURATION_SECTIONS, configurationItemFor, type SettingsNavItem } from './settings-nav';

export type SettingEntry = {
  label: string;
  description: string;
  /** The page it lives on. */
  href: string;
  /** The id of the setting on that page (the search scrolls to it and marks it). */
  anchor?: string;
  /** Other words people use for it, in any language they might type; accents and case do not matter. */
  keywords?: string;
};

const e = (href: string, label: string, description: string, anchor?: string, keywords?: string): SettingEntry => ({ href, label, description, anchor, keywords });

const GEN = '/settings/organization/general';
const DATA = '/settings/organization/data';
const HR = '/settings/organization/human-risk';
const USERS = '/settings/organization/users';
const ROLES = '/settings/organization/custom-roles';
const MFA = '/settings/organization/security';
const AUDIT = '/settings/organization/audit-log';
const SUB = '/settings/organization/subscription';
const DOMAIN = '/settings/organization/domains';
const INTEG = '/settings/organization/integrations';
const SMTP = '/settings/smtp';
const REPORT = '/settings/report-button';
const LEARN = '/settings/learning';
const TRAIN = '/settings/training';
const MAILS = '/settings/training/emails';
const EXPO = '/settings/exposure';
const PWD = '/settings/password-health';
const LEAGUE = '/settings/gamification';
const AI = '/settings/ai-assistant';

export const SETTINGS_ENTRIES: SettingEntry[] = [
  // --- Organisation ---------------------------------------------------------------------------------------------
  e(GEN, tx('Nom de l’organisation'), tx('Affiché dans les e-mails, les pages des collaborateurs, les rapports et les certificats.'), 'org-name', 'raison sociale entreprise société'),
  e(GEN, tx('Logo de l’organisation'), tx('Appliqué à l’application, aux pages des collaborateurs, aux e-mails, aux PDF et aux certificats.'), 'org-identity', 'image marque'),
  e(GEN, tx('Pays'), tx('Propose le fuseau horaire ; pour la France, le kit « Conformité France ».'), 'org-country'),
  e(GEN, tx('Fuseau horaire de référence'), tx('Découpage des rapports et des saisons, heure des campagnes programmées et des automatisations.'), 'org-timezone', 'heure locale timezone utc paris'),
  e(GEN, tx('Heures d’envoi des rappels'), tx('Les rappels de formation automatiques ne partent que sur ces jours et ces heures.'), 'org-hours-start', 'jours créneaux plage horaire week-end'),
  e(GEN, tx('Contact sécurité'), tx('Affiché sur la page d’apprentissage après simulation : « en cas de doute, contactez… ».'), 'org-security-contact', 'rssi ssi équipe sécurité'),
  e(GEN, tx('Contact RGPD (DPO)'), tx('Repris dans les notes d’information de la Cyber League (salariés, CSE).'), 'org-dpo-contact', 'dpo délégué protection données cnil'),
  e('/settings/account/preferences', tx('Langue de l’application'), tx('Votre langue personnelle, dans Mon compte : elle suit votre compte, dans toutes vos organisations.'), 'pref-language', 'français english anglais language'),

  // --- Membres & accès ------------------------------------------------------------------------------------------
  e(USERS, tx('Membres de l’organisation'), tx('Qui a accès à Humely, avec quel rôle et sur quels collaborateurs.'), 'members-list', 'utilisateurs comptes équipe accès'),
  e('/settings/organization/users/new', tx('Inviter des membres'), tx('Invitation par e-mail, avec un rôle.'), undefined, 'inviter ajouter utilisateur invitation'),
  e(ROLES, tx('Rôles système'), tx('Propriétaire, Administrateur, Analyste : ce que chacun permet.'), 'roles-system', 'propriétaire administrateur analyste permissions droits'),
  e(ROLES, tx('Rôles sur mesure'), tx('Créer des rôles comme « Support RH », avec les droits voulus (offre Entreprise).'), 'roles-custom', 'rôle personnalisé permissions matrice'),
  e(MFA, tx('Exiger la MFA pour tous les membres'), tx('Chaque membre sans MFA devra la configurer à sa prochaine connexion.'), 'mfa-policy', 'double authentification 2fa deux facteurs authentification connexion sécurité'),
  e(AUDIT, tx('Journal d’audit'), tx('Qui a fait quoi et quand : réglages (avant → après), rôles, permissions, exports, effacements.'), 'audit-list', 'historique traçabilité modifications logs'),
  e(AUDIT, tx('Exporter le journal d’audit'), tx('Export CSV du journal (offre Entreprise), conservé un an.'), 'audit-export', 'csv télécharger'),

  // --- Abonnement -----------------------------------------------------------------------------------------------
  e(SUB, tx('Offre et abonnement'), tx('Essentiel, Pro ou Entreprise : choisir ou changer d’offre.'), 'offres', 'plan tarif prix essai souscrire'),
  e(SUB, tx('Collaborateurs facturés'), tx('Nombre de collaborateurs actifs, inclus dans l’abonnement et places disponibles.'), 'seats-title', 'places sièges licences effectif'),
  e(SUB, tx('Facturation et factures'), tx('Moyen de paiement et factures, depuis le portail de paiement (réservé au propriétaire).'), undefined, 'carte bancaire invoice tva paiement'),

  // --- Simulations ----------------------------------------------------------------------------------------------
  e(SMTP, tx('Hôte SMTP'), tx('Serveur d’envoi de vos campagnes de simulation.'), 'smtp-host', 'serveur email messagerie smtp'),
  e(SMTP, tx('Port et chiffrement SMTP'), tx('Port du serveur et mode de chiffrement de la connexion (STARTTLS, TLS).'), 'smtp-port', 'tls starttls ssl'),
  e(SMTP, tx('Identifiants SMTP'), tx('Nom d’utilisateur et mot de passe de connexion au serveur d’envoi.'), 'smtp-credentials', 'login mot de passe utilisateur'),
  e(SMTP, tx('Adresse et nom d’expédition'), tx('Identité utilisée pour l’envoi des campagnes.'), 'smtp-sender', 'expéditeur from'),
  e(SMTP, tx('Tester la connexion et envoyer un e-mail de test'), tx('Vérifie que le serveur d’envoi répond, puis envoie un message d’essai.'), 'smtp-test', 'test connexion délivrabilité'),
  e(DOMAIN, tx('Domaine d’envoi vérifié'), tx('Domaine utilisé pour vos campagnes de simulation, prouvé par un enregistrement DNS.'), 'domain-form', 'dns txt spf dkim dmarc délivrabilité'),
  e(REPORT, tx('Bouton « Signaler » Outlook'), tx('Manifeste du module Outlook (Microsoft 365), à déployer depuis le centre d’administration.'), 'report-outlook', 'phishing signaler outlook microsoft add-in complément'),
  e(REPORT, tx('Bouton « Signaler » Gmail'), tx('Module complémentaire Gmail (Google Workspace), avec la clé de votre organisation.'), 'report-gmail', 'google apps script signaler'),
  e(REPORT, tx('Clé du bouton « Signaler »'), tx('Rattache les signalements à votre organisation ; peut être renouvelée.'), 'report-key', 'rotation clé api renouveler'),
  e(LEARN, tx('Méthode de signalement d’un message suspect'), tx('Ce que voit un collaborateur après une simulation révélée.'), 'lx-method', 'après simulation apprentissage page collaborateur'),
  e(LEARN, tx('Consignes complémentaires de signalement'), tx('Texte libre affiché après une simulation révélée.'), 'lx-instructions', 'message collaborateur consignes'),
  e(LEARN, tx('Usage des résultats (information des collaborateurs)'), tx('Ce que vous dites de l’usage des résultats, affiché en bas de la page vue après une simulation.'), 'lx-transparency', 'transparence information rgpd'),
  e(LEARN, tx('Couleur d’accent de la page d’apprentissage'), tx('Couleur du bouton d’action après simulation.'), 'lx-color', 'couleur bouton design'),

  // --- Formation ------------------------------------------------------------------------------------------------
  e(TRAIN, tx('Note de réussite minimale'), tx('Score minimum requis pour qu’un cours soit considéré réussi.'), 'training-pass-mark', 'pourcentage seuil quiz réussite'),
  e(TRAIN, tx('Délai d’attente pour les diapositives de cours'), tx('Durée minimale avant que « Suivant » s’active sur une diapositive.'), 'training-slide-delay', 'temps de lecture minimum'),
  e(TRAIN, tx('Rappels de cours automatiques'), tx('Fréquence des rappels envoyés pour les cours non terminés.'), 'training-reminders', 'relance relances'),
  e(TRAIN, tx('Cours obligatoires à l’embauche'), tx('Cours assignés instantanément à tout nouvel employé.'), 'training-mandatory', 'onboarding nouvel arrivant intégration'),
  e(MAILS, tx('Expéditeur des e-mails de cours'), tx('Nom et adresse affichés comme expéditeur.'), 'emails-sender', 'from adresse nom'),
  e(MAILS, tx('Objet et texte de l’invitation de cours'), tx('Personnalisation de l’e-mail d’invitation à un cours.'), 'emails-invitation', 'invitation formation message'),
  e(MAILS, tx('Objet et texte du rappel de cours'), tx('Personnalisation de l’e-mail de rappel de cours.'), 'emails-reminder', 'relance formation message'),
  e(MAILS, tx('Envoyer un e-mail de test de cours'), tx('Teste le rendu de l’invitation ou du rappel personnalisé.'), 'emails-test', 'prévisualisation aperçu test'),

  // --- Intégrations ---------------------------------------------------------------------------------------------
  e(INTEG, tx('Microsoft 365 · Entra ID'), tx('Annuaires connectés, import des collaborateurs et synchronisation automatique.'), 'integ-directories', 'azure ad entra annuaire import synchronisation'),
  e(INTEG, tx('Google Workspace'), tx('Annuaires connectés, import des collaborateurs et synchronisation automatique.'), 'integ-directories', 'gmail google annuaire import synchronisation'),
  e(INTEG, tx('Ajouter un annuaire'), tx('Relier Microsoft 365 ou Google Workspace pour importer vos collaborateurs.'), 'integ-directories', 'connecter relier importer collaborateurs entra azure google workspace'),
  e(INTEG, tx('Synchronisation automatique des annuaires'), tx('Fréquence de la mise à jour des collaborateurs importés, ou mise à jour à la main.'), 'integ-directories', 'sync fréquence heures départs mise à jour'),
  e(INTEG, tx('Bouton « Signaler » : Outlook et Gmail'), tx('Comment le bouton fonctionne, ce qu’il déclenche et où l’installer.'), 'integ-mail', 'signaler phishing messagerie signalement outlook gmail email'),
  e(INTEG, tx('Sentinel'), tx('Environnements observés en lecture seule : comptes, MFA et rôles privilégiés.'), 'integ-security', 'identités active directory sécurité'),

  // --- Données & confidentialité ---------------------------------------------------------------------------------
  e(DATA, tx('Exporter toutes les données'), tx('Export JSON de l’organisation (portabilité), inscrit au journal d’audit.'), 'data-export', 'portabilité rgpd télécharger json'),
  e(DATA, tx('Supprimer l’organisation'), tx('Demande de suppression définitive (propriétaire, 30 jours pour annuler).'), 'data-danger', 'effacement droit à l’oubli résilier fermer compte'),
  e(DATA, tx('Droits d’un collaborateur (RGPD)'), tx('Export ou effacement des données d’une personne, depuis sa fiche employé.'), 'data-rights', 'accès effacement rgpd employé personne'),
  e(HR, tx('Période d’observation d’une campagne'), tx('Temps laissé aux destinataires pour réagir avant que les résultats deviennent définitifs.'), 'hr-observation', 'durée campagne résultats définitifs jours'),
  e(HR, tx('Seuil de confidentialité des groupes'), tx('Nombre minimal de personnes mesurées pour afficher un chiffre collectif.'), 'hr-threshold', 'taille minimale groupe anonymat masquage rapports'),
  e(HR, tx('Durée de conservation des résultats individuels'), tx('Pseudonymisation des résultats de campagne après un délai.'), 'hr-retention', 'conservation données rétention pseudonymisation effacement'),
  e(EXPO, tx('Détection des fuites de données'), tx('Alerte si l’adresse e-mail d’un collaborateur apparaît dans une fuite publique.'), 'exposure-state', 'breach hackmyip leak mots de passe compromis'),
  e(PWD, tx('Mesurer la robustesse des mots de passe en simulation'), tx('Estimation locale, sans jamais transmettre la valeur saisie.'), 'ph-enabled', 'password health force mot de passe'),
  e(PWD, tx('Identifier la personne concernée (Password Health)'), tx('Rattache le niveau de robustesse à la personne, pour l’accompagnement.'), 'ph-identified', 'nominatif anonyme identification'),

  // --- Modules --------------------------------------------------------------------------------------------------
  e(LEAGUE, tx('Activer la Cyber League'), tx('Interrupteur général de la gamification.'), 'gam-enabled', 'gamification jeu points'),
  e(LEAGUE, tx('Points d’expérience (XP) et niveaux'), tx('Récompense les signalements, formations et simulations bien gérées.'), 'gam-xp', 'xp niveaux points'),
  e(LEAGUE, tx('Badges et défis'), tx('Réussites à débloquer, de Bronze à Platine, et défis hebdomadaires.'), 'gam-badges', 'récompenses trophées challenges'),
  e(LEAGUE, tx('Classements et classement par équipes'), tx('Autorise l’affichage de classements et des scores par équipe.'), 'gam-leaderboard', 'ranking podium équipes'),
  e(LEAGUE, tx('Classement individuel'), tx('Désactivé par défaut ; l’affichage reste protégé par le mode choisi.'), 'gam-individual', 'noms individuel'),
  e(LEAGUE, tx('Podium et « Employé Cyber du Mois »'), tx('Met à l’honneur les 3 premiers de chaque mois.'), 'gam-recognition', 'titre mois podium'),
  e(LEAGUE, tx('« Mon Cyber Health » dans Mon espace'), tx('Section personnelle de progression, sans note ni classement.'), 'gam-health', 'espace collaborateur progression'),
  e(LEAGUE, tx('Affichage des personnes (anonyme, initiales, prénom)'), tx('Mode d’affichage du podium et du classement individuel, et ce que voient les managers.'), 'gam-display', 'anonyme initiales prénom managers noms confidentialité'),
  e(AI, tx('Activer l’Assistant IA'), tx('Active l’assistant d’écriture et son icône flottante.'), 'ai-enabled', 'intelligence artificielle ia chatbot openrouter'),
  e(AI, tx('Consommation de l’Assistant IA'), tx('Requêtes par jour et par mois, répartition par usage et limites.'), 'ai-usage', 'quota limite requêtes utilisation'),
];

/** The page and section an entry belongs to, read from the navigation (account settings have no section). */
export type ResolvedSetting = SettingEntry & { page: SettingsNavItem; section: string; permission?: string };

const pathOf = (href: string) => href.split('#')[0];

function resolve(entry: SettingEntry): ResolvedSetting | null {
  const path = pathOf(entry.href);
  const account = ACCOUNT_NAV.find((i) => i.href === path);
  if (account) return { ...entry, page: account, section: tx('Mon compte') };
  const page = configurationItemFor(path);
  if (!page) return null;
  return { ...entry, page, section: page.section ?? tx('Configuration'), permission: page.permission };
}

/** Every searchable line: the individual settings, then each page and each section by its own name (so "Cyber League" or "Intégrations" is found too). */
export const SETTINGS_INDEX: ResolvedSetting[] = [
  ...SETTINGS_ENTRIES.map(resolve).filter((x): x is ResolvedSetting => x !== null),
  ...CONFIGURATION_PAGES.map((page) => ({ label: page.label, description: page.description ?? '', href: page.href, page, section: page.section ?? tx('Configuration'), permission: page.permission })),
  ...CONFIGURATION_SECTIONS.filter((s) => s.pages.length > 1).map((s) => ({ label: s.label, description: s.description, href: s.pages[0].href, page: s.pages[0], section: s.label, permission: s.pages[0].permission })),
];

/** The address a result leads to: the page, and the setting on it. */
export const settingHref = (entry: Pick<SettingEntry, 'href' | 'anchor'>) => (entry.anchor ? `${entry.href}#${entry.anchor}` : entry.href);

const normalize = (value: string) => value.normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase().replace(/\be[-\s]mail/g, 'email').replace(/[’'`´-]/g, ' ').replace(/\s+/g, ' ').trim();
const tokens = (value: string) => normalize(value).split(' ').filter(Boolean);

type Translate = (text: string) => string;

/**
 * Finds settings by what a person types: every word must be found (as the start of a word, so "dns" does not match "redonnera"), accents and case do
 * not matter, and the entry's own name outranks its description, which outranks the other words people use for it. Only entries the member may
 * open are returned (the same courtesy filter as the menu: the server re-checks everything).
 */
export function searchSettings(query: string, can: (permission: string) => boolean, t: Translate = (s) => s, limit = 8): ResolvedSetting[] {
  const needle = tokens(query);
  if (needle.length === 0) return [];
  const scored: Array<{ entry: ResolvedSetting; score: number }> = [];
  const seen = new Set<string>();
  for (const entry of SETTINGS_INDEX) {
    if (entry.permission && !can(entry.permission)) continue;
    const key = `${entry.href}#${entry.anchor ?? ''}#${entry.label}`;
    if (seen.has(key)) continue;
    const label = tokens(t(entry.label));
    const where = tokens(`${t(entry.page.label)} ${t(entry.section)}`);
    const description = tokens(t(entry.description));
    const keywords = tokens(entry.keywords ?? '');
    const starts = (words: string[], n: string) => words.some((w) => w.startsWith(n));
    let score = 0;
    let all = true;
    for (const n of needle) {
      if (starts(label, n)) score += 0;
      else if (label.some((w) => w.includes(n))) score += 1;
      else if (starts(keywords, n)) score += 2;
      else if (starts(where, n)) score += 3;
      else if (starts(description, n)) score += 4;
      else { all = false; break; }
    }
    if (!all) continue;
    seen.add(key);
    scored.push({ entry, score: score * 10 + (label.join(' ').startsWith(needle.join(' ')) ? 0 : 5) });
  }
  return scored.sort((a, b) => a.score - b.score).slice(0, limit).map((s) => s.entry);
}
