// Searchable index behind <SettingsSearch> — one entry per individual, nameable setting (not just per
// page), so typing "note de réussite" or "SMTP" lands directly on the field that matters instead of
// just the right page. `permission` mirrors the owning page's own entry in CONFIGURATION_GROUPS
// (settings-nav.ts) — a courtesy filter only, the backend re-checks every permission regardless.
// Deliberately hand-maintained metadata (label/description), not derived from each page's own JSX:
// keep it in sync by hand whenever a setting is added, renamed or removed.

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
  { label: 'Nom de l’organisation', description: 'Affiché dans les e-mails, les pages des collaborateurs, les rapports et les certificats.', href: '/settings/organization/general', page: 'Général', group: 'Organisation', permission: MANAGE },
  { label: 'Logo de l’organisation', description: 'Appliqué à l’application, aux pages des collaborateurs, aux e-mails, aux PDF et aux certificats.', href: '/settings/organization/general', page: 'Général', group: 'Organisation', permission: MANAGE },
  { label: 'Pays', description: 'Propose le fuseau horaire ; pour la France, le kit « Conformité France ».', href: '/settings/organization/general', page: 'Général', group: 'Organisation', permission: MANAGE },
  { label: 'Fuseau horaire de référence', description: 'Découpage des rapports et des saisons, heure des campagnes programmées et des automatisations.', href: '/settings/organization/general', page: 'Général', group: 'Organisation', permission: MANAGE },
  { label: 'Exporter toutes les données', description: 'Export JSON de l’organisation (portabilité), inscrit au journal d’audit.', href: '/settings/organization/data', page: 'Données & confidentialité', group: 'Organisation', permission: MANAGE },
  { label: 'Supprimer l’organisation', description: 'Demande de suppression définitive (propriétaire, 30 jours pour annuler).', href: '/settings/organization/data', page: 'Données & confidentialité', group: 'Organisation', permission: MANAGE },
  { label: 'Droits d’un employé (RGPD)', description: 'Export ou effacement des données d’une personne, depuis sa fiche.', href: '/employees', page: 'Employés', group: 'Organisation', permission: 'employees.view' },
  { label: 'Membres et rôles', description: 'Qui a accès à l’organisation, et avec quel rôle.', href: '/settings/organization/users', page: 'Membres & rôles', group: 'Organisation', permission: 'users.view' },
  { label: 'Rôles', description: 'Créer des rôles sur mesure, par exemple « Support RH », et voir le détail des rôles système.', href: '/settings/organization/custom-roles', page: 'Membres & rôles', group: 'Organisation', permission: 'users.view' },
  { label: 'Abonnement', description: 'Offre et renouvellement de l’organisation (réservé au propriétaire).', href: '/settings/organization/subscription', page: 'Abonnement & facturation', group: 'Organisation', permission: MANAGE },
  { label: 'Facturation et factures', description: 'Moyen de paiement et factures, depuis le portail Stripe (réservé au propriétaire).', href: '/settings/organization/subscription', page: 'Abonnement & facturation', group: 'Organisation', permission: MANAGE },

  // --- Sécurité & accès ------------------------------------------------------------------------------------------
  { label: 'Exiger la MFA pour tous les membres', description: 'Chaque membre sans MFA devra la configurer à sa prochaine connexion.', href: '/settings/organization/security', page: 'Sécurité', group: 'Sécurité & accès', permission: MANAGE },
  { label: 'Domaine d’envoi vérifié', description: 'Domaine utilisé pour vos campagnes de simulation.', href: '/settings/organization/domains', page: 'Domaines', group: 'Sécurité & accès', permission: MANAGE },
  { label: 'Vérification DNS du domaine', description: 'Enregistrement TXT à ajouter à votre zone DNS.', href: '/settings/organization/domains', page: 'Domaines', group: 'Sécurité & accès', permission: MANAGE },
  { label: 'Intégrations', description: 'Connecteurs tiers (Microsoft, etc.).', href: '/settings/organization/integrations', page: 'Intégrations', group: 'Sécurité & accès', permission: MANAGE },
  { label: 'Journal d’audit', description: 'Qui a fait quoi et quand : réglages (avant → après), rôles, permissions, exports, effacements.', href: '/settings/organization/audit-log', page: 'Journal d’audit', group: 'Sécurité & accès', permission: 'administration.audit.view' },

  // --- Simulations & formation ------------------------------------------------------------------------------------
  { label: 'Hôte SMTP', description: 'Serveur d’envoi de vos campagnes de simulation.', href: '/settings/smtp', page: 'E-mail (SMTP)', group: 'Simulations & formation', permission: 'smtp.view' },
  { label: 'Port SMTP', description: 'Port du serveur d’envoi.', href: '/settings/smtp', page: 'E-mail (SMTP)', group: 'Simulations & formation', permission: 'smtp.view' },
  { label: 'Chiffrement SMTP (TLS / STARTTLS)', description: 'Mode de chiffrement de la connexion SMTP.', href: '/settings/smtp', page: 'E-mail (SMTP)', group: 'Simulations & formation', permission: 'smtp.view' },
  { label: 'Nom d’utilisateur et mot de passe SMTP', description: 'Identifiants de connexion au serveur d’envoi.', href: '/settings/smtp', page: 'E-mail (SMTP)', group: 'Simulations & formation', permission: 'smtp.view' },
  { label: 'Adresse et nom d’expédition SMTP', description: 'Identité utilisée pour l’envoi des campagnes.', href: '/settings/smtp', page: 'E-mail (SMTP)', group: 'Simulations & formation', permission: 'smtp.view' },
  { label: 'Tester la connexion SMTP', description: 'Vérifie que le serveur d’envoi répond.', href: '/settings/smtp', page: 'E-mail (SMTP)', group: 'Simulations & formation', permission: 'smtp.view' },
  { label: 'Envoyer un e-mail de test', description: 'Envoie un e-mail de test via la configuration SMTP.', href: '/settings/smtp', page: 'E-mail (SMTP)', group: 'Simulations & formation', permission: 'smtp.view' },
  { label: 'Bouton « Signaler » Outlook', description: 'Manifeste du module Outlook (Microsoft 365).', href: '/settings/report-button', page: 'Bouton « Signaler »', group: 'Simulations & formation', permission: MANAGE },
  { label: 'Bouton « Signaler » Gmail', description: 'Module complémentaire Gmail (Google Workspace).', href: '/settings/report-button', page: 'Bouton « Signaler »', group: 'Simulations & formation', permission: MANAGE },
  { label: 'Méthode de signalement d’un message suspect', description: 'Ce que voit un collaborateur après une simulation révélée.', href: '/settings/learning', page: 'Après une simulation', group: 'Simulations & formation', permission: MANAGE },
  { label: 'Contact de l’équipe sécurité', description: 'Affiché sur la page d’apprentissage après simulation ; défini dans Général → Contacts.', href: '/settings/organization/general', page: 'Général', group: 'Organisation', permission: MANAGE },
  { label: 'Consignes complémentaires de signalement', description: 'Texte libre affiché après une simulation révélée.', href: '/settings/learning', page: 'Après une simulation', group: 'Simulations & formation', permission: MANAGE },
  { label: 'Couleur d’accent de la page d’apprentissage', description: 'Couleur du bouton d’action après simulation.', href: '/settings/learning', page: 'Après une simulation', group: 'Simulations & formation', permission: MANAGE },
  { label: 'Note de réussite minimale', description: 'Score minimum requis pour qu’un cours soit considéré réussi.', href: '/settings/training', page: 'Paramètres de formation', group: 'Simulations & formation', permission: MANAGE },
  { label: 'Délai d’attente pour les diapositives de cours', description: 'Durée minimale avant que « Suivant » s’active sur une diapositive.', href: '/settings/training', page: 'Paramètres de formation', group: 'Simulations & formation', permission: MANAGE },
  { label: 'Rappels de cours automatiques', description: 'Fréquence des rappels envoyés pour les cours non terminés.', href: '/settings/training', page: 'Paramètres de formation', group: 'Simulations & formation', permission: MANAGE },
  { label: 'Envoyer un rappel de cours unique', description: 'Déclenche un rappel ponctuel, hors cadence automatique.', href: '/settings/training', page: 'Paramètres de formation', group: 'Simulations & formation', permission: MANAGE },
  { label: 'Cours obligatoires à l’embauche', description: 'Cours assignés instantanément à tout nouvel employé.', href: '/settings/training', page: 'Paramètres de formation', group: 'Simulations & formation', permission: MANAGE },
  { label: 'Thème de l’e-mail de cours par défaut', description: 'Garde la mise en page et la copie Humely telles quelles.', href: '/settings/training/emails', page: 'E-mails de formation', group: 'Simulations & formation', permission: MANAGE },
  { label: 'Expéditeur des e-mails de cours', description: 'Nom et adresse affichés comme expéditeur.', href: '/settings/training/emails', page: 'E-mails de formation', group: 'Simulations & formation', permission: MANAGE },
  { label: 'Objet et texte de l’invitation de cours', description: 'Personnalisation de l’e-mail d’invitation à un cours.', href: '/settings/training/emails', page: 'E-mails de formation', group: 'Simulations & formation', permission: MANAGE },
  { label: 'Objet et texte du rappel de cours', description: 'Personnalisation de l’e-mail de rappel de cours.', href: '/settings/training/emails', page: 'E-mails de formation', group: 'Simulations & formation', permission: MANAGE },
  { label: 'Envoyer un e-mail de test de cours', description: 'Teste le rendu de l’invitation ou du rappel personnalisé.', href: '/settings/training/emails', page: 'E-mails de formation', group: 'Simulations & formation', permission: MANAGE },

  // --- Modules ---------------------------------------------------------------------------------------------------
  { label: 'Human Risk', description: 'Réglages du module de risque humain.', href: '/settings/organization/human-risk', page: 'Human Risk', group: 'Modules', permission: MANAGE },
  { label: 'Période d’observation d’une campagne', description: 'Temps laissé aux destinataires pour réagir avant que les résultats deviennent définitifs.', href: '/settings/organization/human-risk', page: 'Human Risk', group: 'Modules', permission: MANAGE },
  { label: 'Seuil de confidentialité des groupes', description: 'Nombre minimal de personnes mesurées pour afficher un chiffre collectif.', href: '/settings/organization/human-risk', page: 'Human Risk', group: 'Modules', permission: MANAGE },
  { label: 'Durée de conservation des résultats individuels', description: 'Pseudonymisation des résultats de campagne après un délai.', href: '/settings/organization/human-risk', page: 'Human Risk', group: 'Modules', permission: MANAGE },
  { label: 'Détection des fuites de données', description: 'Alerte si l’adresse e-mail d’un collaborateur apparaît dans une fuite publique.', href: '/settings/exposure', page: 'Fuites de données', group: 'Modules', permission: MANAGE },
  { label: 'Mesurer la robustesse des mots de passe en simulation', description: 'Estimation locale, sans jamais transmettre la valeur saisie.', href: '/settings/password-health', page: 'Password Health', group: 'Modules', permission: MANAGE },
  { label: 'Identifier la personne concernée (Password Health)', description: 'Rattache le niveau de robustesse à la personne, pour l’accompagnement.', href: '/settings/password-health', page: 'Password Health', group: 'Modules', permission: MANAGE },
  { label: 'Activer la Cyber League', description: 'Interrupteur général de la gamification.', href: '/settings/gamification', page: 'Cyber League', group: 'Modules', permission: MANAGE },
  { label: 'Points d’expérience (XP) et niveaux', description: 'Récompense les signalements, formations et simulations bien gérées.', href: '/settings/gamification', page: 'Cyber League', group: 'Modules', permission: MANAGE },
  { label: 'Badges', description: 'Réussites à débloquer, de Bronze à Platine.', href: '/settings/gamification', page: 'Cyber League', group: 'Modules', permission: MANAGE },
  { label: 'Défis', description: 'Défi hebdomadaire et défis personnels.', href: '/settings/gamification', page: 'Cyber League', group: 'Modules', permission: MANAGE },
  { label: 'Séries (streaks)', description: 'Bons réflexes consécutifs.', href: '/settings/gamification', page: 'Cyber League', group: 'Modules', permission: MANAGE },
  { label: 'Classements', description: 'Autorise l’affichage de classements.', href: '/settings/gamification', page: 'Cyber League', group: 'Modules', permission: MANAGE },
  { label: 'Classement par équipes', description: 'Scores normalisés par équipe.', href: '/settings/gamification', page: 'Cyber League', group: 'Modules', permission: MANAGE },
  { label: 'Classement individuel', description: 'Désactivé par défaut.', href: '/settings/gamification', page: 'Cyber League', group: 'Modules', permission: MANAGE },
  { label: 'Podium et « Employé Cyber du Mois »', description: 'Met à l’honneur les 3 premiers de chaque mois.', href: '/settings/gamification', page: 'Cyber League', group: 'Modules', permission: MANAGE },
  { label: '« Mon Cyber Health » dans Mon espace', description: 'Section personnelle de progression, sans note ni classement.', href: '/settings/gamification', page: 'Cyber League', group: 'Modules', permission: MANAGE },
  { label: 'Affichage des personnes (anonyme, initiales, prénom)', description: 'Mode d’affichage du podium et du classement individuel.', href: '/settings/gamification', page: 'Cyber League', group: 'Modules', permission: MANAGE },
];
