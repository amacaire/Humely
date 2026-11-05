import { effectivePermissions, type Role } from './permissions';

/**
 * The pure decision core of `PermissionsGuard.canActivate`, split out so it can be unit-tested
 * under Jest — this project's installed `@nestjs/*` packages ship as pure ESM, which Jest's
 * CommonJS runner cannot `require()` (see employees.service.spec.ts), so anything importing
 * `@Injectable`/`CanActivate` is untestable here. The guard itself stays a thin wrapper: it fetches
 * `session` from the database (via `assertActiveSession`) and calls this function for the actual
 * allow/deny logic, which has no NestJS import and is therefore fully testable.
 */
export type PermissionSession = {
  role: Role | null;
  grants: string[];
  revokes: string[];
  isPlatformAdmin: boolean;
  /** Set only when the membership carries a named custom role (docs/audits/permissions-audit.md §J
   * action #16) — REPLACES `role`'s own default baseline, see effectivePermissions. */
  customRolePermissions?: string[];
};

export type PermissionDecision =
  | { allowed: true }
  | { allowed: false; missing: string[]; shouldLogDenial: boolean };

/**
 * Mirrors `PermissionsGuard.canActivate`'s logic exactly: the platform-admin bypass wins over
 * everything (including an empty/absent `required` list), then a route with no `@RequirePermissions`
 * passes unconditionally, then the caller's effective permissions must cover every required key.
 * `shouldLogDenial` is true only for the `administration.*` family — a routine denial on an ordinary
 * business permission is expected RBAC friction, not a privilege-escalation signal worth auditing
 * (docs/audits/permissions-audit.md §C SEC-8).
 */
export function decidePermissionAccess(required: string[] | undefined, session: PermissionSession): PermissionDecision {
  if (session.isPlatformAdmin) return { allowed: true };
  if (!required || required.length === 0) return { allowed: true };

  const effective = effectivePermissions(session.role!, session.grants, session.revokes, session.customRolePermissions);
  const missing = required.filter((key) => !effective.includes(key));
  if (missing.length === 0) return { allowed: true };

  return { allowed: false, missing, shouldLogDenial: missing.some((key) => key.startsWith('administration.')) };
}
