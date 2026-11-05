// Pure (Jest-testable): the read-only space a reseller can share with the executive of a client — a public link, no account, aggregates only.

export const SHARE_DEFAULT_DAYS = 30;
export const SHARE_MAX_DAYS = 180;
export const MAX_SHARES_PER_CLIENT = 10;

export const clampShareDays = (value: unknown): number => (typeof value === 'number' && Number.isInteger(value) ? Math.min(SHARE_MAX_DAYS, Math.max(1, value)) : SHARE_DEFAULT_DAYS);
export const shareExpiry = (days: number, from: Date = new Date()): Date => new Date(from.getTime() + days * 86_400_000);

export type ShareState = 'ACTIVE' | 'EXPIRED' | 'REVOKED';
export function shareState(share: { expiresAt: Date; revokedAt: Date | null }, now: Date = new Date()): ShareState {
  if (share.revokedAt) return 'REVOKED';
  return share.expiresAt.getTime() <= now.getTime() ? 'EXPIRED' : 'ACTIVE';
}

/** A label for the link ("Dirigeante — comité de novembre"): plain text, one line, short. */
// eslint-disable-next-line no-control-regex
export const cleanShareLabel = (input: unknown): string => (typeof input === 'string' ? input.replace(/[\u0000-\u001f\u007f]/g, ' ').replace(/\s+/g, ' ').trim().slice(0, 120) : '');

/** One answer for every way a link can be unusable (unknown, expired, revoked): it never says which. */
export const SHARE_UNAVAILABLE = 'Ce lien n’est plus valable : il a expiré ou a été retiré. Demandez-en un nouveau à votre prestataire.';
