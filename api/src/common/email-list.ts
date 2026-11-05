// Pure module (Jest-testable): shared validation for any "list of e-mail recipients" field coming from client input —
// used by the organization-wide report settings (reports/report-settings.ts) and by a campaign's own
// reportRecipients (campaigns/dto.ts), so both are held to the exact same rule and can never silently diverge.

const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
const DEFAULT_MAX = 20;

/** Validates, trims, lowercases, deduplicates (case-insensitively) and caps a list of e-mail addresses. Never throws:
 * an invalid entry is simply dropped rather than failing the whole list — the same "no full-request failure over one
 * bad field" choice as every other settings sanitizer in this codebase. */
export function sanitizeEmailList(raw: unknown, max = DEFAULT_MAX): string[] {
  if (!Array.isArray(raw)) return [];
  const seen = new Set<string>();
  for (const entry of raw) {
    if (typeof entry !== 'string') continue;
    const email = entry.trim().toLowerCase();
    if (email.length > 0 && email.length <= 254 && EMAIL_RE.test(email)) seen.add(email);
    if (seen.size >= max) break;
  }
  return [...seen];
}
