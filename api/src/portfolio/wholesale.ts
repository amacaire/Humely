// Pure: the wholesale statement of a reseller (what HUMELY bills the reseller) and the reseller's own margin view (what the reseller bills its clients, which
// Humely never invoices). The two are kept apart on purpose — separate fields, separate totals — so they can never be mixed up on a screen or in an invoice.
//
// Wholesale price of one client = the public price of the plan it was assigned, for the collaborators it really has (the pricing engine, with the price book it
// would be sold under today), minus the offer's volume discount. The discount grid and what its tiers count are the PLATFORM's decision (partner_offers): with
// no published offer, or an empty grid, the discount is zero and the statement says so. Nothing here invents a discount.
import { ACTIVE_PRICE_BOOK, COMMERCIAL_RULES, type SelfServePlanId } from '../commercial/catalog';
import { quote } from '../commercial/pricing-engine';
import { guardedDiscount, nextTier, tierFor, type Tier } from './portfolio-pricing';
import { csvCell } from '../common/csv';

export type TierBasis = 'CLIENTS' | 'COLLABORATORS';

export type WholesaleClient = {
  organizationId: string;
  name: string;
  plan: SelfServePlanId;
  /** Billable collaborators NOW (commercial/seats.ts): what the wholesale price is computed on. */
  billableSeats: number;
  seatCap: number | null;
  /** The reseller's own monthly price to this client, if it recorded one (private to the reseller, in cents). */
  resaleMonthlyCents: number | null;
  /** The client's organisation is operating (not suspended or archived): a suspended client is listed but not billed. */
  operating: boolean;
};

export type WholesaleLine = {
  organizationId: string;
  name: string;
  plan: SelfServePlanId;
  billableSeats: number;
  seatCap: number | null;
  billed: boolean;
  /** The discount of the tier was reduced so that the line does not go below Humely's minimum net price (the value itself is never shown to a partner). */
  guarded: boolean;
  listCents: number;
  discountCents: number;
  /** What Humely bills the reseller for this client for the month. */
  netCents: number;
  /** The reseller's own price to the client (null when not recorded), and the difference with what it pays Humely. */
  resaleCents: number | null;
  marginCents: number | null;
};

export type WholesaleStatement = {
  currency: string;
  basis: TierBasis;
  /** The number the tiers are compared with: billed clients, or billed collaborators. */
  metric: number;
  tier: Tier | null;
  next: { tier: Tier; missing: number } | null;
  lines: WholesaleLine[];
  billedClients: number;
  billedCollaborators: number;
  listCents: number;
  discountCents: number;
  netCents: number;
  /** The reseller's own revenue and margin on the clients where it recorded a price (never part of Humely's invoice). */
  resaleCents: number;
  marginCents: number;
  clientsWithoutResalePrice: number;
  /** Lines whose discount the margin guard reduced. */
  guardedLines: number;
};

export function listPriceCents(plan: SelfServePlanId, billableSeats: number, bookVersion: string = ACTIVE_PRICE_BOOK): number {
  const q = quote({ plan, employees: Math.max(1, billableSeats), billing: 'monthly', bookVersion });
  // No collaborators, no wholesale charge: a client that has not added anyone yet costs the reseller nothing.
  if (billableSeats <= 0) return 0;
  return COMMERCIAL_RULES.wholesaleApplyFloor ? q.baseMonthlyCents : q.rawMonthlyCents;
}

export function buildWholesaleStatement(clients: WholesaleClient[], tiers: Tier[], basis: TierBasis = 'CLIENTS', currency = 'EUR'): WholesaleStatement {
  const billedClients = clients.filter((c) => c.operating);
  const billedCollaborators = billedClients.reduce((sum, c) => sum + c.billableSeats, 0);
  const metric = basis === 'COLLABORATORS' ? billedCollaborators : billedClients.length;
  const tier = tierFor(tiers, metric);
  const lines = clients.map((c): WholesaleLine => {
    const listCents = c.operating ? listPriceCents(c.plan, c.billableSeats) : 0;
    // Rounded per line, so the lines add up to the total to the cent; and never below the tier's minimum net price per collaborator (the margin guard).
    const { discountCents, netCents, guarded } = guardedDiscount(listCents, c.billableSeats, tier);
    const resaleCents = c.resaleMonthlyCents;
    return {
      organizationId: c.organizationId, name: c.name, plan: c.plan, billableSeats: c.billableSeats, seatCap: c.seatCap, billed: c.operating, guarded, listCents, discountCents, netCents,
      resaleCents, marginCents: resaleCents === null || !c.operating ? null : resaleCents - netCents,
    };
  }).sort((a, b) => a.name.localeCompare(b.name, 'fr', { sensitivity: 'base' }));
  const sum = (pick: (l: WholesaleLine) => number) => lines.reduce((t, l) => t + pick(l), 0);
  return {
    currency, basis, metric, tier, next: nextTier(tiers, metric), lines, billedClients: billedClients.length, billedCollaborators,
    listCents: sum((l) => l.listCents), discountCents: sum((l) => l.discountCents), netCents: sum((l) => l.netCents),
    resaleCents: sum((l) => (l.marginCents === null ? 0 : l.resaleCents ?? 0)), marginCents: sum((l) => l.marginCents ?? 0),
    clientsWithoutResalePrice: lines.filter((l) => l.billed && l.resaleCents === null).length,
    guardedLines: lines.filter((l) => l.guarded).length,
  };
}

/** `2026-11` for a date, in UTC (the closing period of a statement). */
export const periodOf = (date: Date) => `${date.getUTCFullYear()}-${String(date.getUTCMonth() + 1).padStart(2, '0')}`;
export const previousPeriod = (now: Date) => periodOf(new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth() - 1, 1)));
/** A month can be closed once it has begun, never ahead: a month closed in advance would freeze today's figures, and the automatic closing on the
 * 1st would then be refused as « already closed » (audit of the Organisation module, 2026-12-11). Periods are AAAA-MM, so they compare as text. */
export const closablePeriod = (period: string, now: Date): boolean => isPeriod(period) && period <= periodOf(now);
export const isPeriod = (value: unknown): value is string => typeof value === 'string' && /^\d{4}-(0[1-9]|1[0-2])$/.test(value);

/** What the reseller sees when it asks to bill a client wholesale, and why a request is refused. */
export type WholesaleEligibility = { ok: true } | { ok: false; code: string; message: string };
export function wholesaleEligibility(input: {
  wholesaleEnabled: boolean; termsAccepted: boolean; isReseller: boolean; isHomeOrganization: boolean; hasLiveStripeSubscription: boolean; manages: boolean;
}): WholesaleEligibility {
  if (!input.isReseller) return { ok: false, code: 'NOT_A_RESELLER', message: 'Seul un compte revendeur peut facturer un client en gros.' };
  if (!input.wholesaleEnabled) return { ok: false, code: 'WHOLESALE_NOT_OPEN', message: 'La facturation de gros n’est pas ouverte : l’offre partenaire ne la prévoit pas encore. Contactez l’équipe Humely.' };
  if (!input.termsAccepted) return { ok: false, code: 'TERMS_NOT_ACCEPTED', message: 'Acceptez d’abord les conditions de l’offre partenaire en vigueur.' };
  if (!input.manages) return { ok: false, code: 'NOT_FOUND', message: 'Organisation introuvable.' };
  if (input.isHomeOrganization) return { ok: false, code: 'OWN_ORGANIZATION', message: 'Votre propre organisation ne peut pas être facturée en gros : la facturation de gros concerne vos clients.' };
  if (input.hasLiveStripeSubscription) return { ok: false, code: 'ALREADY_SUBSCRIBED', message: 'Ce client a déjà un abonnement en cours : résiliez-le d’abord, pour ne pas le facturer deux fois.' };
  return { ok: true };
}

/**
 * The CSV of a statement (a closed month, or the current estimate when `period` is null): the base the reseller's invoice is made from. Semicolon and
 * BOM like the other exports; every cell through `csvCell`, so a client's name — chosen by the client — stays text in the reseller's spreadsheet even
 * when it reads « =HYPERLINK(…) » (it used to be quoted only: audit of the Organisation module, 2026-12-11).
 */
export function statementCsv(statement: WholesaleStatement, period: string | null): string {
  const euros = (cents: number | null) => (cents === null ? '' : (cents / 100).toFixed(2).replace('.', ','));
  const header = ['Client', 'Offre', 'Collaborateurs facturables', 'Prix public (€ HT / mois)', 'Remise (€)', 'Net à facturer par Humely (€ HT / mois)', 'Facturé ce mois'];
  const rows = statement.lines.map((l) => [l.name, l.plan, l.billableSeats, euros(l.listCents), euros(l.discountCents), euros(l.netCents), l.billed ? 'oui' : 'non (organisation suspendue ou archivée)']);
  const total = ['TOTAL', '', statement.billedCollaborators, euros(statement.listCents), euros(statement.discountCents), euros(statement.netCents), ''];
  const cell = (v: string | number) => csvCell(v, ';');
  return `\ufeff${[[`Relevé de facturation de gros${period ? ` ${period}` : ' (estimation)'}`], header, ...rows, total].map((r) => r.map(cell).join(';')).join('\r\n')}\r\n`;
}
