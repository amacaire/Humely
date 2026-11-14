import { describe, expect, it } from 'vitest';
import { MARKETING_ASSETS, getAsset, type AssetKey } from './marketing-assets';

describe('marketing asset registry', () => {
  it('reads the real size of a captured JPEG from its header', () => {
    const a = getAsset('hero-indices');
    expect(a).not.toBeNull();
    expect(a!.width).toBeGreaterThan(1000);
    expect(a!.height).toBeGreaterThan(1000);
    expect(a!.src).toBe('/marketing/hero-indices.jpg');
  });

  it('returns either null (file absent) or a usable size, for every declared slot', () => {
    for (const key of Object.keys(MARKETING_ASSETS) as AssetKey[]) {
      const a = getAsset(key);
      if (a) {
        expect(a.width).toBeGreaterThan(0);
        expect(a.height).toBeGreaterThan(0);
      } else {
        expect(a).toBeNull();
      }
    }
  });

  it('gives every slot a descriptive alt text and a caption that says it is a real capture or an export', () => {
    for (const def of Object.values(MARKETING_ASSETS)) {
      expect(def.alt.length).toBeGreaterThan(20);
      expect(def.caption).toMatch(/Capture de l’application|rapport exporté/i);
    }
  });
});
