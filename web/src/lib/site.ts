// The public origin of the marketing site: one definition for canonical/Open Graph URLs (app/layout.tsx), the sitemap and robots.txt.
// Defaults to the domain already declared in the sitemap; override with NEXT_PUBLIC_SITE_URL at build time (e.g. a staging host).
export const SITE_URL = (process.env.NEXT_PUBLIC_SITE_URL || 'https://humely.fr').replace(/\/+$/, '');
