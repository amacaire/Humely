import type { MetadataRoute } from 'next';

const SITE = 'https://humely.fr';

/* Public marketing pages only: the product itself is behind login and is not indexed. */
export default function sitemap(): MetadataRoute.Sitemap {
  const now = new Date();
  return ['/', '/fonctionnalites', '/produits/simulation', '/produits/sensibilisation', '/produits/risques-humains', '/produits/sentinel', '/tarification', '/faq', '/partenaire', '/contact', '/mentions-legales', '/rgpd', '/cgu'].map((path) => ({
    url: `${SITE}${path}`,
    lastModified: now,
    changeFrequency: 'monthly',
    priority: path === '/' ? 1 : 0.7,
  }));
}
