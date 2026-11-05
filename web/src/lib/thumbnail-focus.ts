export type Box = { left: number; top: number; right: number; bottom: number };
export type Focus = { zoom: number; x: number; y: number };

/** Below this, zooming in would barely change anything: the render is shown as is. */
const MIN_ZOOM = 1.3;
/** Above this, a single short line would turn into a poster — the miniature must stay a miniature. */
const MAX_ZOOM = 2.6;
const PAD = 24;

/**
 * Where a thumbnail should look. A template whose content only fills a small corner of the frame (a short test e-mail,
 * one line of text) renders as an almost blank miniature at thumbnail scale; this frames the area that actually holds
 * something — text, images, form fields — instead. It never invents anything: the miniature is still the real render,
 * just zoomed onto its content and kept inside the rendered area (no empty band shown past its edges).
 * `boxes`: the rectangles of the visible content, in the render's own coordinates. Null: show the render unchanged.
 */
export function thumbnailFocus(boxes: Box[], width: number, height: number): Focus | null {
  if (boxes.length === 0) return null;
  const left = Math.max(0, Math.min(...boxes.map((b) => b.left)) - PAD);
  const top = Math.max(0, Math.min(...boxes.map((b) => b.top)) - PAD);
  const right = Math.min(width, Math.max(...boxes.map((b) => b.right)) + PAD);
  const bottom = Math.min(height, Math.max(...boxes.map((b) => b.bottom)) + PAD);
  if (right <= left || bottom <= top) return null;
  const zoom = Math.min(MAX_ZOOM, width / (right - left), height / (bottom - top));
  if (zoom < MIN_ZOOM) return null;
  // Centre the content horizontally, keep its top near the top, then clamp so the frame stays inside the render.
  const clamp = (v: number, min: number) => Math.min(0, Math.max(min, v));
  const x = clamp(width / 2 - ((left + right) / 2) * zoom, width - width * zoom);
  const y = clamp(-top * zoom, height - height * zoom);
  return { zoom, x: x + 0, y: y + 0 }; // + 0: no "-0" offsets
}
