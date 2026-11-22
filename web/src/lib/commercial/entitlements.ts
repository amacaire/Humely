/* eslint-disable */
// GENERATED FILE — DO NOT EDIT. Copy of api/src/commercial/entitlements.ts, written by api/scripts/sync-commercial.mjs.
// Change the API file, then run `npm --prefix api run commercial:sync`. A Jest test fails when this copy is stale.
// Pure entitlement resolver: from an organisation's commercial state (plan, subscription, trial, billing mode, grants) to what it may use RIGHT NOW.
// One function, one source of truth (catalog.ts): no `if (plan === 'pro')` anywhere else. The server enforces what this returns; the interface only
// reflects it. Grants are the traceable exceptions (a beta, a contract, a temporary extra); each carries a reason, an author and an end date.
import {
  BETA_MODULES, COMMERCIAL_RULES, CONTRACT_QUOTAS, FEATURE_KEYS, PLAN_ENTITLEMENTS, PLAN_IDS, PRODUCT_MODULES, QUOTA_PERIODS, TRIAL_ENTITLEMENTS,
  type Feature, type PlanId, type ProductModule, type QuotaKey, type QuotaLimits,
} from './catalog';

export type BillingMode = 'DIRECT' | 'PARTNER' | 'CONTRACT';
export const BILLING_MODES: readonly BillingMode[] = ['DIRECT', 'PARTNER', 'CONTRACT'];

export type CommercialState = {
  /** `organizations.subscription_plan` (written by the Stripe webhook, or by staff for a contract). */
  plan: string | null;
  subscriptionStatus: string | null;
  trialEndsAt: Date | null;
  currentPeriodEnd: Date | null;
  cancelAtPeriodEnd: boolean;
  pastDueSince: Date | null;
  /** The headcount paid for (Stripe metadata), null when unknown. */
  subscriptionEmployees: number | null;
  billingMode: BillingMode;
  /** The plan a partner assigned to a client it bills (billing_mode = PARTNER), and the cap it set. */
  partnerPlan: string | null;
  partnerSeatCap: number | null;
  /** organisations.status: ACTIVE / SUSPENDED / ARCHIVED. */
  orgStatus: string;
};

export type GrantKind = 'MODULE' | 'FEATURE' | 'LIMIT' | 'QUOTA';
export type GrantSource = 'ADMIN' | 'CONTRACT' | 'BETA' | 'PARTNER' | 'TRIAL';
export type Grant = {
  id: string;
  kind: GrantKind;
  /** MODULE: a ProductModule. FEATURE: a Feature. LIMIT: 'seats'. QUOTA: '<quota>.<PERIOD>', e.g. 'ai.requests.MONTH'. */
  key: string;
  /** MODULE / FEATURE: true. LIMIT / QUOTA: a number (null = unlimited). */
  value: boolean | number | null;
  source: GrantSource;
  reason: string;
  startsAt: Date;
  expiresAt: Date | null;
  revokedAt: Date | null;
};

export type Phase = 'LEGACY' | 'TRIAL' | 'SUBSCRIBED' | 'GRACE' | 'PARTNER_MANAGED' | 'CONTRACT' | 'READ_ONLY' | 'EXPIRED';

export type Resolved = {
  phase: Phase;
  /** May the product be used at all (the single yes/no every module gate reads). */
  hasAccess: boolean;
  /** Consultation only: the trial is over without a subscription, the data can be read and exported but nothing can be created, launched or sent (`hasAccess` is true so reads work). */
  readOnly: boolean;
  readOnlyEndsAt: Date | null;
  /** The plan whose catalogue entry applies, or null for trial / legacy (whole product) and for an expired organisation. */
  effectivePlan: PlanId | null;
  modules: ProductModule[];
  features: Feature[];
  /** Why each module / feature is open: 'plan', 'trial', or 'grant:<id>'. */
  sources: Record<string, string>;
  /** The most people that may be billable at once (null = no cap). */
  seatLimit: number | null;
  quotas: Record<QuotaKey, QuotaLimits>;
  trialEndsAt: Date | null;
  trialDaysLeft: number | null;
  graceEndsAt: Date | null;
  cancelAtPeriodEnd: boolean;
  currentPeriodEnd: Date | null;
  betaModules: ProductModule[];
};

const DAY_MS = 24 * 60 * 60 * 1000;
const isPlanId = (value: unknown): value is PlanId => typeof value === 'string' && (PLAN_IDS as readonly string[]).includes(value);

export function grantIsActive(g: Grant, now: Date): boolean {
  return g.revokedAt === null && g.startsAt.getTime() <= now.getTime() && (g.expiresAt === null || g.expiresAt.getTime() > now.getTime());
}

/** The commercial phase and whether access is open. With `paymentGraceDays` = 0 this is exactly the rule the product had before (subscription-access.ts). */
export function resolvePhase(state: CommercialState, now: Date, graceDays: number = COMMERCIAL_RULES.paymentGraceDays, readOnlyDays: number = COMMERCIAL_RULES.readOnlyDaysAfterTrial): { phase: Phase; hasAccess: boolean; graceEndsAt: Date | null; readOnlyEndsAt: Date | null } {
  const status = state.subscriptionStatus;
  if (state.billingMode === 'CONTRACT' && isPlanId(state.plan)) {
    const open = state.currentPeriodEnd === null || state.currentPeriodEnd.getTime() > now.getTime();
    return { phase: open ? 'CONTRACT' : 'EXPIRED', hasAccess: open, graceEndsAt: null, readOnlyEndsAt: null };
  }
  if (state.billingMode === 'PARTNER' && isPlanId(state.partnerPlan)) return { phase: 'PARTNER_MANAGED', hasAccess: true, graceEndsAt: null, readOnlyEndsAt: null };
  if (status === 'active' || status === 'trialing') return { phase: 'SUBSCRIBED', hasAccess: true, graceEndsAt: null, readOnlyEndsAt: null };
  // The grace runs from the recorded start of the failure. Without one (it is always written with the status), there is no grace: starting the clock at "now" on every read would never end it.
  if (status === 'past_due' && graceDays > 0 && state.pastDueSince) {
    const since = state.pastDueSince;
    const graceEndsAt = new Date(since.getTime() + graceDays * DAY_MS);
    if (graceEndsAt.getTime() > now.getTime()) return { phase: 'GRACE', hasAccess: true, graceEndsAt, readOnlyEndsAt: null };
  }
  // No paid state: the trial rule. A null end date is the grandfathered case (organisations that predate the trial), never auto-expired.
  if (state.trialEndsAt === null) return { phase: 'LEGACY', hasAccess: true, graceEndsAt: null, readOnlyEndsAt: null };
  if (state.trialEndsAt.getTime() > now.getTime()) return { phase: 'TRIAL', hasAccess: true, graceEndsAt: null, readOnlyEndsAt: null };
  // Ended without a paid state. The data stays consultable for `readOnlyDays` from the moment access was lost: the end of the trial, the end of the paid period of a
  // subscription that ended (never later than now: a subscription cancelled at once lost access now), or the end of the payment grace of an unpaid one.
  let lostAt = state.trialEndsAt.getTime();
  if (state.plan && status === 'past_due' && state.pastDueSince) lostAt = Math.max(lostAt, state.pastDueSince.getTime() + Math.max(0, graceDays) * DAY_MS);
  else if (state.plan && state.currentPeriodEnd) lostAt = Math.max(lostAt, Math.min(state.currentPeriodEnd.getTime(), now.getTime()));
  const endedAt = lostAt;
  const readOnlyEndsAt = new Date(endedAt + readOnlyDays * DAY_MS);
  if (readOnlyDays > 0 && readOnlyEndsAt.getTime() > now.getTime()) return { phase: 'READ_ONLY', hasAccess: true, graceEndsAt: null, readOnlyEndsAt };
  return { phase: 'EXPIRED', hasAccess: false, graceEndsAt: null, readOnlyEndsAt: null };
}

export function resolveEntitlements(state: CommercialState, grants: readonly Grant[], now: Date = new Date()): Resolved {
  const { phase, hasAccess, graceEndsAt, readOnlyEndsAt } = resolvePhase(state, now);
  const live = grants.filter((g) => grantIsActive(g, now));

  let effectivePlan: PlanId | null = null;
  if (phase === 'CONTRACT') effectivePlan = state.plan as PlanId;
  else if (phase === 'PARTNER_MANAGED') effectivePlan = state.partnerPlan as PlanId;
  else if (phase === 'SUBSCRIBED' || phase === 'GRACE') effectivePlan = isPlanId(state.plan) ? state.plan : null;

  // Trial, legacy and "paid but plan unknown" (a stale or hand-edited plan id) are never restrictive: not enough information to lock on.
  const base = effectivePlan ? PLAN_ENTITLEMENTS[effectivePlan] : phase === 'EXPIRED' ? { modules: [], features: [], quotas: TRIAL_ENTITLEMENTS.quotas } : TRIAL_ENTITLEMENTS;
  const sources: Record<string, string> = {};
  const origin = effectivePlan ? 'plan' : 'trial';
  const modules = new Set<ProductModule>(base.modules);
  const features = new Set<Feature>(base.features);
  for (const m of modules) sources[`module:${m}`] = origin;
  for (const f of features) sources[`feature:${f}`] = origin;

  for (const g of live) {
    if (g.kind === 'MODULE' && g.value === true && (PRODUCT_MODULES as readonly string[]).includes(g.key)) { if (!modules.has(g.key as ProductModule)) sources[`module:${g.key}`] = `grant:${g.id}`; modules.add(g.key as ProductModule); }
    if (g.kind === 'FEATURE' && g.value === true && (FEATURE_KEYS as readonly string[]).includes(g.key)) { if (!features.has(g.key as Feature)) sources[`feature:${g.key}`] = `grant:${g.id}`; features.add(g.key as Feature); }
  }

  // Seats. A subscription caps at the headcount paid for; a partner-billed client at the cap its partner set; a trial at the configured cap; a legacy or
  // contract organisation at nothing unless a grant says so. A grant can only RAISE a cap (or lift it), never lower one.
  let seatLimit: number | null;
  if (phase === 'SUBSCRIBED' || phase === 'GRACE') seatLimit = state.subscriptionEmployees ?? null;
  else if (phase === 'PARTNER_MANAGED') seatLimit = state.partnerSeatCap ?? null;
  else if (phase === 'CONTRACT') seatLimit = state.subscriptionEmployees ?? null; // the contracted headcount, set by Humely staff
  else if (phase === 'TRIAL') seatLimit = COMMERCIAL_RULES.trialMaxEmployees;
  else seatLimit = null;
  for (const g of live) {
    if (g.kind !== 'LIMIT' || g.key !== 'seats') continue;
    if (g.value === null) seatLimit = null;
    else if (typeof g.value === 'number' && seatLimit !== null) seatLimit = Math.max(seatLimit, g.value);
  }

  // A negotiated contract keeps the quotas it always had, whatever the published Entreprise plan allows (only its functions come from the plan).
  const quotas = JSON.parse(JSON.stringify(phase === 'CONTRACT' ? CONTRACT_QUOTAS : base.quotas)) as Record<QuotaKey, QuotaLimits>;
  for (const g of live) {
    if (g.kind !== 'QUOTA') continue;
    const dot = g.key.lastIndexOf('.');
    const quota = g.key.slice(0, dot) as QuotaKey;
    const period = g.key.slice(dot + 1);
    if (!quotas[quota] || !(QUOTA_PERIODS as readonly string[]).includes(period)) continue;
    const current = quotas[quota][period as 'DAY' | 'MONTH'];
    if (g.value === null) quotas[quota][period as 'DAY' | 'MONTH'] = null;
    else if (typeof g.value === 'number') quotas[quota][period as 'DAY' | 'MONTH'] = current === null ? null : Math.max(current, g.value);
  }

  const trialActive = phase === 'TRIAL' && state.trialEndsAt !== null;
  return {
    phase,
    hasAccess,
    readOnly: phase === 'READ_ONLY',
    readOnlyEndsAt,
    effectivePlan,
    modules: PRODUCT_MODULES.filter((m) => modules.has(m)),
    features: FEATURE_KEYS.filter((f) => features.has(f)),
    sources,
    seatLimit,
    quotas,
    trialEndsAt: state.trialEndsAt,
    trialDaysLeft: trialActive ? Math.max(0, Math.ceil((state.trialEndsAt!.getTime() - now.getTime()) / DAY_MS)) : null,
    graceEndsAt,
    cancelAtPeriodEnd: state.cancelAtPeriodEnd,
    currentPeriodEnd: state.currentPeriodEnd,
    betaModules: BETA_MODULES.filter((m) => modules.has(m)),
  };
}

/** The most recipients a single campaign may have in this phase (null = no cap). Only the trial is capped. */
export function campaignRecipientLimit(phase: Phase): number | null {
  return phase === 'TRIAL' ? COMMERCIAL_RULES.trialMaxRecipientsPerCampaign : null;
}

export function hasModule(r: Resolved, module: ProductModule): boolean { return r.modules.includes(module); }
export function hasFeature(r: Resolved, feature: Feature): boolean { return r.features.includes(feature); }

/** Validation of a grant before it is stored (the admin API): a malformed exception must never be written. */
export function validateGrantInput(input: { kind: unknown; key: unknown; value: unknown; expiresAt: unknown; reason: unknown }): { ok: true } | { ok: false; error: string } {
  const { kind, key, value } = input;
  if (kind !== 'MODULE' && kind !== 'FEATURE' && kind !== 'LIMIT' && kind !== 'QUOTA') return { ok: false, error: 'Type de droit inconnu.' };
  if (typeof key !== 'string') return { ok: false, error: 'Clé de droit manquante.' };
  if (typeof input.reason !== 'string' || input.reason.trim().length < 3) return { ok: false, error: 'Indiquez la raison de cette exception (3 caractères au moins).' };
  if (kind === 'MODULE') { if (!(PRODUCT_MODULES as readonly string[]).includes(key) || value !== true) return { ok: false, error: 'Module inconnu.' }; }
  if (kind === 'FEATURE') { if (!(FEATURE_KEYS as readonly string[]).includes(key) || value !== true) return { ok: false, error: 'Fonctionnalité inconnue.' }; }
  if (kind === 'LIMIT') { if (key !== 'seats' || !(value === null || (typeof value === 'number' && Number.isInteger(value) && value >= 1 && value <= 100_000))) return { ok: false, error: 'La limite doit être un entier de 1 à 100 000, ou illimitée.' }; }
  if (kind === 'QUOTA') {
    const dot = key.lastIndexOf('.');
    const quota = key.slice(0, dot);
    const period = key.slice(dot + 1);
    if (quota !== 'ai.requests' || !(QUOTA_PERIODS as readonly string[]).includes(period)) return { ok: false, error: 'Quota inconnu.' };
    if (!(value === null || (typeof value === 'number' && Number.isInteger(value) && value >= 0 && value <= 10_000_000))) return { ok: false, error: 'Le quota doit être un entier positif, ou illimité.' };
  }
  if (input.expiresAt !== null && input.expiresAt !== undefined && (typeof input.expiresAt !== 'string' || Number.isNaN(Date.parse(input.expiresAt)))) return { ok: false, error: 'Date de fin invalide.' };
  return { ok: true };
}
