import { isUsable, median, reliabilityOf, SAMPLE_POLICY, wilsonInterval } from './reliability';

describe('reliability — statistical, never confused with confidentiality', () => {
  it('draws the three bands at the documented sample sizes', () => {
    expect(SAMPLE_POLICY).toEqual({ insufficientBelow: 10, reliableFrom: 30 });
    expect(reliabilityOf(0)).toBe('insufficient');
    expect(reliabilityOf(3)).toBe('insufficient');
    expect(reliabilityOf(9)).toBe('insufficient');
    expect(reliabilityOf(10)).toBe('indicative');
    expect(reliabilityOf(29)).toBe('indicative');
    expect(reliabilityOf(30)).toBe('reliable');
    expect(reliabilityOf(500)).toBe('reliable');
  });

  it('treats a non-finite sample as insufficient rather than trusting it', () => {
    expect(reliabilityOf(Number.NaN)).toBe('insufficient');
    expect(isUsable(Number.NaN)).toBe(false);
  });

  it('the confidentiality threshold (people) and the reliability threshold (sends) are different quantities', () => {
    // 6 people who each received ONE simulation: publishable (6 >= 5 people) and statistically thin (6 sends < 10).
    const people = 6;
    const confidentialityThreshold = 5;
    expect(people >= confidentialityThreshold).toBe(true);
    expect(isUsable(people)).toBe(false);
  });

  describe('wilsonInterval', () => {
    it('contains the observed rate and stays within [0, 1]', () => {
      for (const [k, n] of [[0, 3], [1, 3], [3, 3], [21, 107], [2, 68], [50, 100]] as const) {
        const w = wilsonInterval(k, n)!;
        expect(w.low).toBeGreaterThanOrEqual(0);
        expect(w.high).toBeLessThanOrEqual(1);
        expect(w.low).toBeLessThanOrEqual(k / n + 1e-9);
        expect(w.high).toBeGreaterThanOrEqual(k / n - 1e-9);
      }
    });
    it('is wide on a small sample and narrow on a large one', () => {
      const small = wilsonInterval(1, 3)!;
      const large = wilsonInterval(100, 300)!;
      expect(small.high - small.low).toBeGreaterThan(0.5);
      expect(large.high - large.low).toBeLessThan(0.12);
    });
    it('matches a known value (21 of 107 ≈ 13 %–28 %)', () => {
      const w = wilsonInterval(21, 107)!;
      expect(Math.round(w.low * 100)).toBe(13);
      expect(Math.round(w.high * 100)).toBe(28);
    });
    it('is null without observations or with an impossible count', () => {
      expect(wilsonInterval(0, 0)).toBeNull();
      expect(wilsonInterval(5, 3)).toBeNull();
      expect(wilsonInterval(-1, 3)).toBeNull();
    });
  });

  it('median: middle value, mean of the two middles, null when empty', () => {
    expect(median([])).toBeNull();
    expect(median([5])).toBe(5);
    expect(median([9, 1, 5])).toBe(5);
    expect(median([1, 2, 3, 10])).toBe(2.5);
  });
});
