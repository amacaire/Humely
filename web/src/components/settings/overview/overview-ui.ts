import type { DiagnosticItem, DiagnosticState } from '../../../lib/settings-diagnostic';
import { configurationItemFor, sectionFor } from '../settings-nav';

export const focusRing = 'outline-none focus-visible:ring-2 focus-visible:ring-violet-400';
export const panel = 'rounded-2xl border border-slate-200/80 bg-white dark:border-slate-800 dark:bg-slate-900';

/** The address of a line's setting: the page and the field on it (the destination brings the field into view and marks it). */
export const itemHref = (item: Pick<DiagnosticItem, 'href' | 'anchor'>) => (item.anchor ? `${item.href}#${item.anchor}` : item.href);

/** « Simulations › Domaine d'envoi » — where a line leads, in the words of the menu (label keys only: the caller translates). */
export function whereLabels(href: string): { section: string; page: string } | null {
  const section = sectionFor(href);
  const page = configurationItemFor(href);
  return section && page ? { section: section.label, page: page.label } : null;
}

/** One style per state — the shapes of the icons differ too (triangle, lightbulb, check), so no state rests on colour alone. */
export const STATE_STYLE: Record<DiagnosticState, { text: string; soft: string; bar: string; dot: string }> = {
  attention: { text: 'text-amber-800 dark:text-amber-300', soft: 'bg-amber-50 text-amber-700 dark:bg-amber-500/15 dark:text-amber-300', bar: 'bg-amber-500 dark:bg-amber-400', dot: 'bg-amber-500' },
  advice: { text: 'text-violet-700 dark:text-violet-300', soft: 'bg-violet-50 text-violet-700 dark:bg-violet-500/15 dark:text-violet-300', bar: 'bg-violet-500 dark:bg-violet-400', dot: 'bg-violet-500' },
  ok: { text: 'text-emerald-700 dark:text-emerald-300', soft: 'bg-emerald-50 text-emerald-700 dark:bg-emerald-500/15 dark:text-emerald-300', bar: 'bg-emerald-500 dark:bg-emerald-400', dot: 'bg-emerald-500' },
};

/** Scrolls to a block of the page and moves the focus onto it, with no animation when the system asks for less motion. */
export function jumpTo(id: string) {
  const target = document.getElementById(id);
  if (!target) return;
  const reduce = window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;
  target.scrollIntoView({ behavior: reduce ? 'auto' : 'smooth', block: 'start' });
  target.focus({ preventScroll: true });
}
