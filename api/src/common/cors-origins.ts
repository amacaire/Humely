// Pure (Jest-testable): which browser origins the API answers. `CORS_ORIGINS` (comma-separated, e.g. the SaaS and the admin
// console origins in production) restricts it; unset, the API keeps answering any origin as before — authentication is a Bearer
// header, never a cookie, so a foreign page gains no ambient credential either way, but production should still list its own.

/** The allowed origins, or `true` (any origin) when `CORS_ORIGINS` is not set. Entries are normalised to their origin. */
export function corsOrigins(value: string | undefined = process.env.CORS_ORIGINS): string[] | true {
  const list = (value ?? '').split(',').map((entry) => entry.trim()).filter(Boolean).map((entry) => {
    try {
      return new URL(entry).origin;
    } catch {
      throw new Error(`CORS_ORIGINS contient une origine invalide : « ${entry} » (attendu : https://exemple.fr).`);
    }
  });
  return list.length > 0 ? [...new Set(list)] : true;
}
