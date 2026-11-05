// Pure rules of the platform-administration session (Jest-testable, no framework import).
//
// The admin console is a separate surface: its routes (/api/v1/admin/*, PlatformAdminGuard) accept only a token issued by the
// dedicated admin sign-in (POST /api/v1/auth/admin/login), marked with the `adm` claim and short-lived. The everyday SaaS token
// of the very same account — 7 days, kept in the SaaS origin's storage — no longer opens them. The claim cannot be forged: it
// lives inside the signed JWT, and only AuthService.buildSession sets it, after the checks below.

/** The JWT claim that marks a platform-administration session. */
export const ADMIN_SESSION_CLAIM = 'adm';

const DEFAULT_ADMIN_SESSION_TTL = '4h';

/** Lifetime of an admin session: `ADMIN_SESSION_TTL` as minutes or hours ("30m", "4h", at most 12 h); anything else → 4 h. */
export function adminSessionTtl(value: string | undefined = process.env.ADMIN_SESSION_TTL): string {
  const match = /^(\d{1,3})(m|h)$/.exec((value ?? '').trim());
  if (!match) return DEFAULT_ADMIN_SESSION_TTL;
  const amount = Number(match[1]);
  const minutes = match[2] === 'h' ? amount * 60 : amount;
  return minutes >= 5 && minutes <= 12 * 60 ? `${amount}${match[2]}` : DEFAULT_ADMIN_SESSION_TTL;
}

/** `ADMIN_REQUIRE_MFA=true` (production): no admin session without a second factor. Off unless explicitly "true". */
export function adminRequiresMfa(value: string | undefined = process.env.ADMIN_REQUIRE_MFA): boolean {
  return (value ?? '').trim().toLowerCase() === 'true';
}

/** Whether a verified JWT payload is a platform-administration session. */
export function isAdminSession(payload: unknown): boolean {
  return typeof payload === 'object' && payload !== null && (payload as Record<string, unknown>)[ADMIN_SESSION_CLAIM] === true;
}

export type AdminLoginInput = {
  passwordOk: boolean;
  isActive: boolean;
  isPlatformAdmin: boolean;
  mfaEnabled: boolean;
  /** MFA required for this sign-in: ADMIN_REQUIRE_MFA, or the home organisation's own policy. */
  mfaRequired: boolean;
};

/**
 * DENIED: wrong password, inactive or not a platform admin — always the same generic answer to the caller (no account or role
 * enumeration). MFA_SETUP_REQUIRED: MFA is required but not enrolled — enrolment happens from the account's own settings, never
 * from the admin sign-in. MFA_REQUIRED: second step with the existing TOTP / backup-code flow. GRANTED: admin session.
 */
export type AdminLoginDecision = 'DENIED' | 'MFA_SETUP_REQUIRED' | 'MFA_REQUIRED' | 'GRANTED';

export function decideAdminLogin(input: AdminLoginInput): AdminLoginDecision {
  if (!input.passwordOk || !input.isActive || !input.isPlatformAdmin) return 'DENIED';
  if (input.mfaEnabled) return 'MFA_REQUIRED';
  if (input.mfaRequired) return 'MFA_SETUP_REQUIRED';
  return 'GRANTED';
}
