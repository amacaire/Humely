// The performance governor of the sign-in backdrop (components/auth/aura-flow.ts). A shader that is cheap for a graphics chip is not cheap for a processor
// drawing it alone, and a page that stutters is worse than a page that is still. So the engine reports how long each frame took and this decides, from the
// last stretch of frames, whether to keep going, draw at a lower resolution, or stop where it is. Pure: no DOM, no clock of its own, so it is tested exactly.

export type GovernorOptions = {
  /** Resolution multipliers, best first (canvas pixels per CSS pixel). */
  levels: readonly number[];
  /** Frames before this time (ms since the start) are ignored: the first frames pay for compilation and layout. */
  warmupMs: number;
  /** How many frames make a verdict. */
  window: number;
  /** An average frame slower than this (ms) is « slow ». 26 ms is below 40 images a second. */
  slowMs: number;
};

export const DEFAULT_GOVERNOR: GovernorOptions = { levels: [0.6, 0.45, 0.32], warmupMs: 800, window: 36, slowMs: 26 };

export type Verdict = { action: 'keep' | 'downscale' | 'stop'; level: number };

export function createGovernor(options: GovernorOptions = DEFAULT_GOVERNOR) {
  let level = 0;
  let frames: number[] = [];
  return {
    get scale() { return options.levels[level]; },
    /** One frame took `delta` ms; `since` ms have passed since the engine started. A pause (a hidden tab, a long task) is not a slow frame: it is ignored. */
    push(delta: number, since: number): Verdict {
      if (since < options.warmupMs || delta <= 0 || delta > 500) return { action: 'keep', level };
      frames.push(delta);
      if (frames.length < options.window) return { action: 'keep', level };
      const average = frames.reduce((sum, value) => sum + value, 0) / frames.length;
      frames = [];
      if (average <= options.slowMs) return { action: 'keep', level };
      if (level < options.levels.length - 1) { level += 1; return { action: 'downscale', level }; }
      return { action: 'stop', level };
    },
  };
}
