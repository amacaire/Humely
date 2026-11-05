/** Escapes plain text for safe interpolation into an HTML document (used for PLAINTEXT-mode
 * templates and by the block renderer). Deliberately dependency-free — unlike html-sanitizer.ts,
 * which pulls in `sanitize-html` (an ESM package Jest's CommonJS runner cannot import — see
 * api/README "Known limitations"), so anything that only needs text escaping can still be
 * unit-tested directly instead of only through the live HTTP smoke suite. */
export function escapeHtml(value: string): string {
  return value
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}
