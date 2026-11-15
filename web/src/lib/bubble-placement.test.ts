import { describe, expect, it } from 'vitest';
import { ARROW_FROM_TOP, BUBBLE_GAP, placeBubble } from './bubble-placement';

const frame = { top: 200, left: 300, right: 420, bottom: 224 };

describe('placeBubble', () => {
  it('goes beside the message, level with the clue, when there is a free column', () => {
    const p = placeBubble({ frame, anchorY: 212, pane: { width: 1280 }, card: { right: 840 }, rail: true });
    expect(p.side).toBe('right');
    expect(p.left).toBe(840 + BUBBLE_GAP);
    expect(p.top).toBe(212 - ARROW_FROM_TOP);
    expect(p.top + p.arrow).toBe(212); // the arrow's tip is on the clue's line
  });

  it('takes the narrower width when the column is tight, and goes below when even that does not fit', () => {
    const tight = placeBubble({ frame, anchorY: 212, pane: { width: 1240 }, card: { right: 840 }, rail: true });
    expect(tight.side === 'right' && tight.width).toBe(352);
    const none = placeBubble({ frame, anchorY: 212, pane: { width: 1000 }, card: { right: 800 }, rail: true });
    expect(none.side).toBe('below');
  });

  it('opens right under the clue, arrow pointing at it, where there is no column (tablet, phone)', () => {
    const p = placeBubble({ frame, anchorY: 212, pane: { width: 390 }, card: { right: 378 }, rail: false });
    expect(p.side).toBe('below');
    expect(p.top).toBe(224 + 16);
    expect(p.left).toBeGreaterThanOrEqual(12);
    expect(p.left + p.width).toBeLessThanOrEqual(390 - 12);
    expect(p.left + p.arrow).toBe(350); // the clue's centre (360), kept inside the bubble's own corners
  });

  it('never leaves the pane, even for a clue at the very edge', () => {
    const p = placeBubble({ frame: { top: 50, left: 360, right: 388, bottom: 70 }, anchorY: 60, pane: { width: 390 }, card: { right: 378 }, rail: false });
    expect(p.left + p.width).toBeLessThanOrEqual(390);
    expect(p.arrow).toBeLessThanOrEqual(p.width - 28);
  });

  it('a tall clue (the whole message) has its bubble over the top of it, without an arrow', () => {
    const p = placeBubble({ frame: { top: 100, left: 12, right: 378, bottom: 1500 }, anchorY: 116, pane: { width: 390 }, card: { right: 378 }, rail: false });
    expect(p.side).toBe('over');
  });
});

import { scrollTarget } from './bubble-placement';

describe('scrollTarget', () => {
  const base = { view: 600, marginTop: 0, marginBottom: 16 };

  it('does not move when the clue and its bubble are already in view', () => {
    expect(scrollTarget({ ...base, scroll: 0, clue: { top: 200, bottom: 224 }, bubble: { top: 156, bottom: 560 } })).toBe(0);
  });

  it('scrolls down just enough to show the whole bubble, keeping the clue in view', () => {
    const y = scrollTarget({ ...base, scroll: 0, clue: { top: 500, bottom: 524 }, bubble: { top: 456, bottom: 860 } });
    expect(y).toBe(276); // the bubble's bottom (860) + 16 margin − 600 of view
    expect(500 - y).toBeGreaterThanOrEqual(0); // the clue is still on screen
  });

  it('scrolls up when the clue is above the visible area', () => {
    expect(scrollTarget({ ...base, scroll: 900, clue: { top: 300, bottom: 324 }, bubble: { top: 256, bottom: 660 } })).toBe(248);
  });

  it('when the bubble is taller than the view, the clue and the top of the bubble win', () => {
    const y = scrollTarget({ ...base, scroll: 0, clue: { top: 700, bottom: 724 }, bubble: { top: 656, bottom: 1400 } });
    expect(y).toBe(648); // bubble top − 8
  });

  it('never goes above the start of the content', () => {
    expect(scrollTarget({ ...base, scroll: 0, clue: { top: 20, bottom: 40 }, bubble: { top: 8, bottom: 400 } })).toBe(0);
  });
});
