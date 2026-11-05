import { trendBySendDay } from './trend';

const row = (sentAt: string, flags: Partial<{ clicked: boolean; submitted: boolean; reported: boolean }> = {}) => ({ sentAt, clicked: false, submitted: false, reported: false, ...flags });

describe('trendBySendDay', () => {
  it('counts what people did with the e-mail on its SEND day, whenever they acted (sent on D-3, clicked on D)', () => {
    // The audit scenario: 6 people, sent the same day; 2 clicked, 1 submitted, 1 reported — all on later days.
    const rows = [
      row('2026-10-17T09:00:00Z', { clicked: true }),
      row('2026-10-17T09:00:00Z'),
      row('2026-10-17T09:00:01Z', { clicked: true, submitted: true }),
      row('2026-10-17T09:00:01Z', { reported: true }),
      row('2026-10-17T09:00:02Z'),
      row('2026-10-17T09:00:02Z'),
    ];
    expect(trendBySendDay(rows)).toEqual([{ date: '2026-10-17', sent: 6, clickRate: 0.333, submissionRate: 0.167, reportRate: 0.167 }]);
  });

  it('never exceeds 100 %, even when a small send lands on the day a large earlier one gets its clicks', () => {
    const big = Array.from({ length: 10 }, (_, i) => row('2026-10-01T08:00:00Z', { clicked: i < 5 }));
    const small = [row('2026-10-02T08:00:00Z')];
    const points = trendBySendDay([...big, ...small]);
    expect(points).toEqual([
      { date: '2026-10-01', sent: 10, clickRate: 0.5, submissionRate: 0, reportRate: 0 },
      { date: '2026-10-02', sent: 1, clickRate: 0, submissionRate: 0, reportRate: 0 },
    ]);
    expect(points.every((p) => p.clickRate <= 1)).toBe(true);
  });

  it('orders days chronologically and leaves days without sends out', () => {
    expect(trendBySendDay([row('2026-10-05T10:00:00Z'), row('2026-10-03T10:00:00Z', { clicked: true })]).map((p) => p.date)).toEqual(['2026-10-03', '2026-10-05']);
    expect(trendBySendDay([])).toEqual([]);
  });

  it('uses UTC calendar days', () => {
    expect(trendBySendDay([row('2026-10-03T23:30:00Z'), row('2026-10-04T00:30:00Z')]).map((p) => p.date)).toEqual(['2026-10-03', '2026-10-04']);
  });
});

describe('trendBySendDay in the organisation time zone (T7)', () => {
  it('a simulation sent at 00:30 in Paris belongs to that Paris day, not to the previous UTC one', () => {
    const rows = [
      { sentAt: '2026-10-31T23:30:00Z', clicked: true, submitted: false, reported: false }, // 1 Nov, 00:30 in Paris
      { sentAt: '2026-10-31T21:00:00Z', clicked: false, submitted: false, reported: false }, // 31 Oct, 22:00 in Paris
    ];
    expect(trendBySendDay(rows, 'Europe/Paris').map((p) => `${p.date}:${p.sent}`)).toEqual(['2026-10-31:1', '2026-11-01:1']);
    expect(trendBySendDay(rows).map((p) => `${p.date}:${p.sent}`)).toEqual(['2026-10-31:2']);
  });
});
