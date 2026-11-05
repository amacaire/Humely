// Pure (Jest-testable): the partner volume grid and the consolidated STATEMENT of a cabinet.
//
// What is and is not here. The grid (tiers) is defined by the platform in the admin console (partner_offers): NOTHING in this file or in the code
// carries a default discount — with no published offer there is no grid, and a cabinet is told so. The statement applies the grid to the PUBLIC
// price of each billable client (billing/pricing.ts, the very function Stripe Checkout uses). It is an ESTIMATE of what the cabinet would owe under the
// offer, never an invoice: invoicing, tax and collection are accounting decisions this code does not take.

import { chargeAmountCents, type PlanId } from '../billing/pricing';

export type Tier = { minClients: number; discountPercent: number };
export const MAX_TIERS = 10;
export const MAX_DISCOUNT_PERCENT = 90;

export type TiersResult = { ok: true; tiers: Tier[] } | { ok: false; error: string };
/** A grid is a short, increasing list: from N clients, X % off. Strict, so that "which tier applies" has one answer. */
export function cleanTiers(input: unknown): TiersResult {
  if (!Array.isArray(input)) return { ok: false, error: 'La grille doit être une liste de paliers.' };
  if (input.length > MAX_TIERS) return { ok: false, error: `Au plus ${MAX_TIERS} paliers.` };
  const tiers: Tier[] = [];
  for (const raw of input) {
    const min = (raw as { minClients?: unknown } | null)?.minClients;
    const pct = (raw as { discountPercent?: unknown } | null)?.discountPercent;
    if (typeof min !== 'number' || !Number.isInteger(min) || min < 1 || min > 100_000) return { ok: false, error: 'Chaque palier a un nombre de clients entier, d’au moins 1.' };
    if (typeof pct !== 'number' || !Number.isFinite(pct) || pct < 0 || pct > MAX_DISCOUNT_PERCENT || Math.round(pct * 100) !== pct * 100) return { ok: false, error: `Chaque remise est un pourcentage de 0 à ${MAX_DISCOUNT_PERCENT}, avec deux décimales au plus.` };
    tiers.push({ minClients: min, discountPercent: pct });
  }
  tiers.sort((a, b) => a.minClients - b.minClients);
  for (let i = 1; i < tiers.length; i += 1) {
    if (tiers[i].minClients === tiers[i - 1].minClients) return { ok: false, error: 'Deux paliers ne peuvent pas démarrer au même nombre de clients.' };
    if (tiers[i].discountPercent < tiers[i - 1].discountPercent) return { ok: false, error: 'Une remise de volume ne peut pas baisser quand le nombre de clients monte.' };
  }
  return { ok: true, tiers };
}

/** The tier a cabinet with `billableClients` clients is in (the highest whose threshold it reaches), or null below the first. */
export function tierFor(tiers: Tier[], billableClients: number): Tier | null {
  let found: Tier | null = null;
  for (const t of [...tiers].sort((a, b) => a.minClients - b.minClients)) if (billableClients >= t.minClients) found = t;
  return found;
}

/** The next tier to reach, and how many clients are missing. */
export function nextTier(tiers: Tier[], billableClients: number): { tier: Tier; missing: number } | null {
  const next = [...tiers].sort((a, b) => a.minClients - b.minClients).find((t) => t.minClients > billableClients);
  return next ? { tier: next, missing: next.minClients - billableClients } : null;
}

export type StatementClient = { id: string; name: string; plan: PlanId | null; employees: number; billable: boolean };
export type StatementLine = { id: string; name: string; plan: string | null; employees: number; billable: boolean; listCents: number; discountCents: number; netCents: number };
export type Statement = {
  currency: string; billableClients: number; tier: Tier | null; next: { tier: Tier; missing: number } | null;
  lines: StatementLine[]; listCents: number; discountCents: number; netCents: number;
};

const KNOWN_PLANS: PlanId[] = ['essentiel', 'pro', 'academie'];

/**
 * Monthly estimate: each billable client at its public monthly price (per employee, with the plan's minimum), then the tier's percentage off the total.
 * A client is billable when it pays (an active subscription) and has a known plan; a trial, an ended trial or a late payment is listed at zero.
 * The discount is computed per line (rounded to the cent) so that lines add up exactly to the total.
 */
export function buildStatement(clients: StatementClient[], tiers: Tier[], currency = 'EUR'): Statement {
  const billableClients = clients.filter((c) => c.billable && c.plan && KNOWN_PLANS.includes(c.plan)).length;
  const tier = tierFor(tiers, billableClients);
  const pct = tier?.discountPercent ?? 0;
  const lines = clients.map((c): StatementLine => {
    const billable = Boolean(c.billable && c.plan && KNOWN_PLANS.includes(c.plan));
    const listCents = billable ? chargeAmountCents(c.plan as PlanId, c.employees, 'monthly') : 0;
    const discountCents = Math.round(listCents * pct / 100);
    return { id: c.id, name: c.name, plan: c.plan, employees: c.employees, billable, listCents, discountCents, netCents: listCents - discountCents };
  }).sort((a, b) => a.name.localeCompare(b.name, 'fr', { sensitivity: 'base' }));
  const sum = (k: 'listCents' | 'discountCents' | 'netCents') => lines.reduce((t, l) => t + l[k], 0);
  return { currency, billableClients, tier, next: nextTier(tiers, billableClients), lines, listCents: sum('listCents'), discountCents: sum('discountCents'), netCents: sum('netCents') };
}

export const formatCents = (cents: number): string => (cents / 100).toLocaleString('fr-FR', { minimumFractionDigits: 2, maximumFractionDigits: 2 });
