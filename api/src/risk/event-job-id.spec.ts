import { eventJobDelay, eventJobId } from './event-job-id';

const ORG = '11111111-1111-1111-1111-111111111111';
const W = 20_000;
const at = (ms: number) => new Date(ms);

describe('eventJobId / eventJobDelay (audit 2026-12-10)', () => {
  it('events of the same window share one job: one calculation per burst', () => {
    const base = 1_000_000 * W;
    expect(eventJobId(ORG, at(base + 1), W)).toBe(eventJobId(ORG, at(base + W - 1), W));
  });

  it('an event after the window gets a new job — never swallowed by a job that is running or has failed', () => {
    const base = 1_000_000 * W;
    expect(eventJobId(ORG, at(base + W), W)).not.toBe(eventJobId(ORG, at(base + W - 1), W));
  });

  it('the job starts right after its window ends, so it reads every event of the window', () => {
    const base = 1_000_000 * W;
    for (const offset of [0, 1, 7_500, W - 1]) {
      const now = base + offset;
      const startsAt = now + eventJobDelay(at(now), W);
      expect(startsAt).toBe(base + W);
      expect(eventJobDelay(at(now), W)).toBeGreaterThanOrEqual(1);
    }
  });

  it('two organisations never share an id', () => {
    expect(eventJobId(ORG, at(5), W)).not.toBe(eventJobId('22222222-2222-2222-2222-222222222222', at(5), W));
  });

  it('a zero or negative window (bad configuration) still yields a usable id and delay', () => {
    expect(eventJobId(ORG, at(123), 0)).toBe(`risk-${ORG}-event-123`);
    expect(eventJobDelay(at(123), -5)).toBe(1);
  });
});
