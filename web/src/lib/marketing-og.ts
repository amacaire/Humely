// Shared Open Graph image of the marketing pages. Each page that defines its own `openGraph` replaces (never merges with)
// a file-based opengraph-image from a parent segment, so the image is listed explicitly wherever `openGraph` is set.
// The file is the brand's own 1200x630 preview (web/public/brand/opengraph-preview.png).
export const OG_IMAGES = [
  { url: '/brand/opengraph-preview.png', width: 1200, height: 630, alt: 'Humely : réduisez le risque humain avant qu’il ne devienne une attaque. Sensibilisation cybersécurité pour les PME.' },
];
