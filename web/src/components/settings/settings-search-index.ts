// Searchable index behind <SettingsSearch> — one entry per individual, nameable setting (not just per
// page), so typing "note de réussite" or "SMTP" lands directly on the field that matters instead of
// just the right page. `permission` mirrors the owning page's own entry in CONFIGURATION_GROUPS
// (settings-nav.ts) — a courtesy filter only, the backend re-checks every permission regardless.
// Deliberately hand-maintained metadata (label/description), not derived from each page's own JSX:
// keep it in sync by hand whenever a setting is added, renamed or removed.

import { tx } from '../../lib/i18n';

const MANAGE = 'organization.settings.manage';

export type SettingEntry = {
  label: string;
  description: string;
  href: string;
  page: string;
  group: string;
  permission: string;
};

export const SETTINGS_SEARCH_INDEX: SettingEntry[] = [
  // --- Organisation ---------------------------------------------------------------------------------------------
  { label: tx('Nom de l’organisation'), description: tx('Affiché dans les e-mails, les pages des collaborateurs, les rapports et les certificats.'), href: '/settings/organization/general', page: tx('Général'), group: tx('Organisation'), permission: MANAGE },
  { label: tx('Logo de l’organisation'), description: tx('Appliqué à l’application, aux pages des collaborateurs, aux e-mails, aux PDF et aux certificats.'), href: '/settings/organization/general', page: tx('Général'), group: tx('Organisation'), permission: MANAGE },
  { label: tx('Pays'), description: tx('Propose le fuseau horaire ; pour la France, le kit « Conformité France ».'), href: '/settings/organization/general', page: tx('Général'), group: tx('Organisation'), permission: MANAGE },
  { label: tx('Fuseau horaire de référence'), description: tx('Découpage des rapports et des saisons, heure des campagnes programmées et des automatisations.'), href: '/settings/organization/general', page: tx('Général'), group: tx('Organisation'), permission: MANAGE },
  { label: tx('Exporter toutes les données'), description: tx('Export JSON de l’organisation (portabilité), inscrit au journal d’audit.'), href: '/settings/organization/data', page: tx('Données & confidentialité'), group: tx('Organisation'), permission: MANAGE },
  { label: tx('Supprimer l’organisation'), description: tx('Demande de suppression définitive (propriétaire, 30 jours pour annuler).'), href: '/settings/organization/data', page: tx('Données & confidentialité'), group: tx('Organisation'), permission: MANAGE },
  { label: tx('Droits d’un employé (RGPD)'), description: tx('Export ou effacement des données d’une personne, depuis sa fiche.'), href: '/employees', page: tx('Employés'), group: tx('Organisation'), permission: 'employees.view' },
  { label: tx('Membres et rôles'), description: tx('Qui a accès à l’organisation, et avec quel rôle.'), href: '/settings/organization/users', page: tx('Membres & rôles'), group: tx('Organisation'), permission: 'users.view' },
  { label: tx('Rôles'), description: tx('Créer des rôles sur mesure, par exemple « Support RH », et voir le détail des rôles système.'), href: '/settings/organization/custom-roles', page: tx('Membres & rôles'), group: tx('Organisation'), permission: 'users.view' },
  { label: tx('Abonnement'), description: tx('Offre et renouvellement de l’organisation (réservé au propriétaire).'), href: '/settings/organization/subscription', page: tx('Abonnement & facturation'), group: tx('Organisation'), permission: MANAGE },
  { label: tx('Facturation et factures'), description: tx('Moyen de paiement et factures, depuis le portail Stripe (réservé au propriétaire).'), href: '/settings/organization/subscription', page: tx('Abonnement & facturation'), group: tx('Organisation'), permission: MANAGE },

  // --- Sécurité & accès ------------------------------------------------------------------------------------------
  { label: tx('Exiger la MFA pour tous les membres'), description: tx('Chaque membre sans MFA devra la configurer à sa prochaine connexion.'), href: '/settings/organization/security', page: tx('Sécurité'), group: tx('Sécurité & accès'), permission: MANAGE },
  { label: tx('Domaine d’envoi vérifié'), description: tx('Domaine utilisé pour vos campagnes de simulation.'), href: '/settings/organization/domains', page: tx('Domaines'), group: tx('Sécurité & accès'), permission: MANAGE },
  { label: tx('Vérification DNS du domaine'), description: tx('Enregistrement TXT à ajouter à votre zone DNS.'), href: '/settings/organization/domains', page: tx('Domaines'), group: tx('Sécurité & accès'), permission: MANAGE },
  { label: tx('Intégrations'), description: tx('Connecteurs tiers (Microsoft, etc.).'), href: '/settings/organization/integrations', page: tx('Intégrations'), group: tx('Sécurité & accès'), permission: MANAGE },
  { label: tx('Journal d’audit'), description: tx('Qui a fait quoi et quand : réglages (avant → après), rôles, permissions, exports, effacements.'), href: '/settings/organization/audit-log', page: tx('Journal d’audit'), group: tx('Sécurité & accès'), permission: 'administration.audit.view' },

  // --- Simulations & formation ------------------------------------------------------------------------------------
  { label: tx('Hôte SMTP'), description: tx('Serveur d’envoi de vos campagnes de simulation.'), href: '/settings/smtp', page: tx('E-mail (SMTP)'), group: tx('Simulations & formation'), permission: 'smtp.view' },
  { label: tx('Port SMTP'), description: tx('Port du serveur d’envoi.'), href: '/settings/smtp', page: tx('E-mail (SMTP)'), group: tx('Simulations & formation'), permission: 'smtp.view' },
  { label: tx('Chiffrement SMTP (TLS / STARTTLS)'), description: tx('Mode de chiffrement de la connexion SMTP.'), href: '/settings/smtp', page: tx('E-mail (SMTP)'), group: tx('Simulations & formation'), permission: 'smtp.view' },
  { label: tx('Nom d’utilisateur et mot de passe SMTP'), description: tx('Identifiants de connexion au serveur d’envoi.'), href: '/settings/smtp', page: tx('E-mail (SMTP)'), group: tx('Simulations & formation'), permission: 'smtp.view' },
  { label: tx('Adresse et nom d’expédition SMTP'), description: tx('Identité utilisée pour l’envoi des campagnes.'), href: '/settings/smtp', page: tx('E-mail (SMTP)'), group: tx('Simulations & formation'), permission: 'smtp.view' },
  { label: tx('Tester la connexion SMTP'), description: tx('Vérifie que le serveur d’envoi répond.'), href: '/settings/smtp', page: tx('E-mail (SMTP)'), group: tx('Simulations & formation'), permission: 'smtp.view' },
  { label: tx('Envoyer un e-mail de test'), description: tx('Envoie un e-mail de test via la configuration SMTP.'), href: '/settings/smtp', page: tx('E-mail (SMTP)'), group: tx('Simulations & formation'), permission: 'smtp.view' },
  { label: tx('Bouton « Signaler » Outlook'), description: tx('Manifeste du module Outlook (Microsoft 365).'), href: '/settings/report-button', page: tx('Bouton « Signaler »'), group: tx('Simulations & formation'), permission: MANAGE },
  { label: tx('Bouton « Signaler » Gmail'), description: tx('Module complémentaire Gmail (Google Workspace).'), href: '/settings/report-button', page: tx('Bouton « Signaler »'), group: tx('Simulations & formation'), permission: MANAGE },
  { label: tx('Méthode de signalement d’un message suspect'), description: tx('Ce que voit un collaborateur après une simulation révélée.'), href: '/settings/learning', page: tx('Après une simulation'), group: tx('Simulations & formation'), permission: MANAGE },
  { label: tx('Contact de l’équipe sécurité'), description: tx('Affiché sur la page d’apprentissage après simulation ; défini dans Général → Contacts.'), href: '/settings/organization/general', page: tx('Général'), group: tx('Organisation'), permission: MANAGE },
  { label: tx('Consignes complémentaires de signalement'), description: tx('Texte libre affiché après une simulation révélée.'), href: '/settings/learning', page: tx('Après une simulation'), group: tx('Simulations & formation'), permission: MANAGE },
  { label: tx('Couleur d’accent de la page d’apprentissage'), description: tx('Couleur du bouton d’action après simulation.'), href: '/settings/learning', page: tx('Après une simulation'), group: tx('Simulations & formation'), permission: MANAGE },
  { label: tx('Note de réussite minimale'), description: tx('Score minimum requis pour qu’un cours soit considéré réussi.'), href: '/settings/training', page: tx('Paramètres de formation'), group: tx('Simulations & formation'), permission: MANAGE },
  { label: tx('Délai d’attente pour les diapositives de cours'), description: tx('Durée minimale avant que « Suivant » s’active sur une diapositive.'), href: '/settings/training', page: tx('Paramètres de formation'), group: tx('Simulations & formation'), permission: MANAGE },
  { label: tx('Rappels de cours automatiques'), description: tx('Fréquence des rappels envoyés pour les cours non terminés.'), href: '/settings/training', page: tx('Paramètres de formation'), group: tx('Simulations & formation'), permission: MANAGE },
  { label: tx('Envoyer un rappel de cours unique'), description: tx('Déclenche un rappel ponctuel, hors cadence automatique.'), href: '/settings/training', page: tx('Paramètres de formation'), group: tx('Simulations & formation'), permission: MANAGE },
  { label: tx('Cours obligatoires à l’embauche'), description: tx('Cours assignés instantanément à tout nouvel employé.'), href: '/settings/training', page: tx('Paramètres de formation'), group: tx('Simulations & formation'), permission: MANAGE },
  { label: tx('Thème de l’e-mail de cours par défaut'), description: tx('Garde la mise en page et la copie Humely telles quelles.'), href: '/settings/training/emails', page: tx('E-mails de formation'), group: tx('Simulations & formation'), permission: MANAGE },
  { label: tx('Expéditeur des e-mails de cours'), description: tx('Nom et adresse affichés comme expéditeur.'), href: '/settings/training/emails', page: tx('E-mails de formation'), group: tx('Simulations & formation'), permission: MANAGE },
  { label: tx('Objet et texte de l’invitation de cours'), description: tx('Personnalisation de l’e-mail d’invitation à un cours.'), href: '/settings/training/emails', page: tx('E-mails de formation'), group: tx('Simulations & formation'), permission: MANAGE },
  { label: tx('Objet et texte du rappel de cours'), description: tx('Personnalisation de l’e-mail de rappel de cours.'), href: '/settings/training/emails', page: tx('E-mails de formation'), group: tx('Simulations & formation'), permission: MANAGE },
  { label: tx('Envoyer un e-mail de test de cours'), description: tx('Teste le rendu de l’invitation ou du rappel personnalisé.'), href: '/settings/training/emails', page: tx('E-mails de formation'), group: tx('Simulations & formation'), permission: MANAGE },

  // --- Modules ---------------------------------------------------------------------------------------------------
  { label: tx('Human Risk'), description: tx('Réglages du module de risque humain.'), href: '/settings/organization/human-risk', page: tx('Human Risk'), group: tx('Modules'), permission: MANAGE },
  { label: tx('Période d’observation d’une campagne'), description: tx('Temps laissé aux destinataires pour réagir avant que les résultats deviennent définitifs.'), href: '/settings/organization/human-risk', page: tx('Human Risk'), group: tx('Modules'), permission: MANAGE },
  { label: tx('Seuil de confidentialité des groupes'), description: tx('Nombre minimal de personnes mesurées pour afficher un chiffre collectif.'), href: '/settings/organization/human-risk', page: tx('Human Risk'), group: tx('Modules'), permission: MANAGE },
  { label: tx('Durée de conservation des résultats individuels'), description: tx('Pseudonymisation des résultats de campagne après un délai.'), href: '/settings/organization/human-risk', page: tx('Human Risk'), group: tx('Modules'), permission: MANAGE },
  { label: tx('Détection des fuites de données'), description: tx('Alerte si l’adresse e-mail d’un collaborateur apparaît dans une fuite publique.'), href: '/settings/exposure', page: tx('Fuites de données'), group: tx('Modules'), permission: MANAGE },
  { label: tx('Mesurer la robustesse des mots de passe en simulation'), description: tx('Estimation locale, sans jamais transmettre la valeur saisie.'), href: '/settings/password-health', page: tx('Password Health'), group: tx('Modules'), permission: MANAGE },
  { label: tx('Identifier la personne concernée (Password Health)'), description: tx('Rattache le niveau de robustesse à la personne, pour l’accompagnement.'), href: '/settings/password-health', page: tx('Password Health'), group: tx('Modules'), permission: MANAGE },
  { label: tx('Activer la Cyber League'), description: tx('Interrupteur général de la gamification.'), href: '/settings/gamification', page: tx('Cyber League'), group: tx('Modules'), permission: MANAGE },
  { label: tx('Points d’expérience (XP) et niveaux'), description: tx('Récompense les signalements, formations et simulations bien gérées.'), href: '/settings/gamification', page: tx('Cyber League'), group: tx('Modules'), permission: MANAGE },
  { label: tx('Badges'), description: tx('Réussites à débloquer, de Bronze à Platine.'), href: '/settings/gamification', page: tx('Cyber League'), group: tx('Modules'), permission: MANAGE },
  { label: tx('Défis'), description: tx('Défi hebdomadaire et défis personnels.'), href: '/settings/gamification', page: tx('Cyber League'), group: tx('Modules'), permission: MANAGE },
  { label: tx('Séries (streaks)'), description: tx('Bons réflexes consécutifs.'), href: '/settings/gamification', page: tx('Cyber League'), group: tx('Modules'), permission: MANAGE },
  { label: tx('Classements'), description: tx('Autorise l’affichage de classements.'), href: '/settings/gamification', page: tx('Cyber League'), group: tx('Modules'), permission: MANAGE },
  { label: tx('Classement par équipes'), description: tx('Scores normalisés par équipe.'), href: '/settings/gamification', page: tx('Cyber League'), group: tx('Modules'), permission: MANAGE },
  { label: tx('Classement individuel'), description: tx('Désactivé par défaut.'), href: '/settings/gamification', page: tx('Cyber League'), group: tx('Modules'), permission: MANAGE },
  { label: tx('Podium et « Employé Cyber du Mois »'), description: tx('Met à l’honneur les 3 premiers de chaque mois.'), href: '/settings/gamification', page: tx('Cyber League'), group: tx('Modules'), permission: MANAGE },
  { label: tx('« Mon Cyber Health » dans Mon espace'), description: tx('Section personnelle de progression, sans note ni classement.'), href: '/settings/gamification', page: tx('Cyber League'), group: tx('Modules'), permission: MANAGE },
  { label: tx('Affichage des personnes (anonyme, initiales, prénom)'), description: tx('Mode d’affichage du podium et du classement individuel.'), href: '/settings/gamification', page: tx('Cyber League'), group: tx('Modules'), permission: MANAGE },
];
