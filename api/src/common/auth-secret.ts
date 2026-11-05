// The one root secret both JWT signing (app.module.ts's JwtModule) and secrets-at-rest encryption
// (crypto.ts's getKey, when SMTP_ENCRYPTION_KEY itself isn't set) derive from. Read and validated exactly
// once, eagerly, the first time this module is imported — which happens while app.module.ts's own
// module-level code runs, i.e. before Nest finishes building the module graph. A missing or too-short
// AUTH_SECRET therefore crashes the process immediately on boot, loudly, instead of silently signing every
// token — including a platform-admin one — with a string sitting in the source code. There is deliberately
// no fallback value here: a secret an attacker can read in the repository was never a secret.

export const MIN_AUTH_SECRET_LENGTH = 32;

/** Pure validation, directly unit-testable — the eager `AUTH_SECRET` export below is a thin, deliberately
 * side-effecting wrapper around this for real startup use (see this file's own top comment). */
export function validateAuthSecret(value: string | undefined): string {
  if (!value) {
    throw new Error(
      'AUTH_SECRET est manquant. Définissez une valeur aléatoire d’au moins 32 caractères avant de démarrer l’API ' +
        '(par exemple avec `openssl rand -base64 32`) — voir .env.example.',
    );
  }
  if (value.length < MIN_AUTH_SECRET_LENGTH) {
    throw new Error(
      `AUTH_SECRET est trop court (${value.length} caractères, ${MIN_AUTH_SECRET_LENGTH} minimum). ` +
        'Générez-en un nouveau avec `openssl rand -base64 32`.',
    );
  }
  return value;
}

export const AUTH_SECRET = validateAuthSecret(process.env.AUTH_SECRET);
