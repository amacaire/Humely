// Pure (no Nest import) so it can be unit-tested and shared.
/** Maps a raw SMTP/nodemailer error to a message safe to show a user — never the raw exception
 * text, which can include internal hostnames, banner strings, or other operational detail. The
 * raw error is still logged server-side (Logger.warn) and kept in `smtp_configs.last_test_error`
 * for the organization's own admins to diagnose, but never surfaced verbatim to the API response. */
export function friendlySmtpError(error: unknown): string {
  const code = (error as { code?: string })?.code;
  switch (code) {
    case 'EAUTH':
      return "Authentification refusée par le serveur SMTP. Vérifiez le nom d'utilisateur et le mot de passe.";
    case 'ECONNREFUSED':
      return 'Connexion refusée par le serveur SMTP. Vérifiez l’hôte et le port.';
    case 'ENOTFOUND':
      return "Impossible de résoudre l'hôte SMTP. Vérifiez le nom d'hôte.";
    case 'ETIMEDOUT':
    case 'ESOCKET':
      return 'Le serveur SMTP n’a pas répondu à temps. Vérifiez l’hôte, le port et le chiffrement.';
    case 'ECONNECTION':
      return 'Connexion interrompue avec le serveur SMTP.';
    case 'SMTP_HOST_REFUSED':
      return 'Cet hôte SMTP désigne un réseau interne : utilisez l’adresse publique de votre serveur d’envoi.';
    default:
      return 'Connexion au serveur SMTP impossible. Vérifiez vos paramètres.';
  }
}
