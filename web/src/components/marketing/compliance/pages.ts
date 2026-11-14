import { Landmark, Lock, Scale } from 'lucide-react';

/** The three frameworks of the "Conformité" space, in the order they are shown everywhere (menu, footer, hub).
 * Kept out of the client component that renders the menu so server pages can import it too. */
export const COMPLIANCE_PAGES = [
  { href: '/conformite/nis2', name: 'NIS2', tagline: 'Gouvernance, formation et suivi du risque humain', icon: Landmark, accent: 'text-violet-600' },
  { href: '/conformite/rgpd', name: 'RGPD', tagline: 'Sécurité des données et sensibilisation du personnel', icon: Scale, accent: 'text-emerald-600' },
  { href: '/conformite/iso-27001', name: 'ISO 27001', tagline: 'Compétence, sensibilisation et mesure dans votre SMSI', icon: Lock, accent: 'text-indigo-600' },
] as const;
