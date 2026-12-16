/**
 * Stable, business-level error codes. The frontend only ever sees these codes and their French message, never a raw
 * Microsoft error (AADSTS…, Graph 403…). Technical details stay in the server logs, without any secret.
 */
export type MicrosoftErrorCode =
  | 'NOT_CONFIGURED'
  | 'NOT_CONNECTED'
  | 'CONSENT_DENIED'
  | 'CONSENT_REQUIRED'
  | 'INVALID_STATE'
  | 'STATE_EXPIRED'
  | 'INVALID_TENANT'
  | 'TENANT_ALREADY_LINKED'
  | 'ALREADY_CONNECTED'
  | 'TENANT_UNAVAILABLE'
  | 'PERMISSION_DENIED'
  | 'RATE_LIMITED'
  | 'GRAPH_UNAVAILABLE'
  | 'TIMEOUT'
  | 'SYNC_IN_PROGRESS'
  | 'SYNC_FAILED'
  | 'INVALID_CURSOR'
  | 'NO_SELECTION'
  | 'TOO_MANY_SELECTED'
  | 'INVALID_INTERVAL'
  | 'CONNECTION_NOT_FOUND'
  | 'ADMIN_SIGN_IN_CANCELLED'
  | 'ADMIN_PROOF_FAILED'
  | 'NOT_TENANT_ADMIN'
  | 'ADMIN_PROOF_UNAVAILABLE';

export const MICROSOFT_ERROR_MESSAGES: Record<MicrosoftErrorCode, string> = {
  NOT_CONFIGURED: "L’intégration Microsoft 365 n’est pas activée sur ce serveur. Contactez le support Humely.",
  NOT_CONNECTED: 'Aucun annuaire Microsoft 365 n’est connecté à votre organisation.',
  CONSENT_DENIED: 'L’autorisation a été refusée. Un administrateur Microsoft doit accepter l’accès pour continuer.',
  CONSENT_REQUIRED: 'Un administrateur Microsoft doit autoriser Humely à lire l’annuaire de votre organisation, puis réessayer.',
  INVALID_STATE: 'Cette connexion a expiré ou a déjà été utilisée. Relancez la connexion Microsoft 365.',
  STATE_EXPIRED: 'La connexion a pris trop de temps. Relancez la connexion Microsoft 365.',
  INVALID_TENANT: 'L’identifiant de l’annuaire Microsoft reçu n’est pas valide.',
  TENANT_ALREADY_LINKED: 'Cet annuaire Microsoft 365 est déjà relié à une autre organisation Humely.',
  ALREADY_CONNECTED: 'Votre organisation est déjà reliée à un annuaire Microsoft 365. Déconnectez-le avant d’en relier un autre.',
  TENANT_UNAVAILABLE: 'L’annuaire Microsoft 365 est introuvable ou n’est plus disponible.',
  PERMISSION_DENIED: 'Nous n’avons pas l’autorisation de lire les utilisateurs de votre annuaire Microsoft 365. Un administrateur doit accorder l’accès.',
  RATE_LIMITED: 'Microsoft limite temporairement les demandes. La synchronisation reprendra automatiquement.',
  GRAPH_UNAVAILABLE: 'Microsoft 365 est momentanément indisponible. Réessayez dans quelques minutes.',
  TIMEOUT: 'Microsoft 365 n’a pas répondu à temps. Réessayez dans quelques minutes.',
  SYNC_IN_PROGRESS: 'Une synchronisation est déjà en cours pour cette organisation.',
  SYNC_FAILED: 'La synchronisation a échoué. Réessayez, ou contactez le support si le problème persiste.',
  INVALID_CURSOR: 'La liste demandée n’est plus valide. Rouvrez la liste des utilisateurs.',
  NO_SELECTION: 'Sélectionnez au moins un utilisateur à importer.',
  TOO_MANY_SELECTED: 'Vous ne pouvez importer que 500 utilisateurs à la fois. Importez-les en plusieurs fois.',
  INVALID_INTERVAL: 'Choisissez une fréquence de synchronisation proposée : toutes les heures, toutes les 6 heures ou une fois par jour.',
  CONNECTION_NOT_FOUND: 'Cet annuaire n’est pas connecté à votre organisation.',
  ADMIN_SIGN_IN_CANCELLED: 'La connexion d’administrateur a été annulée : rien n’a été connecté.',
  ADMIN_PROOF_FAILED: 'La connexion d’administrateur n’a pas pu être vérifiée pour cet annuaire. Connectez-vous avec un compte de ce tenant, puis relancez.',
  NOT_TENANT_ADMIN: 'Ce compte n’est pas administrateur général ni administrateur de rôle privilégié de cet annuaire : il ne peut pas le connecter.',
  ADMIN_PROOF_UNAVAILABLE: 'Humely n’a pas pu vérifier que vous administrez cet annuaire : accordez la permission RoleManagement.Read.Directory, puis relancez.',
};

export class MicrosoftIntegrationError extends Error {
  /** Screen to return to, when the error happens during the OAuth callback. */
  returnTo?: string;

  constructor(
    readonly code: MicrosoftErrorCode,
    readonly status: number,
    readonly requestId?: string,
  ) {
    super(MICROSOFT_ERROR_MESSAGES[code]);
    this.name = 'MicrosoftIntegrationError';
  }
}
