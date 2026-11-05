import { ForbiddenException } from '@nestjs/common';
import { loadEffectivePermissions } from '../auth/permissions.guard';
import { DatabaseService } from '../db/database.service';
import type { AuthenticatedUser } from '../tenant/tenant.service';

/**
 * Every AI tool handler that reads or touches privileged data must call this itself. A tool call runs
 * inside the assistant's own request handling, never through the HTTP route a human would hit — so
 * none of the usual guards (PermissionsGuard, ModuleGuard) ever see it, and a service method trusted
 * to have already passed one would silently skip the check entirely. This is the same check
 * PermissionsGuard performs (platform-admin bypass included), just reachable from inside a tool.
 * Returns the caller's full effective permission set (or null for a platform admin, meaning
 * "everything") so a handler needing a second, finer-grained check (e.g. `risk.individual.view` on
 * top of `risk.view`) doesn't have to look it up twice.
 */
export async function requirePermission(database: DatabaseService, authUser: AuthenticatedUser, organizationId: string, permission: string): Promise<string[] | null> {
  if (authUser.isPlatformAdmin) return null;
  const permissions = await loadEffectivePermissions(database, authUser.sub, organizationId);
  if (!permissions.includes(permission)) {
    throw new ForbiddenException('Vous n’avez pas les droits nécessaires pour cette action.');
  }
  return permissions;
}

/** Secondary check against an already-loaded permission set (or `null` = platform admin = everything). */
export function hasPermission(permissions: string[] | null, permission: string): boolean {
  return permissions === null || permissions.includes(permission);
}
