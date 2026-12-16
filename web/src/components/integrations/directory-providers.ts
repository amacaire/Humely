// The two directories a customer can import people from, described once. Every directory screen (integration card, connection dialog, picker,
// import button, quick start) reads this table instead of hard-coding Microsoft: same journey, same statuses, same messages — only what is
// really different (wording, the identifier typed, what is read) lives here. Google Workspace is a DIRECTORY import only, never a sign-in.
// Texts are marked with tx() and translated where they are displayed (t(info.reads)…); directoryMessage() translates its own result.

import { tr, tx } from '../../lib/i18n';

export type DirectoryProvider = 'microsoft' | 'google';

export type DirectoryConnection = {
  id: string;
  tenantId: string;
  tenantName: string | null;
  /** Absent in older call sites: Microsoft. */
  provider?: DirectoryProvider;
};

export type DirectoryProviderInfo = {
  key: DirectoryProvider;
  /** Product name, as the customer knows it. */
  label: string;
  /** Short eyebrow on the integration card. */
  eyebrow: string;
  apiBase: string;
  statusKey: readonly unknown[];
  pickerKey: string;
  jobKey: string;
  fallbackName: string;
  /** URL parameters the OAuth callback lands with. */
  successParam: string;
  errorParam: string;
  /** What Humely reads and never reads in this directory (shown before connecting and in the picker). */
  reads: string;
  neverReads: string;
  /** Messages for the stable error codes of the API. */
  messages: Record<string, string>;
};

const COMMON_MESSAGES: Record<string, string> = {
  INVALID_STATE: tx('Cette connexion a expiré ou a déjà été utilisée. Relancez la connexion.'),
  STATE_EXPIRED: tx('La connexion a pris trop de temps. Relancez la connexion.'),
  SYNC_FAILED: tx('La synchronisation a échoué. Réessayez, ou contactez le support si le problème persiste.'),
  SYNC_IN_PROGRESS: tx('Une synchronisation est déjà en cours pour cet annuaire.'),
  CONNECTION_NOT_FOUND: tx('Cet annuaire n’est pas connecté à votre organisation.'),
};

export const DIRECTORY_PROVIDERS: Record<DirectoryProvider, DirectoryProviderInfo> = {
  microsoft: {
    key: 'microsoft',
    label: 'Microsoft 365',
    eyebrow: tx('Microsoft 365 · Entra ID'),
    apiBase: '/integrations/microsoft',
    statusKey: ['microsoft-integration'],
    pickerKey: 'microsoft-picker',
    jobKey: 'microsoft-job',
    fallbackName: tx('Annuaire Microsoft 365'),
    successParam: 'microsoft',
    errorParam: 'microsoft_error',
    reads: tx('Nom, adresse e-mail, fonction et état du compte.'),
    neverReads: tx('Jamais e-mails, fichiers, messages, calendriers ni Teams.'),
    messages: {
      ...COMMON_MESSAGES,
      NOT_CONFIGURED: tx('L’intégration Microsoft 365 n’est pas activée sur ce serveur.'),
      CONSENT_DENIED: tx('L’autorisation a été refusée. Un administrateur Microsoft doit accepter l’accès.'),
      CONSENT_REQUIRED: tx('Un administrateur Microsoft doit autoriser Humely à lire l’annuaire, puis réessayer.'),
      TENANT_ALREADY_LINKED: tx('Cet annuaire est déjà relié à une autre organisation Humely.'),
      ALREADY_CONNECTED: tx('Cet annuaire est déjà relié à votre organisation.'),
      PERMISSION_DENIED: tx('Nous n’avons pas l’autorisation de lire les utilisateurs de votre annuaire.'),
      RATE_LIMITED: tx('Microsoft limite temporairement les demandes. Réessayez dans quelques minutes.'),
      GRAPH_UNAVAILABLE: tx('Microsoft 365 est momentanément indisponible. Réessayez dans quelques minutes.'),
      TIMEOUT: tx('Microsoft 365 n’a pas répondu à temps. Réessayez dans quelques minutes.'),
      INVALID_TENANT: tx('Microsoft a répondu pour un autre annuaire que celui saisi. Vérifiez l’identifiant, puis relancez la connexion.'),
      TENANT_UNAVAILABLE: tx('Cet annuaire Microsoft 365 est introuvable ou n’est plus disponible. Vérifiez l’identifiant saisi.'),
      ADMIN_SIGN_IN_CANCELLED: tx('La connexion d’administrateur a été annulée : rien n’a été connecté.'),
      ADMIN_PROOF_FAILED: tx('La connexion d’administrateur n’a pas pu être vérifiée pour cet annuaire. Connectez-vous avec un compte de ce tenant, puis relancez.'),
      NOT_TENANT_ADMIN: tx('Ce compte n’est pas administrateur général ni administrateur de rôle privilégié de cet annuaire : il ne peut pas le relier à Humely.'),
      ADMIN_PROOF_UNAVAILABLE: tx('Humely n’a pas pu vérifier que vous administrez cet annuaire : accordez la permission RoleManagement.Read.Directory, puis relancez.'),
    },
  },
  google: {
    key: 'google',
    label: 'Google Workspace',
    eyebrow: tx('Google Workspace · Annuaire'),
    apiBase: '/integrations/google-workspace',
    statusKey: ['google-workspace-integration'],
    pickerKey: 'google-workspace-picker',
    jobKey: 'google-workspace-job',
    fallbackName: tx('Annuaire Google Workspace'),
    successParam: 'google',
    errorParam: 'google_error',
    reads: tx('Nom, adresse e-mail, fonction, service, unité organisationnelle et état du compte.'),
    neverReads: tx('Jamais Gmail, Drive, Agenda, Chat ni mots de passe. Lecture seule.'),
    messages: {
      ...COMMON_MESSAGES,
      NOT_CONFIGURED: tx('L’intégration Google Workspace n’est pas activée sur ce serveur.'),
      API_DISABLED: tx('L’accès à l’annuaire Google n’est pas encore ouvert côté Humely. Contactez le support.'),
      CONSENT_DENIED: tx('L’autorisation a été refusée. Un administrateur Google Workspace doit accepter l’accès.'),
      SCOPE_MISSING: tx('L’accès à l’annuaire n’a pas été coché sur la page Google. Relancez la connexion et laissez cette case cochée.'),
      INVALID_DOMAIN: tx('Saisissez le domaine principal de votre Google Workspace, par exemple entreprise.fr.'),
      WORKSPACE_REQUIRED: tx('Ce compte Google n’appartient pas à un Google Workspace. Connectez-vous avec un compte administrateur de votre organisation.'),
      DOMAIN_MISMATCH: tx('Le compte utilisé n’appartient pas au domaine saisi. Connectez-vous avec un administrateur de ce domaine.'),
      CUSTOMER_ALREADY_LINKED: tx('Ce Google Workspace est déjà relié à une autre organisation Humely.'),
      ALREADY_CONNECTED: tx('Ce Google Workspace est déjà relié à votre organisation.'),
      PERMISSION_DENIED: tx('Ce compte ne peut pas lire les utilisateurs de l’annuaire. Reconnectez-vous avec un super administrateur.'),
      TOKEN_REVOKED: tx('L’autorisation donnée à Humely a été retirée dans Google Workspace. Reconnectez l’annuaire.'),
      REAUTH_REQUIRED: tx('L’autorisation Google de cet annuaire doit être renouvelée : cliquez sur « Reconnecter ».'),
      NOT_ALLOWED: tx('Votre compte Humely n’a plus le droit de gérer les intégrations.'),
      RATE_LIMITED: tx('Google limite temporairement les demandes. Réessayez dans quelques minutes.'),
      GOOGLE_UNAVAILABLE: tx('Google Workspace est momentanément indisponible. Réessayez dans quelques minutes.'),
      TIMEOUT: tx('Google Workspace n’a pas répondu à temps. Réessayez dans quelques minutes.'),
      INVALID_SEARCH: tx('Cette recherche n’est pas comprise par Google. Essayez un nom ou le début d’une adresse.'),
    },
  },
};

export const providerOf = (connection: DirectoryConnection | undefined | null): DirectoryProvider => connection?.provider ?? 'microsoft';

export function directoryMessage(provider: DirectoryProvider, code: string | null | undefined): string {
  const messages = DIRECTORY_PROVIDERS[provider].messages;
  return tr((code && messages[code]) || messages.SYNC_FAILED);
}

/** The message of a failed CONNECTION (the return from the provider). An unknown code gets a connection wording, never the synchronisation one. */
export function connectMessage(provider: DirectoryProvider, code: string | null | undefined): string {
  const messages = DIRECTORY_PROVIDERS[provider].messages;
  return tr((code && messages[code]) || tx('La connexion n’a pas abouti. Réessayez, ou consultez le centre d’aide si le problème persiste.'));
}
