// Pure module (Jest-testable, zero Nest import): which commercial FEATURES a plan includes, inside modules it already grants.
// Same conventions as modules/plan-modules.ts: no plan yet (trial, before any checkout) or an unknown plan id never restricts.
import type { PlanId } from './pricing';

/** LEAGUE = the Cyber League competition — podium, monthly ranking, "Employé Cyber du Mois", palmarès, team ranking.
 * XP, levels, badges and challenges are NOT part of it: every plan includes them ("Gamification : XP, badges et défis"). */
export type PlanFeature = 'LEAGUE';

export const PLAN_FEATURES: Record<PlanId, readonly PlanFeature[]> = {
  essentiel: [],
  pro: ['LEAGUE'],
  academie: [],
};

export function planIncludes(plan: string | null | undefined, feature: PlanFeature): boolean {
  if (!plan) return true;
  const features = PLAN_FEATURES[plan as PlanId];
  return features ? features.includes(feature) : true;
}
