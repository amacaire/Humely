import { KeyRound, type LucideIcon } from 'lucide-react';

/** The free tools and guides of the "Ressources" section: one entry per page, shared by the header menu, the mobile menu, the hub and the footer. */
export const RESOURCES: { href: string; name: string; tagline: string; icon: LucideIcon; accent: string }[] = [
  { href: '/ressources/testeur-de-mot-de-passe', name: 'Testeur de mot de passe', tagline: 'Gratuit, sans inscription : analysé dans votre navigateur', icon: KeyRound, accent: 'text-indigo-600' },
];
