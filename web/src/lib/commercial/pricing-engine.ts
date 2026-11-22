/* eslint-disable */
// GENERATED FILE — DO NOT EDIT. Copy of api/src/commercial/pricing-engine.ts, written by api/scripts/sync-commercial.mjs.
// Change the API file, then run `npm --prefix api run commercial:sync`. A Jest test fails when this copy is stale.
// Pure pricing engine: from (plan, headcount, billing period, price book) to the exact amounts. Used by Stripe Checkout, by every subscription change,
// by the partner statement AND, copied verbatim, by the public pricing page and the in-app calculator, so "the amount shown" and "the amount charged"
// come from one function. All money is in euro cents (integers).
//
// Rules (the maths is tested at every threshold in pricing-engine.spec.ts):
//  - Graduated: each tier prices only the people that fall in it. Adding one person never lowers the bill.
//  - Floor: the monthly base is never below the plan's floor.
//  - Annual: one charge = monthly base × (12 − months offered); the monthly equivalent is that charge ÷ 12.
import { ACTIVE_PRICE_BOOK, priceBook, selfServeCeiling, type BillingPeriod, type PriceBook, type SelfServePlanId, type Tier } from './catalog';

/** Hard ceiling on any headcount the system accepts, whatever the book: a hostile or malformed number never produces a bogus charge. */
export const HARD_MAX_EMPLOYEES = 10_000;

export type QuoteLine = { from: number; to: number; count: number; unitCents: number; subtotalCents: number };
export type Quote = {
  plan: SelfServePlanId;
  bookVersion: string;
  employees: number;
  billing: BillingPeriod;
  currency: 'EUR';
  /** True above this plan's self-serve ceiling (its own, else the book's): there is no online price, the offer is a quote. The amounts are still computed for display. */
  quoteOnly: boolean;
  /** The most collaborators this plan sells online in this book. */
  selfServeCeiling: number;
  lines: QuoteLine[];
  /** Sum of the tier lines, before the floor. */
  rawMonthlyCents: number;
  floorCents: number;
  floorApplied: boolean;
  /** What one month of service costs, whatever the billing period. */
  baseMonthlyCents: number;
  /** What is charged per billing cycle: one month, or the year's billed months at once. */
  chargeCents: number;
  billedMonths: number;
  /** The headline "per month" figure: the monthly base, or the annual charge ÷ 12 (the discount is visible in the number itself). */
  displayMonthlyCents: number;
  /** Cost of 12 months of service under this billing period. */
  yearTotalCents: number;
  /** What annual billing saves over 12 monthly payments, at this headcount (always computed, whichever period is selected). */
  annualSavingsCents: number;
  /** Average monthly price of one person (base ÷ headcount), for display. */
  perEmployeeCents: number;
};

export function clampEmployees(n: unknown, book: PriceBook = priceBook(ACTIVE_PRICE_BOOK)): number {
  const value = typeof n === 'number' ? n : Number(n);
  if (!Number.isFinite(value)) return book.minEmployees;
  return Math.min(HARD_MAX_EMPLOYEES, Math.max(book.minEmployees, Math.round(value)));
}

/** The monthly amount, before the floor, for `employees` people under `tiers`. Assumes tiers are ordered by `upTo` with at most one open (null) last tier. */
export function tierLines(tiers: Tier[], employees: number): QuoteLine[] {
  const lines: QuoteLine[] = [];
  let previous = 0;
  for (const tier of tiers) {
    if (employees <= previous) break;
    const to = tier.upTo === null ? employees : Math.min(employees, tier.upTo);
    const count = to - previous;
    if (count > 0) lines.push({ from: previous + 1, to, count, unitCents: tier.unitCents, subtotalCents: count * tier.unitCents });
    previous = tier.upTo === null ? employees : tier.upTo;
  }
  // A grid that stops short of the headcount (no open last tier) prices the remainder at its last tier's rate: never free.
  if (previous < employees && tiers.length > 0) {
    const last = tiers[tiers.length - 1];
    const count = employees - previous;
    lines.push({ from: previous + 1, to: employees, count, unitCents: last.unitCents, subtotalCents: count * last.unitCents });
  }
  return lines;
}

export function quote(input: { plan: SelfServePlanId; employees: unknown; billing: BillingPeriod; bookVersion?: string | null }): Quote {
  const book = priceBook(input.bookVersion);
  const price = book.plans[input.plan];
  if (!price) throw new Error(`Offre inconnue : ${String(input.plan)}`);
  const employees = clampEmployees(input.employees, book);
  const ceiling = selfServeCeiling(book, input.plan);
  const lines = tierLines(price.tiers, employees);
  const rawMonthlyCents = lines.reduce((sum, l) => sum + l.subtotalCents, 0);
  const floorApplied = rawMonthlyCents < price.floorCents;
  const baseMonthlyCents = Math.max(price.floorCents, rawMonthlyCents);
  const billedMonths = 12 - book.annualMonthsOffered;
  const chargeCents = input.billing === 'monthly' ? baseMonthlyCents : baseMonthlyCents * billedMonths;
  const yearTotalCents = input.billing === 'monthly' ? baseMonthlyCents * 12 : chargeCents;
  return {
    plan: input.plan,
    bookVersion: book.version,
    employees,
    billing: input.billing,
    currency: book.currency,
    quoteOnly: employees > ceiling,
    selfServeCeiling: ceiling,
    lines,
    rawMonthlyCents,
    floorCents: price.floorCents,
    floorApplied,
    baseMonthlyCents,
    chargeCents,
    billedMonths: input.billing === 'monthly' ? 1 : billedMonths,
    displayMonthlyCents: input.billing === 'monthly' ? baseMonthlyCents : Math.round(chargeCents / 12),
    yearTotalCents,
    annualSavingsCents: baseMonthlyCents * 12 - baseMonthlyCents * billedMonths,
    perEmployeeCents: Math.round(baseMonthlyCents / employees),
  };
}

/** What adding people costs: the same plan and period at the new headcount, minus the current one. */
export function seatChangeImpact(input: { plan: SelfServePlanId; billing: BillingPeriod; fromEmployees: number; toEmployees: number; bookVersion?: string | null }) {
  const from = quote({ plan: input.plan, employees: input.fromEmployees, billing: input.billing, bookVersion: input.bookVersion });
  const to = quote({ plan: input.plan, employees: input.toEmployees, billing: input.billing, bookVersion: input.bookVersion });
  return { from, to, monthlyDeltaCents: to.baseMonthlyCents - from.baseMonthlyCents, chargeDeltaCents: to.chargeCents - from.chargeCents };
}

/** Marginal price of the NEXT person at a headcount (what the (n+1)th collaborator adds to the monthly base, floor included). */
export function marginalMonthlyCents(plan: SelfServePlanId, employees: number, bookVersion?: string | null): number {
  const now = quote({ plan, employees, billing: 'monthly', bookVersion });
  const next = quote({ plan, employees: employees + 1, billing: 'monthly', bookVersion });
  return next.baseMonthlyCents - now.baseMonthlyCents;
}

/** `Math.round`-safe euro formatting for display, e.g. 7900 → "79,00 €". Locale fixed to fr-FR so server and browser render the same. */
export function formatEuros(cents: number): string {
  return `${(cents / 100).toLocaleString('fr-FR', { minimumFractionDigits: 2, maximumFractionDigits: 2 })} €`;
}
