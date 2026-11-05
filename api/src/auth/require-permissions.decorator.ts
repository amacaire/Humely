import { SetMetadata } from '@nestjs/common';

export const PERMISSIONS_KEY = 'requiredPermissions';

/** Declares which permission keys (from auth/permissions.ts) an endpoint requires. Checked by
 * PermissionsGuard against the caller's freshly-loaded, effective permission set — never against
 * the JWT's claims, so a permission revoked mid-session takes effect on the very next request. */
export const RequirePermissions = (...permissions: string[]) => SetMetadata(PERMISSIONS_KEY, permissions);
