import { SetMetadata } from '@nestjs/common';

export const PERMISSIONS_KEY = 'requiredPermissions';

/** Declares which permission keys (from auth/permissions.ts) an endpoint requires. Checked by
 * PermissionsGuard against the caller's freshly-loaded, effective permission set — never against
 * the JWT's claims, so a permission revoked mid-session takes effect on the very next request. */
export const RequirePermissions = (...permissions: string[]) => SetMetadata(PERMISSIONS_KEY, permissions);

export const PERMISSION_EXEMPT_KEY = 'permissionExemption';
export type PermissionExemption = 'ANY_MEMBER' | 'IN_HANDLER';

/**
 * A route under PermissionsGuard that needs no business permission on purpose: it reads what every member of the organisation may read
 * (their own profile, the organisation's name, what the offer includes) or acts on the caller's own account. Saying so is mandatory: since
 * the guard denies by default, a route with neither @RequirePermissions nor one of these markers answers 403 to everyone but platform staff.
 * `reason` is documentation only — it is what a reviewer reads to decide whether "any member" is really right.
 */
export const AnyMember = (reason: string) => SetMetadata(PERMISSION_EXEMPT_KEY, { kind: 'ANY_MEMBER' as PermissionExemption, reason });

/**
 * A route whose authority cannot be one fixed key: the handler decides from the caller's effective permissions AND the target (for example
 * "edit your own template, or any template of the organisation" — templates.edit_own / templates.edit_org). The handler MUST call
 * loadEffectivePermissions and refuse; this marker only records that the check lives there, so the guard does not mistake it for an omission.
 */
export const AuthorizedInHandler = (reason: string) => SetMetadata(PERMISSION_EXEMPT_KEY, { kind: 'IN_HANDLER' as PermissionExemption, reason });
