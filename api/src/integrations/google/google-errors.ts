/**
 * Stable, business-level error codes of the Google Workspace directory. The frontend only ever sees these codes and their French message,
 * never a raw Google error. Technical details stay in the server logs, without any token, secret or personal data.
 */
export type GoogleErrorCode =
  | 'NOT_CONFIGURED'
  | 'API_DISABLED'
  | 'CONSENT_DENIED'
  | 'SCOPE_MISSING'
  | 'INVALID_STATE'
  | 'STATE_EXPIRED'
  | 'INVALID_DOMAIN'
  | 'WORKSPACE_REQUIRED'
  | 'DOMAIN_MISMATCH'
  | 'CUSTOMER_ALREADY_LINKED'
  | 'ALREADY_CONNECTED'
  | 'PERMISSION_DENIED'
  | 'TOKEN_REVOKED'
  | 'RATE_LIMITED'
  | 'GOOGLE_UNAVAILABLE'
  | 'TIMEOUT'
  | 'INVALID_SEARCH'
  | 'SYNC_IN_PROGRESS'
  | 'SYNC_FAILED'
  | 'INVALID_CURSOR'
  | 'NO_SELECTION'
  | 'TOO_MANY_SELECTED'
  | 'INVALID_INTERVAL'
  | 'REAUTH_REQUIRED'
  | 'NOT_ALLOWED'
  | 'CONNECTION_NOT_FOUND';

export const GOOGLE_ERROR_MESSAGES: Record<GoogleErrorCode, string> = {
  NOT_CONFIGURED: 'L’intégration Google Workspace n’est pas activée sur ce serveur. Contactez le support Humely.',
  API_DISABLED: 'L’accès à l’annuaire Google n’est pas encore ouvert côté Humely. Contactez le support Humely.',
  CONSENT_DENIED: 'L’autorisation a été refusée. Un administrateur Google Workspace doit accepter l’accès pour continuer.',
  SCOPE_MISSING: 'L’accès à l’annuaire n’a pas été coché sur la page Google. Relancez la connexion et cochez « Afficher les utilisateurs de votre domaine ».',
  INVALID_STATE: 'Cette connexion a expiré ou a déjà été utilisée. Relancez la connexion Google Workspace.',
  STATE_EXPIRED: 'La connexion a pris trop de temps. Relancez la connexion Google Workspace.',
  INVALID_DOMAIN: 'Saisissez le domaine principal de votre Google Workspace, par exemple entreprise.fr.',
  WORKSPACE_REQUIRED: 'Ce compte Google n’appartient pas à un Google Workspace. Connectez-vous avec un compte administrateur de votre organisation.',
  DOMAIN_MISMATCH: 'Le compte utilisé n’appartient pas au domaine saisi. Connectez-vous avec un administrateur de ce domaine, ou vérifiez le domaine principal.',
  CUSTOMER_ALREADY_LINKED: 'Ce Google Workspace est déjà relié à une autre organisation Humely.',
  ALREADY_CONNECTED: 'Ce Google Workspace est déjà relié à votre organisation.',
  PERMISSION_DENIED: 'Ce compte ne peut pas lire les utilisateurs de l’annuaire. Reconnectez-vous avec un super administrateur, ou un administrateur ayant le droit de lire les utilisateurs.',
  TOKEN_REVOKED: 'L’autorisation donnée à Humely a été retirée ou a expiré dans Google Workspace. Reconnectez l’annuaire.',
  RATE_LIMITED: 'Google limite temporairement les demandes. La synchronisation reprendra automatiquement.',
  GOOGLE_UNAVAILABLE: 'Google Workspace est momentanément indisponible. Réessayez dans quelques minutes.',
  TIMEOUT: 'Google Workspace n’a pas répondu à temps. Réessayez dans quelques minutes.',
  INVALID_SEARCH: 'Cette recherche n’est pas comprise par Google. Essayez un nom, un prénom ou le début d’une adresse.',
  SYNC_IN_PROGRESS: 'Une synchronisation est déjà en cours pour cet annuaire.',
  SYNC_FAILED: 'La synchronisation a échoué. Réessayez, ou contactez le support si le problème persiste.',
  INVALID_CURSOR: 'La liste demandée n’est plus valide. Rouvrez la liste des utilisateurs.',
  NO_SELECTION: 'Sélectionnez au moins un utilisateur à importer.',
  TOO_MANY_SELECTED: 'Vous ne pouvez importer que 500 utilisateurs à la fois. Importez-les en plusieurs fois.',
  INVALID_INTERVAL: 'Choisissez une fréquence de synchronisation proposée : toutes les heures, toutes les 6 heures ou une fois par jour.',
  REAUTH_REQUIRED: 'L’autorisation Google de cet annuaire doit être renouvelée. Cliquez sur « Reconnecter ».',
  NOT_ALLOWED: 'Votre compte Humely n’a plus le droit de gérer les intégrations de cette organisation.',
  CONNECTION_NOT_FOUND: 'Cet annuaire n’est pas connecté à votre organisation.',
};

export class GoogleIntegrationError extends Error {
  /** Screen to return to, when the error happens during the OAuth callback. */
  returnTo?: string;

  constructor(
    readonly code: GoogleErrorCode,
    readonly status: number,
  ) {
    super(GOOGLE_ERROR_MESSAGES[code]);
    this.name = 'GoogleIntegrationError';
  }
}
