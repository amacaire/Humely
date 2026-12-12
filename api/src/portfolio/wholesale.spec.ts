import { COMMERCIAL_RULES } from '../commercial/catalog';
import { buildWholesaleStatement, closablePeriod, statementCsv, isPeriod, listPriceCents, periodOf, previousPeriod, wholesaleEligibility, type WholesaleClient } from './wholesale';

const client = (over: Partial<WholesaleClient> = {}): WholesaleClient => ({ organizationId: 'o', name: 'A', plan: 'pro', billableSeats: 40, seatCap: null, resaleMonthlyCents: null, operating: true, ...over });

describe('portfolio/wholesale — what Humely bills the reseller', () => {
  it('uses the public price of the assigned plan on the REAL collaborators (40 × 4 € = 160 €)', () => {
    expect(listPriceCents('pro', 40)).toBe(16_000);
    expect(listPriceCents('essentiel', 40)).toBe(8_000);
  });
  it('applies the retail floor to a small client (founder decision: public floor, minus the discount), and nothing to an empty one', () => {
    expect(COMMERCIAL_RULES.wholesaleApplyFloor).toBe(true);
    expect(listPriceCents('pro', 5)).toBe(7_900); // 5 × 4 € = 20 € < the 79 € floor of Pro
    expect(listPriceCents('essentiel', 5)).toBe(3_900);
    expect(listPriceCents('pro', 0)).toBe(0);
  });
  it('the floor is discounted like the rest: a 40 % tier on a tiny client leaves 60 % of the floor, never less', () => {
    const s = buildWholesaleStatement([client({ billableSeats: 5 })], [{ minClients: 1, discountPercent: 40 }], 'CLIENTS');
    expect(s.lines[0]).toMatchObject({ listCents: 7_900, discountCents: 3_160, netCents: 4_740, guarded: false });
  });
  it('with no offer the discount is zero and the statement is at list price', () => {
    const s = buildWholesaleStatement([client()], []);
    expect(s).toMatchObject({ tier: null, listCents: 16_000, discountCents: 0, netCents: 16_000 });
  });
  it('applies the tier reached by the number of billed CLIENTS', () => {
    const tiers = [{ minClients: 1, discountPercent: 20 }, { minClients: 3, discountPercent: 30 }];
    const two = buildWholesaleStatement([client({ organizationId: 'a', name: 'A' }), client({ organizationId: 'b', name: 'B' })], tiers, 'CLIENTS');
    expect(two.tier?.discountPercent).toBe(20);
    expect(two.next).toMatchObject({ missing: 1 });
    expect(two.netCents).toBe(2 * 12_800);
    const three = buildWholesaleStatement(['a', 'b', 'c'].map((id) => client({ organizationId: id, name: id })), tiers, 'CLIENTS');
    expect(three.tier?.discountPercent).toBe(30);
    expect(three.netCents).toBe(3 * 11_200);
  });
  it('applies the tier reached by the COLLABORATORS managed when the offer counts people', () => {
    const tiers = [{ minClients: 100, discountPercent: 20 }, { minClients: 500, discountPercent: 30 }];
    expect(buildWholesaleStatement([client({ billableSeats: 99 })], tiers, 'COLLABORATORS').tier).toBeNull();
    expect(buildWholesaleStatement([client({ billableSeats: 100 })], tiers, 'COLLABORATORS').tier?.discountPercent).toBe(20);
    expect(buildWholesaleStatement([client({ billableSeats: 300 }), client({ organizationId: 'b', name: 'B', billableSeats: 200 })], tiers, 'COLLABORATORS').tier?.discountPercent).toBe(30);
  });
  it('a suspended or archived client is listed but not billed and not counted for the tier', () => {
    const tiers = [{ minClients: 2, discountPercent: 50 }];
    const s = buildWholesaleStatement([client({ organizationId: 'a', name: 'A' }), client({ organizationId: 'b', name: 'B', operating: false })], tiers);
    expect(s.billedClients).toBe(1);
    expect(s.tier).toBeNull();
    expect(s.lines.find((l) => l.name === 'B')).toMatchObject({ billed: false, netCents: 0 });
  });
  it('lines add up exactly to the totals, to the cent, even with awkward percentages', () => {
    const tiers = [{ minClients: 1, discountPercent: 33.33 }];
    const clients = Array.from({ length: 7 }, (_, i) => client({ organizationId: `o${i}`, name: `C${i}`, billableSeats: 7 + i, plan: i % 2 ? 'essentiel' : 'pro' }));
    const s = buildWholesaleStatement(clients, tiers);
    expect(s.lines.reduce((t, l) => t + l.netCents, 0)).toBe(s.netCents);
    expect(s.listCents - s.discountCents).toBe(s.netCents);
    for (const l of s.lines) expect(Number.isInteger(l.netCents)).toBe(true);
  });
  it('is never negative and never above the list price', () => {
    for (const pct of [0, 10, 40, 90]) {
      const s = buildWholesaleStatement([client()], [{ minClients: 1, discountPercent: pct }]);
      expect(s.netCents).toBeGreaterThanOrEqual(0);
      expect(s.netCents).toBeLessThanOrEqual(s.listCents);
    }
  });
});

describe('portfolio/wholesale — the reseller\'s own margin, kept apart', () => {
  it('computes margin only where the reseller recorded its own price, and never adds it to what Humely bills', () => {
    const tiers = [{ minClients: 1, discountPercent: 30 }];
    const s = buildWholesaleStatement([client({ organizationId: 'a', name: 'A', resaleMonthlyCents: 16_000 }), client({ organizationId: 'b', name: 'B', resaleMonthlyCents: null })], tiers);
    expect(s.lines.find((l) => l.name === 'A')).toMatchObject({ netCents: 11_200, resaleCents: 16_000, marginCents: 4_800 });
    expect(s.lines.find((l) => l.name === 'B')?.marginCents).toBeNull();
    expect(s.marginCents).toBe(4_800);
    expect(s.resaleCents).toBe(16_000);
    expect(s.clientsWithoutResalePrice).toBe(1);
    expect(s.netCents).toBe(2 * 11_200); // Humely's invoice is the net wholesale only
  });
  it('a loss-making resale price shows a negative margin rather than hiding it', () => {
    expect(buildWholesaleStatement([client({ resaleMonthlyCents: 5_000 })], []).lines[0].marginCents).toBe(5_000 - 16_000);
  });
});

describe('portfolio/wholesale — periods and eligibility', () => {
  it('names a month in UTC and the previous one across a year boundary', () => {
    expect(periodOf(new Date('2026-11-07T10:00:00Z'))).toBe('2026-11');
    expect(previousPeriod(new Date('2026-11-01T02:00:00Z'))).toBe('2026-10');
    expect(previousPeriod(new Date('2027-01-01T02:00:00Z'))).toBe('2026-12');
    expect(isPeriod('2026-11')).toBe(true);
    for (const bad of ['2026-13', '2026-00', '26-11', '2026-1', '', null, 5]) expect(isPeriod(bad)).toBe(false);
  });
  const ok = { wholesaleEnabled: true, termsAccepted: true, isReseller: true, isHomeOrganization: false, hasLiveStripeSubscription: false, manages: true };
  it('allows a reseller to bill one of its clients wholesale when everything is in place', () => expect(wholesaleEligibility(ok)).toEqual({ ok: true }));
  it.each([
    ['isReseller', 'NOT_A_RESELLER'], ['wholesaleEnabled', 'WHOLESALE_NOT_OPEN'], ['termsAccepted', 'TERMS_NOT_ACCEPTED'], ['manages', 'NOT_FOUND'],
  ])('refuses when %s is false', (field, code) => expect(wholesaleEligibility({ ...ok, [field]: false })).toMatchObject({ ok: false, code }));
  it('refuses the reseller\'s own organisation and a client that already has a live subscription', () => {
    expect(wholesaleEligibility({ ...ok, isHomeOrganization: true })).toMatchObject({ ok: false, code: 'OWN_ORGANIZATION' });
    expect(wholesaleEligibility({ ...ok, hasLiveStripeSubscription: true })).toMatchObject({ ok: false, code: 'ALREADY_SUBSCRIBED' });
  });
});

describe('portfolio/wholesale — the margin guard (founder decision: a minimum net price per collaborator, per tier)', () => {
  // Essentiel at 2 € a collaborator: a 40 % discount would bring it to 1,20 €. With a guard of 1,50 € the line stops there.
  const guardedTier = { minClients: 1, discountPercent: 40, minNetPerSeatCents: 150 };
  it('reduces a discount that would take the line below the minimum net price per collaborator', () => {
    const s = buildWholesaleStatement([client({ plan: 'essentiel', billableSeats: 100 })], [guardedTier], 'CLIENTS');
    expect(s.lines[0]).toMatchObject({ listCents: 20_000, netCents: 15_000, discountCents: 5_000, guarded: true }); // 100 × 1,50 € = 150 €; the unguarded net would be 120 €
    expect(s.guardedLines).toBe(1);
  });
  it('leaves a discount alone when the net stays above the guard', () => {
    const s = buildWholesaleStatement([client({ plan: 'pro', billableSeats: 100 })], [guardedTier], 'CLIENTS');
    expect(s.lines[0]).toMatchObject({ listCents: 40_000, netCents: 24_000, discountCents: 16_000, guarded: false }); // 2,40 € a collaborator > 1,50 €
    expect(s.guardedLines).toBe(0);
  });
  it('a tier without a guard behaves exactly as before', () => {
    const s = buildWholesaleStatement([client({ plan: 'essentiel', billableSeats: 100 })], [{ minClients: 1, discountPercent: 40 }], 'CLIENTS');
    expect(s.lines[0]).toMatchObject({ netCents: 12_000, guarded: false });
  });
  it('never raises the net above the list price: a guard higher than the public price means no discount, not a surcharge', () => {
    const s = buildWholesaleStatement([client({ plan: 'essentiel', billableSeats: 100 })], [{ minClients: 1, discountPercent: 40, minNetPerSeatCents: 900 }], 'CLIENTS');
    expect(s.lines[0]).toMatchObject({ netCents: 20_000, discountCents: 0, guarded: true });
  });
  it('lines still add up to the total to the cent, guard or not', () => {
    const s = buildWholesaleStatement([client({ organizationId: 'a', name: 'A', plan: 'essentiel', billableSeats: 37 }), client({ organizationId: 'b', name: 'B', plan: 'pro', billableSeats: 61 })], [guardedTier], 'CLIENTS');
    expect(s.netCents).toBe(s.lines.reduce((t, l) => t + l.netCents, 0));
    expect(s.listCents - s.discountCents).toBe(s.netCents);
  });
  it('the guard is checked on the real collaborators of each client, not on an average', () => {
    const s = buildWholesaleStatement([client({ organizationId: 'a', name: 'A', plan: 'essentiel', billableSeats: 100 }), client({ organizationId: 'b', name: 'B', plan: 'pro', billableSeats: 100 })], [guardedTier], 'CLIENTS');
    expect(s.lines.find((l) => l.name === 'A')?.guarded).toBe(true);
    expect(s.lines.find((l) => l.name === 'B')?.guarded).toBe(false);
  });
});

describe('audit of the Organisation module (2026-12-11)', () => {
  it('a client named like a formula stays text in the statement CSV', () => {
    const csv = statementCsv(buildWholesaleStatement([client({ name: '=HYPERLINK("http://evil.example","x")' })], [], 'CLIENTS', 'EUR'), '2026-11');
    const line = csv.split('\r\n').find((l) => l.includes('HYPERLINK'))!;
    expect(line.startsWith(`"'=HYPERLINK`)).toBe(true);
    expect(csv.charCodeAt(0)).toBe(0xfeff);
  });
  it('a month can be closed once begun, never ahead', () => {
    const now = new Date('2026-12-11T10:00:00Z');
    expect(closablePeriod('2026-11', now)).toBe(true);
    expect(closablePeriod('2026-12', now)).toBe(true);
    expect(closablePeriod('2027-01', now)).toBe(false);
    expect(closablePeriod('2030-06', now)).toBe(false);
    expect(closablePeriod('nope', now)).toBe(false);
  });
});
