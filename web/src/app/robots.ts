import type { MetadataRoute } from 'next';

import { SITE_URL as SITE } from '../lib/site';

/**
 * Allow-list, not a block-list: the product itself (dashboard, campaigns, settings, admin, and every
 * other page behind login) has no single URL prefix to disallow — Next's route groups like `(app)` don't
 * add a path segment, so those pages sit directly at the root alongside the marketing site. Blocking them
 * one by one would silently stop protecting a new authenticated page the moment someone adds it. Allowing
 * only the known-public marketing pages and disallowing everything else is the version that stays correct
 * by default as the product grows, exactly mirroring sitemap.ts's own "public marketing pages only" list.
 */
export default function robots(): MetadataRoute.Robots {
  return {
    rules: {
      userAgent: '*',
      allow: ['/$', '/fonctionnalites$', '/produits/', '/conformite$', '/conformite/', '/tarification$', '/ressources$', '/ressources/', '/faq$', '/partenaire$', '/contact$', '/mentions-legales$', '/rgpd$', '/cgu$', '/icon.png$', '/apple-icon.png$', '/opengraph-image.png$'],
      // Everything not allowed above is closed — including /partage/ (the read-only space shared with a client's executive).
      disallow: '/',
    },
    sitemap: `${SITE}/sitemap.xml`,
  };
}
