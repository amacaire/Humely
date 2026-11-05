import { describe, expect, it } from 'vitest';
import { thumbnailFocus } from './thumbnail-focus';

describe('thumbnailFocus', () => {
  it('leaves a render that already fills the frame unchanged', () => {
    expect(thumbnailFocus([{ left: 0, top: 0, right: 1000, bottom: 650 }], 1000, 700)).toBeNull();
  });
  it('has nothing to frame when there is no content', () => {
    expect(thumbnailFocus([], 1000, 700)).toBeNull();
  });
  it('zooms onto a short line in the top-left corner, within the zoom cap', () => {
    const f = thumbnailFocus([{ left: 8, top: 8, right: 120, bottom: 24 }], 1000, 700)!;
    expect(f.zoom).toBe(2.6);
    expect(f.x).toBe(0);
    expect(f.y).toBe(0);
  });
  it('never shows past the edges of the render', () => {
    const f = thumbnailFocus([{ left: 400, top: 300, right: 600, bottom: 340 }], 1000, 700)!;
    expect(f.x).toBeLessThanOrEqual(0);
    expect(f.x).toBeGreaterThanOrEqual(1000 - 1000 * f.zoom);
    expect(f.y).toBeGreaterThanOrEqual(700 - 700 * f.zoom);
    // The content is centred horizontally.
    expect(500 * f.zoom + f.x).toBeCloseTo(500);
  });
});
