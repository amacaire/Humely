import type { MetadataRoute } from 'next';

import { SITE_URL as SITE } from '../lib/site';

/* Public marketing pages only: the product itself is behind login and is not indexed. */
export default function sitemap(): MetadataRoute.Sitemap {
  const now = new Date();
  return ['/', '/fonctionnalites', '/produits/simulation', '/produits/sensibilisation', '/produits/risques-humains', '/produits/sentinel', '/conformite', '/conformite/nis2', '/conformite/rgpd', '/conformite/iso-27001', '/tarification', '/ressources', '/ressources/testeur-de-mot-de-passe', '/faq', '/partenaire', '/contact', '/mentions-legales', '/rgpd', '/cgu'].map((path) => ({
    url: `${SITE}${path}`,
    lastModified: now,
    changeFrequency: 'monthly',
    priority: path === '/' ? 1 : 0.7,
  }));
}
