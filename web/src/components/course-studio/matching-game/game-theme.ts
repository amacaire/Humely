import { Clock, Crown, Euro, Eye, Gauge, Handshake, Lock, Mail, Phone, Route, Sparkles, TriangleAlert, type LucideIcon } from 'lucide-react';
import type { MatchIcon, MatchTone } from '../../../lib/course-content';

/** The icons an author can give a mechanism (lib/course-content.ts#MATCH_ICONS). Indexed directly where rendered, as in item-icons.ts. */
export const MATCH_ICON: Record<MatchIcon, LucideIcon> = {
  clock: Clock, crown: Crown, lock: Lock, gauge: Gauge, handshake: Handshake, sparkles: Sparkles, alert: TriangleAlert, route: Route, eye: Eye, mail: Mail, phone: Phone, euro: Euro,
};

/** One colour per mechanism. Every class is written out in full (Tailwind only keeps classes it can read as plain text). */
export type Tone = {
  /** A pale surface in this colour, and its text. */
  soft: string; text: string; border: string;
  /** A strong surface (icon tile, badge) and the gradient behind it. */
  solid: string; grad: string;
  /** A coloured edge for a linked extract, and the ring of a drop target. */
  edge: string; ring: string;
};

export const TONE: Record<MatchTone, Tone> = {
  rose: { soft: 'bg-rose-50 dark:bg-rose-500/10', text: 'text-rose-700 dark:text-rose-300', border: 'border-rose-200 dark:border-rose-500/30', solid: 'bg-rose-600', grad: 'from-rose-500 to-pink-600', edge: 'border-l-rose-500', ring: 'ring-rose-400' },
  violet: { soft: 'bg-violet-50 dark:bg-violet-500/10', text: 'text-violet-700 dark:text-violet-300', border: 'border-violet-200 dark:border-violet-500/30', solid: 'bg-violet-600', grad: 'from-violet-500 to-purple-600', edge: 'border-l-violet-500', ring: 'ring-violet-400' },
  indigo: { soft: 'bg-indigo-50 dark:bg-indigo-500/10', text: 'text-indigo-700 dark:text-indigo-300', border: 'border-indigo-200 dark:border-indigo-500/30', solid: 'bg-indigo-600', grad: 'from-indigo-500 to-blue-600', edge: 'border-l-indigo-500', ring: 'ring-indigo-400' },
  amber: { soft: 'bg-amber-50 dark:bg-amber-500/10', text: 'text-amber-800 dark:text-amber-300', border: 'border-amber-200 dark:border-amber-500/30', solid: 'bg-amber-600', grad: 'from-amber-500 to-orange-600', edge: 'border-l-amber-500', ring: 'ring-amber-400' },
  emerald: { soft: 'bg-emerald-50 dark:bg-emerald-500/10', text: 'text-emerald-800 dark:text-emerald-300', border: 'border-emerald-200 dark:border-emerald-500/30', solid: 'bg-emerald-600', grad: 'from-emerald-500 to-teal-600', edge: 'border-l-emerald-500', ring: 'ring-emerald-400' },
  fuchsia: { soft: 'bg-fuchsia-50 dark:bg-fuchsia-500/10', text: 'text-fuchsia-700 dark:text-fuchsia-300', border: 'border-fuchsia-200 dark:border-fuchsia-500/30', solid: 'bg-fuchsia-600', grad: 'from-fuchsia-500 to-purple-600', edge: 'border-l-fuchsia-500', ring: 'ring-fuchsia-400' },
  orange: { soft: 'bg-orange-50 dark:bg-orange-500/10', text: 'text-orange-800 dark:text-orange-300', border: 'border-orange-200 dark:border-orange-500/30', solid: 'bg-orange-600', grad: 'from-orange-500 to-red-500', edge: 'border-l-orange-500', ring: 'ring-orange-400' },
  sky: { soft: 'bg-sky-50 dark:bg-sky-500/10', text: 'text-sky-800 dark:text-sky-300', border: 'border-sky-200 dark:border-sky-500/30', solid: 'bg-sky-600', grad: 'from-sky-500 to-cyan-600', edge: 'border-l-sky-500', ring: 'ring-sky-400' },
  teal: { soft: 'bg-teal-50 dark:bg-teal-500/10', text: 'text-teal-800 dark:text-teal-300', border: 'border-teal-200 dark:border-teal-500/30', solid: 'bg-teal-600', grad: 'from-teal-500 to-emerald-600', edge: 'border-l-teal-500', ring: 'ring-teal-400' },
  slate: { soft: 'bg-slate-100 dark:bg-slate-800', text: 'text-slate-700 dark:text-slate-300', border: 'border-slate-200 dark:border-slate-700', solid: 'bg-slate-600', grad: 'from-slate-500 to-slate-700', edge: 'border-l-slate-500', ring: 'ring-slate-400' },
};
