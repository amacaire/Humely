import { buildStatement, cleanTiers, nextTier, tierFor, type StatementClient } from './portfolio-pricing';

describe('the partner grid', () => {
  it('accepts an increasing grid and sorts it', () => {
    const r = cleanTiers([{ minClients: 20, discountPercent: 15 }, { minClients: 5, discountPercent: 5.5 }]);
    expect(r).toEqual({ ok: true, tiers: [{ minClients: 5, discountPercent: 5.5 }, { minClients: 20, discountPercent: 15 }] });
    expect(cleanTiers([])).toEqual({ ok: true, tiers: [] });
  });
  it.each([
    ['not a list', 'x'], ['a zero threshold', [{ minClients: 0, discountPercent: 5 }]], ['a fractional threshold', [{ minClients: 2.5, discountPercent: 5 }]],
    ['a negative discount', [{ minClients: 5, discountPercent: -1 }]], ['a discount over 90', [{ minClients: 5, discountPercent: 91 }]], ['three decimals', [{ minClients: 5, discountPercent: 5.123 }]],
    ['a string discount', [{ minClients: 5, discountPercent: '5' }]], ['a same threshold twice', [{ minClients: 5, discountPercent: 5 }, { minClients: 5, discountPercent: 6 }]],
    ['a discount that drops', [{ minClients: 5, discountPercent: 10 }, { minClients: 10, discountPercent: 5 }]], ['too many tiers', Array.from({ length: 11 }, (_, i) => ({ minClients: i + 1, discountPercent: i }))],
  ])('refuses %s', (_label, input) => expect(cleanTiers(input).ok).toBe(false));

  const tiers = [{ minClients: 5, discountPercent: 5 }, { minClients: 20, discountPercent: 15 }];
  it('finds the tier a cabinet is in, and what is missing for the next', () => {
    expect(tierFor(tiers, 4)).toBeNull();
    expect(tierFor(tiers, 5)?.discountPercent).toBe(5);
    expect(tierFor(tiers, 19)?.discountPercent).toBe(5);
    expect(tierFor(tiers, 500)?.discountPercent).toBe(15);
    expect(nextTier(tiers, 3)).toEqual({ tier: tiers[0], missing: 2 });
    expect(nextTier(tiers, 20)).toBeNull();
    expect(tierFor([], 50)).toBeNull();
  });
});

describe('the consolidated statement', () => {
  const client = (id: string, over: Partial<StatementClient> = {}): StatementClient => ({ id, name: `Client ${id}`, plan: 'essentiel', employees: 50, billable: true, ...over });
  it('prices each billable client at its public monthly price (essentiel: 2 € per employee, minimum 39 €)', () => {
    const s = buildStatement([client('a'), client('b', { employees: 5 })], []);
    expect(s.lines.find((l) => l.id === 'a')!.listCents).toBe(10_000);
    expect(s.lines.find((l) => l.id === 'b')!.listCents).toBe(3_900);
    expect(s.listCents).toBe(13_900);
    expect(s.discountCents).toBe(0);
    expect(s.netCents).toBe(13_900);
    expect(s.tier).toBeNull();
  });
  it('lists a client that does not pay at zero and does not count it toward the tier', () => {
    const s = buildStatement([client('a'), client('t', { billable: false }), client('n', { plan: null })], [{ minClients: 2, discountPercent: 10 }]);
    expect(s.billableClients).toBe(1);
    expect(s.tier).toBeNull();
    expect(s.lines.filter((l) => !l.billable).every((l) => l.netCents === 0)).toBe(true);
  });
  it('applies the tier\'s percentage and the lines add up exactly to the total', () => {
    const clients = ['a', 'b', 'c'].map((id, i) => client(id, { employees: 33 + i }));
    const s = buildStatement(clients, [{ minClients: 3, discountPercent: 12.5 }]);
    expect(s.tier?.discountPercent).toBe(12.5);
    expect(s.lines.reduce((t, l) => t + l.netCents, 0)).toBe(s.netCents);
    expect(s.listCents - s.discountCents).toBe(s.netCents);
    expect(s.discountCents).toBeGreaterThan(0);
  });
  it('says how many clients are missing for the next tier', () => {
    expect(buildStatement([client('a')], [{ minClients: 5, discountPercent: 5 }]).next).toEqual({ tier: { minClients: 5, discountPercent: 5 }, missing: 4 });
  });
  it('ignores an unknown plan rather than inventing a price', () => {
    const s = buildStatement([client('a', { plan: 'platinum' as never })], []);
    expect(s.billableClients).toBe(0);
    expect(s.listCents).toBe(0);
  });
});
