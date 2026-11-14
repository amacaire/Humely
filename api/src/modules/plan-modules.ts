import { PLAN_ENTITLEMENTS, PLAN_IDS, PRODUCT_MODULES, type PlanId, type ProductModule } from '../commercial/catalog';

/** Which product modules a plan grants — now a read of the commercial catalogue (commercial/catalog.ts), the single source of truth.
 * Kept as a named export for the callers and specs that only need the plan→modules question without an organisation. For an actual
 * organisation, ask EntitlementsService (it also knows the trial, the partner or contract billing and the grants). */
export const PLAN_MODULES = Object.fromEntries(PLAN_IDS.map((p) => [p, PLAN_ENTITLEMENTS[p].modules])) as Record<PlanId, readonly ProductModule[]>;

/** `plan` is `organizations.subscriptionPlan`. Null (never checked out: the whole trial) or an unrecognised value grants every module: not enough
 * information to lock on is never an implicit deny. */
export function modulesGrantedByPlan(plan: string | null): readonly ProductModule[] {
  if (plan === null) return PRODUCT_MODULES;
  return PLAN_MODULES[plan as PlanId] ?? PRODUCT_MODULES;
}
