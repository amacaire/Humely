// Pure module (Jest-testable): is an open session (JWT) still allowed, given the account's revocation instant?

/**
 * A token issued (`iat`, in seconds) before `validAfter` was opened before the sign-in address was corrected or the password
 * reset: refused. Compared at the second — the precision of `iat` — so a token issued in the very second of the revocation (the
 * new one handed out right after a reset) is never refused by rounding.
 */
export function isSessionRevoked(issuedAtSeconds: number | undefined, validAfter: Date | null | undefined): boolean {
  if (!validAfter || typeof issuedAtSeconds !== 'number') return false;
  return issuedAtSeconds < Math.floor(validAfter.getTime() / 1000);
}
