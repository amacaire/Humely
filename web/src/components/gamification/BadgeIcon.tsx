import { Award, Banknote, Brain, CalendarCheck, Cloud, Crosshair, Crown, Eye, FileCheck, Flame, GraduationCap, KeyRound, Lightbulb, Lock, MailCheck, Palette, Radar, Repeat, RotateCcw, ShieldCheck, Shield, Sparkles, Sprout, Swords, Target, TrendingUp, Users, VenetianMask, Zap, type LucideIcon } from 'lucide-react';

const ICONS: Record<string, LucideIcon> = {
  award: Award, banknote: Banknote, brain: Brain, 'calendar-check': CalendarCheck, cloud: Cloud, crosshair: Crosshair, crown: Crown, eye: Eye, 'file-check': FileCheck, flame: Flame,
  'graduation-cap': GraduationCap, 'key-round': KeyRound, lightbulb: Lightbulb, lock: Lock, 'mail-check': MailCheck, palette: Palette, radar: Radar, repeat: Repeat, 'rotate-ccw': RotateCcw,
  'shield-check': ShieldCheck, shield: Shield, sparkles: Sparkles, sprout: Sprout, swords: Swords, target: Target, 'trending-up': TrendingUp, users: Users, 'venetian-mask': VenetianMask, zap: Zap,
};

export const RARITY_STYLE: Record<string, { label: string; ring: string; bg: string; text: string }> = {
  COMMON: { label: 'Commun', ring: 'ring-slate-200 dark:ring-slate-700', bg: 'bg-slate-100 dark:bg-slate-800', text: 'text-slate-600 dark:text-slate-400' },
  UNCOMMON: { label: 'Peu commun', ring: 'ring-emerald-200', bg: 'bg-emerald-50', text: 'text-emerald-700' },
  RARE: { label: 'Rare', ring: 'ring-violet-200', bg: 'bg-violet-50', text: 'text-violet-700' },
  LEGENDARY: { label: 'Légendaire', ring: 'ring-amber-300', bg: 'bg-gradient-to-br from-amber-50 to-orange-100', text: 'text-amber-700' },
};

export function BadgeIcon({ name, size = 22, className }: { name: string; size?: number; className?: string }) {
  const Icon = ICONS[name] ?? Award;
  return <Icon size={size} aria-hidden className={className} />;
}
