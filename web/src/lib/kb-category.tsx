import { BarChart3, BookOpen, FileText, FishingHook, GraduationCap, KeyRound, LockKeyhole, Mail, Rocket, Settings, Share2, ShieldAlert, ShieldCheck, Trophy, type LucideIcon } from 'lucide-react';

// Employee security-awareness categories (the public /learn library) and admin product-help categories
// (this centre) share the same free-text `category` column and the same icon lookup — the admin set
// mirrors the product's own area names (nav-groups.ts) so a help article's icon feels native to Humely
// rather than like a second, invented taxonomy.
const CATEGORY_ICONS: Record<string, LucideIcon> = {
  'Bases': ShieldCheck,
  'Email': Mail,
  'Mots de passe': KeyRound,
  'Réseaux sociaux': Share2,
  'Politique interne': FileText,
  'Prise en main': Rocket,
  'Campagnes': FishingHook,
  'Formations': GraduationCap,
  'Risque humain': ShieldAlert,
  'Cyber League': Trophy,
  'Rapports': BarChart3,
  'Organisation': Settings,
  'Compte & sécurité': LockKeyhole,
};

export function categoryIcon(category: string): LucideIcon {
  return CATEGORY_ICONS[category] ?? BookOpen;
}

/** For a single, non-iterated render (e.g. one article's own category badge): each branch returns a
 * statically-named icon directly, rather than rendering a variable holding a dynamically-picked component
 * (the React Compiler's rule against that — fine inside a `.map()`, not at a component's own top level). */
export function CategoryGlyph({ category, size = 16 }: { category: string; size?: number }) {
  switch (CATEGORY_ICONS[category]) {
    case ShieldCheck: return <ShieldCheck size={size} aria-hidden />;
    case Mail: return <Mail size={size} aria-hidden />;
    case KeyRound: return <KeyRound size={size} aria-hidden />;
    case Share2: return <Share2 size={size} aria-hidden />;
    case FileText: return <FileText size={size} aria-hidden />;
    case Rocket: return <Rocket size={size} aria-hidden />;
    case FishingHook: return <FishingHook size={size} aria-hidden />;
    case GraduationCap: return <GraduationCap size={size} aria-hidden />;
    case ShieldAlert: return <ShieldAlert size={size} aria-hidden />;
    case Trophy: return <Trophy size={size} aria-hidden />;
    case LockKeyhole: return <LockKeyhole size={size} aria-hidden />;
    case BarChart3: return <BarChart3 size={size} aria-hidden />;
    case Settings: return <Settings size={size} aria-hidden />;
    default: return <BookOpen size={size} aria-hidden />;
  }
}

/** Rough reading-time estimate (≈200 wpm) from an article's sanitized HTML body — no new field,
 * computed on the fly from content already in hand. */
export function estimateReadingMinutes(html: string): number {
  const words = html.replace(/<[^>]*>/g, ' ').trim().split(/\s+/).filter(Boolean).length;
  return Math.max(1, Math.round(words / 200));
}
