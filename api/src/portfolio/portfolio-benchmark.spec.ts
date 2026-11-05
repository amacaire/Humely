import { BAND_LABEL, MIN_PEERS, aggregates, bandOf, positions, quartiles } from './portfolio-benchmark';
import type { ReportRow } from './portfolio-report';

const row = (id: string, score: number | null, over: Partial<ReportRow> = {}): ReportRow => ({ organizationId: id, name: id, status: 'ACTIVE', commercialStatus: null, subscription: null, employees: 10, score, level: null, trend: null, change30d: null, change90d: null, clickRate: null, reportRate: null, trainingRate: null, coverage: null, calculatedOn: null, dataState: 'MEASURED', counts: null, population: null, measured: null, ...over });

describe('quartiles', () => {
  it('interpolates like a spreadsheet', () => {
    expect(quartiles([1, 2, 3, 4, 5])).toEqual({ p25: 2, median: 3, p75: 4 });
    expect(quartiles([10, 20])).toEqual({ p25: 12.5, median: 15, p75: 17.5 });
    expect(quartiles([7])).toEqual({ p25: 7, median: 7, p75: 7 });
    expect(quartiles([])).toEqual({ p25: null, median: null, p75: null });
  });
  it('does not depend on the order, and does not change its input', () => {
    const v = [5, 1, 4, 2, 3];
    expect(quartiles(v)).toEqual(quartiles([1, 2, 3, 4, 5]));
    expect(v).toEqual([5, 1, 4, 2, 3]);
  });
});

describe('aggregates', () => {
  it('shows no number at all below the minimum crowd', () => {
    const few = aggregates([row('a', 10), row('b', 20), row('c', 30), row('d', 40)]).find((m) => m.key === 'score')!;
    expect(few.suppressed).toBe(true);
    expect([few.p25, few.median, few.p75]).toEqual([null, null, null]);
    expect(few.n).toBe(4);
  });
  it('shows the quartiles from the minimum crowd, over the measured clients only', () => {
    const rows = [10, 20, 30, 40, 50].map((s, i) => row(`c${i}`, s)).concat(row('none', null));
    const m = aggregates(rows).find((x) => x.key === 'score')!;
    expect(m).toMatchObject({ suppressed: false, n: 5, p25: 20, median: 30, p75: 40 });
    expect(aggregates(rows).find((x) => x.key === 'clickRate')!.suppressed).toBe(true);
  });
});

describe('where a value stands against its peers', () => {
  const peers = [10, 20, 30, 40, 50];
  it('says nothing without a crowd or without a value', () => {
    expect(bandOf(5, [1, 2, 3, 4], true)).toBeNull();
    expect(bandOf(null, peers, true)).toBeNull();
    expect(MIN_PEERS).toBe(5);
  });
  it('for a LOWER-is-better metric (risk): low is best', () => {
    expect(bandOf(5, peers, true)).toBe('BEST_QUARTILE');
    expect(bandOf(25, peers, true)).toBe('ABOVE_MEDIAN');
    expect(bandOf(35, peers, true)).toBe('BELOW_MEDIAN');
    expect(bandOf(95, peers, true)).toBe('WORST_QUARTILE');
  });
  it('for a HIGHER-is-better metric (training): high is best', () => {
    expect(bandOf(95, peers, false)).toBe('BEST_QUARTILE');
    expect(bandOf(35, peers, false)).toBe('ABOVE_MEDIAN');
    expect(bandOf(25, peers, false)).toBe('BELOW_MEDIAN');
    expect(bandOf(5, peers, false)).toBe('WORST_QUARTILE');
  });
  it('has a sentence for each band', () => expect(Object.keys(BAND_LABEL)).toHaveLength(4));
});

describe('positions of every client', () => {
  it('compares each client with the OTHERS: its own figure never takes part', () => {
    const rows = [row('lowest', 5), ...[20, 30, 40, 50, 60].map((s, i) => row(`p${i}`, s))];
    const byId = Object.fromEntries(positions(rows).map((p) => [p.organizationId, p.bands]));
    expect(byId.lowest.score).toBe('BEST_QUARTILE');
    expect(byId.p4.score).toBe('WORST_QUARTILE');
  });
  it('gives no band to a client when the others are too few, however many clients there are in all', () => {
    const rows = [row('a', 1), row('b', 2), row('c', 3), row('d', 4), row('e', 5)];
    expect(positions(rows).every((p) => p.bands.score === null)).toBe(true);
  });
});
