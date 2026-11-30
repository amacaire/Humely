import { describe, expect, it } from 'vitest';
import { createGovernor, DEFAULT_GOVERNOR } from './aura-quality';

const feed = (governor: ReturnType<typeof createGovernor>, delta: number, count: number, since = 2000) => {
  let last = { action: 'keep' as string, level: 0 };
  for (let i = 0; i < count; i += 1) last = governor.push(delta, since + i * delta);
  return last;
};

describe('aura governor', () => {
  it('keeps the best resolution while frames are fast', () => {
    const governor = createGovernor();
    expect(feed(governor, 16.7, 200).action).toBe('keep');
    expect(governor.scale).toBe(DEFAULT_GOVERNOR.levels[0]);
  });
  it('ignores the warm-up, a pause and nonsense deltas', () => {
    const governor = createGovernor();
    expect(feed(governor, 200, 100, 0).action).toBe('keep'); // before the warm-up ends
    expect(governor.push(900, 3000).action).toBe('keep'); // a hidden tab coming back
    expect(governor.push(-4, 3000).action).toBe('keep');
  });
  it('steps down one level at a time when frames are slow, then stops', () => {
    const governor = createGovernor();
    expect(feed(governor, 40, DEFAULT_GOVERNOR.window)).toEqual({ action: 'downscale', level: 1 });
    expect(governor.scale).toBe(DEFAULT_GOVERNOR.levels[1]);
    expect(feed(governor, 40, DEFAULT_GOVERNOR.window)).toEqual({ action: 'downscale', level: 2 });
    expect(feed(governor, 40, DEFAULT_GOVERNOR.window).action).toBe('stop');
  });
  it('gives each level a fresh verdict: a slow stretch followed by fast frames recovers', () => {
    const governor = createGovernor();
    feed(governor, 40, DEFAULT_GOVERNOR.window);
    expect(feed(governor, 12, DEFAULT_GOVERNOR.window * 3).action).toBe('keep');
    expect(governor.scale).toBe(DEFAULT_GOVERNOR.levels[1]);
  });
});
