// What the administrator authorises, said once per directory and shown before they click (DirectoryTrustPanel). Every line here is checked against the
// code: the fields read are the `$select` of microsoft-user.mapper.ts and the `fields` of google-user.mapper.ts, the permissions are the ones the server
// really asks for (microsoft.config.ts, google.config.ts), the revocation is what the services really do (microsoft disconnect() only stops Humely's reads;
// google disconnect() also revokes the token at Google). Texts are marked with tx() and translated where displayed.

import { Briefcase, Building2, Calendar, FolderOpen, HardDrive, Mail, MessageSquare, MessagesSquare, UserCheck, UserRound, Users, UsersRound, type LucideIcon } from 'lucide-react';
import { tx } from '../../lib/i18n';
import type { DirectoryProvider } from './directory-providers';

export type TrustItem = { icon: LucideIcon; label: string };

export type DirectoryTrust = {
  reads: TrustItem[];
  neverReads: TrustItem[];
  security: string[];
  /** How to take the access back, and what stays in Humely. */
  revoke: string[];
  /** The permission(s) really requested, in plain words first, then the technical name. */
  permissions: { plain: string; technical: string }[];
  permissionsNote: string;
};

export const DIRECTORY_TRUST: Record<DirectoryProvider, DirectoryTrust> = {
  microsoft: {
    reads: [
      { icon: UserRound, label: tx('Nom et prénom') },
      { icon: Mail, label: tx('Adresse e-mail professionnelle') },
      { icon: Briefcase, label: tx('Fonction') },
      { icon: Building2, label: tx('Service et entreprise') },
      { icon: UserCheck, label: tx('État du compte (actif ou désactivé)') },
    ],
    neverReads: [
      { icon: Mail, label: tx('E-mails') },
      { icon: FolderOpen, label: tx('Fichiers') },
      { icon: MessageSquare, label: tx('Messages') },
      { icon: Calendar, label: tx('Calendriers') },
      { icon: Users, label: tx('Teams') },
    ],
    security: [
      tx('Aucun mot de passe : vous vous identifiez chez Microsoft, jamais dans Humely.'),
      tx('Lecture seule : Humely ne peut rien modifier dans votre annuaire.'),
      tx('Les clés techniques de Humely restent sur nos serveurs, jamais dans votre navigateur.'),
    ],
    revoke: [
      tx('« Déconnecter », dans Organisation → Intégrations, arrête immédiatement toute lecture par Humely.'),
      tx('Pour retirer aussi l’autorisation chez Microsoft : dans Entra, Applications d’entreprise, ouvrez l’application Humely puis supprimez-la.'),
      tx('Les collaborateurs déjà importés restent dans Humely.'),
    ],
    permissions: [
      { plain: tx('Lire les utilisateurs de l’annuaire'), technical: 'User.Read.All' },
      { plain: tx('Lire le nom de l’organisation'), technical: 'Organization.Read.All' },
      { plain: tx('Vérifier que la personne qui connecte l’annuaire en est administrateur'), technical: 'RoleManagement.Read.Directory' },
    ],
    permissionsNote: tx('Microsoft ne propose pas de permission limitée à certains champs : Humely ne demande et n’enregistre que ceux listés ci-dessus. Après l’autorisation, l’administrateur se connecte une fois à l’annuaire pour prouver qu’il l’administre.'),
  },
  google: {
    reads: [
      { icon: UserRound, label: tx('Nom et prénom') },
      { icon: Mail, label: tx('Adresse e-mail professionnelle') },
      { icon: Briefcase, label: tx('Fonction') },
      { icon: Building2, label: tx('Service, entreprise et unité organisationnelle') },
      { icon: UserCheck, label: tx('État du compte (actif, suspendu ou archivé)') },
    ],
    neverReads: [
      { icon: Mail, label: tx('Gmail') },
      { icon: HardDrive, label: tx('Drive') },
      { icon: Calendar, label: tx('Agenda') },
      { icon: MessagesSquare, label: tx('Chat') },
      { icon: UsersRound, label: tx('Groupes') },
    ],
    security: [
      tx('Aucun mot de passe : vous vous identifiez chez Google, jamais dans Humely.'),
      tx('Lecture seule : Humely ne peut rien modifier dans votre annuaire.'),
      tx('L’autorisation est conservée chiffrée sur nos serveurs, jamais dans votre navigateur.'),
    ],
    revoke: [
      tx('« Déconnecter », dans Organisation → Intégrations, arrête toute lecture et retire l’autorisation chez Google.'),
      tx('Vous pouvez aussi la retirer dans la console d’administration Google : Sécurité, Accès et contrôle des données, Contrôles des API, Accès des applications tierces.'),
      tx('Les collaborateurs déjà importés restent dans Humely.'),
    ],
    permissions: [
      { plain: tx('Afficher les utilisateurs de votre domaine, en lecture seule'), technical: 'admin.directory.user.readonly' },
      { plain: tx('Savoir quel administrateur autorise et quel domaine est concerné'), technical: 'openid, email' },
    ],
    permissionsNote: tx('Google ne limite pas cette permission à certains champs : Humely ne demande et n’enregistre que ceux listés ci-dessus.'),
  },
};
