// Pure module (Vitest-testable): where the explanation bubble of a clue goes. On a wide screen it sits in the free column beside the message,
// level with the first line of the clue, its arrow pointing back at the message; where there is no such column (a tablet, a phone) it opens just
// under the clue, its arrow pointing up at it. Coordinates are those of the reading pane (the bubble is positioned inside it).

export type Placement =
  | { side: 'right'; top: number; left: number; width: number; arrow: number }
  | { side: 'below'; top: number; left: number; width: number; arrow: number }
  /** The clue is tall (the whole message): the bubble lies over its top, without an arrow. */
  | { side: 'over'; top: number; left: number; width: number; arrow: number };

type Box = { top: number; left: number; right: number; bottom: number };

/** Gap between the message and the bubble, and the distance of the arrow's tip from the bubble's top edge when the bubble is beside the clue. */
export const BUBBLE_GAP = 24;
export const ARROW_FROM_TOP = 44;
const EDGE = 12;
const WIDTHS = [384, 352];
const BELOW_MAX = 440;
const TALL = 280;

export function placeBubble(input: { frame: Box; anchorY: number; pane: { width: number }; card: { right: number }; rail: boolean }): Placement {
  const { frame, anchorY, pane, card, rail } = input;
  if (rail) {
    for (const width of WIDTHS) {
      const left = card.right + BUBBLE_GAP;
      if (left + width <= pane.width - 8) {
        const top = Math.max(8, anchorY - ARROW_FROM_TOP);
        return { side: 'right', top, left, width, arrow: Math.min(Math.max(anchorY - top, 24), 120) };
      }
    }
  }
  const width = Math.min(BELOW_MAX, Math.max(240, pane.width - EDGE * 2));
  const centre = (frame.left + frame.right) / 2;
  const left = Math.min(Math.max(EDGE, centre - width / 2), Math.max(EDGE, pane.width - width - EDGE));
  if (frame.bottom - frame.top > TALL) return { side: 'over', top: frame.top + 16, left, width, arrow: 0 };
  return { side: 'below', top: frame.bottom + 16, left, width, arrow: Math.min(Math.max(centre - left, 28), width - 28) };
}

/**
 * The scroll position that shows both the clue and its bubble, moving as little as possible. All values are in the scrolling area's own
 * coordinates (distance from the top of its content). `marginTop` leaves room for what floats over the top (a sticky bar), `marginBottom` for
 * what floats over the bottom. When the bubble is taller than what is visible, its top and the clue win over its bottom.
 */
export function scrollTarget(input: { scroll: number; view: number; clue: { top: number; bottom: number }; bubble: { top: number; bottom: number }; marginTop: number; marginBottom: number }): number {
  const { scroll, view, clue, bubble, marginTop, marginBottom } = input;
  const lowest = Math.max(clue.bottom + marginBottom - view, bubble.bottom + marginBottom - view); // least scroll that shows their bottoms
  const highest = Math.min(clue.top - marginTop, bubble.top - 8 - marginTop); // most scroll that still shows their tops
  const target = lowest <= highest ? Math.min(Math.max(scroll, lowest), highest) : highest;
  return Math.max(0, Math.round(target));
}
