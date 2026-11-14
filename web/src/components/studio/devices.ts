export type DeviceId = 'desktop' | 'tablet' | 'mobile';

/** The viewport each device class is previewed at. The breakpoints of the rendered page (≤ 640 mobile, 641–1023 tablet, ≥ 1024 desktop)
 * sit between these, so each preset lands squarely inside its own class. */
export const DEVICE_PRESETS: Record<DeviceId, { label: string; width: number; height: number }> = {
  desktop: { label: 'Ordinateur', width: 1280, height: 800 },
  tablet: { label: 'Tablette', width: 820, height: 1024 },
  mobile: { label: 'Mobile', width: 390, height: 844 },
};

export const MIN_FRAME_WIDTH = 320;
export const MAX_FRAME_WIDTH = 1440;

/** Which device class a given width falls in (what the page's media queries will treat it as). */
export const deviceOfWidth = (width: number): DeviceId => (width <= 640 ? 'mobile' : width <= 1023 ? 'tablet' : 'desktop');
