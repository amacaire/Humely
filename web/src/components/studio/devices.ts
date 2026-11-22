export type DeviceId = 'desktop' | 'tablet' | 'mobile';
export type StudioKind = 'page' | 'email';

/** The viewport each device class is previewed at. The breakpoints of the rendered page (≤ 640 mobile, 641–1023 tablet, ≥ 1024 desktop)
 * sit between these, so each preset lands squarely inside its own class. */
export const DEVICE_PRESETS: Record<DeviceId, { label: string; width: number; height: number }> = {
  desktop: { label: 'Ordinateur', width: 1280, height: 800 },
  tablet: { label: 'Tablette', width: 820, height: 1024 },
  mobile: { label: 'Mobile', width: 390, height: 844 },
};

export const MIN_FRAME_WIDTH = 320;
export const MAX_FRAME_WIDTH = 1440;

/** The width an e-mail is previewed at on a computer: the reading pane of a mail client, not a whole monitor — a 600 px message shown in a
 * 1280 px frame is scaled down to a third of its size and nothing on it can be read. */
export const EMAIL_PANE_WIDTH = 760;

/** The presets of a kind. A page is previewed as a browser window; an e-mail as the reading pane of a mail client (see EMAIL_PANE_WIDTH). */
export const presetsFor = (kind: StudioKind) => (kind === 'email' ? { ...DEVICE_PRESETS, desktop: { ...DEVICE_PRESETS.desktop, width: EMAIL_PANE_WIDTH } } : DEVICE_PRESETS);

/** The devices offered for a kind. An e-mail has no tablet of its own: from 641 px up it is the same message in a wider pane (the width handle covers anything in between). */
export const devicesFor = (kind: StudioKind): DeviceId[] => (kind === 'email' ? ['desktop', 'mobile'] : ['desktop', 'tablet', 'mobile']);

/** Which device class a given width falls in (what the page's media queries will treat it as). */
export const deviceOfWidth = (width: number, kind: StudioKind = 'page'): DeviceId => (width <= 640 ? 'mobile' : kind === 'email' || width > 1023 ? 'desktop' : 'tablet');

/** The width to open the preview at: the kind's desktop preset, or — on a phone — the phone's own width, so the message is read at its real size. */
export const initialFrame = (kind: StudioKind, viewportWidth: number): { width: number; device: DeviceId } => {
  if (viewportWidth <= 640) return { width: Math.max(MIN_FRAME_WIDTH, Math.round(viewportWidth - 24)), device: 'mobile' };
  return { width: presetsFor(kind).desktop.width, device: 'desktop' };
};
