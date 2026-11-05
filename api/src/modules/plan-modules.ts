import { PRODUCT_MODULES, type ProductModule } from './product-modules-list';
import type { PlanId } from '../billing/pricing';

/** Which product modules a subscription plan grants — the first time this codebase connects "which
 * plan" to "which module" at all. Before this, module access had exactly two gates (see
 * modules.service.ts#assertEnabled's own doc comment): a manual staff lock, and a subscription
 * active/trialing check that never looked at WHICH plan, only whether one was active. Only the
 * standalone 'academie' plan restricts anything; every full-bundle plan grants them all. */
export const PLAN_MODULES: Record<PlanId, readonly ProductModule[]> = {
  essentiel: PRODUCT_MODULES,
  pro: PRODUCT_MODULES,
  academie: ['TRAINING'],
};

/** `plan` is `organizations.subscriptionPlan` — null for every organization that has never completed
 * a real Stripe checkout (every brand-new signup, for the whole length of its trial), or a stale
 * value that no longer matches a known plan id (a plan renamed/removed since, or a hand-edited Stripe
 * metadata field — see billing.service.ts's own note that nothing validates this column at write
 * time). Both cases grant every module, matching the behavior that already existed before this
 * mapping: a trialing prospect was never restricted by plan, and an unrecognized plan id is treated
 * as "not enough information to lock on," never as an implicit deny. */
export function modulesGrantedByPlan(plan: string | null): readonly ProductModule[] {
  if (plan === null) return PRODUCT_MODULES;
  return PLAN_MODULES[plan as PlanId] ?? PRODUCT_MODULES;
}
