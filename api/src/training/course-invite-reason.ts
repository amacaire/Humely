import { friendlySmtpError } from '../smtp/smtp-errors';

/** A short, human reason for a failed delivery — never the raw SMTP dialog, a stack trace or anything that could hold a credential. */
export function inviteFailureReason(cause: unknown): string {
  const { code, responseCode } = cause as { code?: string; responseCode?: number };
  if (code === 'EENVELOPE') return 'Adresse refusée par le serveur d’envoi.';
  if (code === 'EMESSAGE' || (!code && typeof responseCode === 'number' && responseCode >= 500)) return 'Message refusé par le serveur d’envoi.';
  return friendlySmtpError(cause);
}
