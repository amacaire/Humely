"use client";

import { Globe } from 'lucide-react';
import type { Locale } from '../../lib/learning-types';

type Props = {
  /** The locales offered, and the one in use. */
  locales: readonly Locale[];
  locale: Locale;
  onChange: (locale: Locale) => void;
  /** Accessible name of the group, e.g. « Langue ». */
  label: string;
  /** On a dark band (the guided tour's header) rather than the page background. */
  onDark?: boolean;
};

/**
 * Language choice as a segmented control: one sliding pill marks the active language, so the change reads as a movement, not a blink.
 * The buttons keep their codes as names (« fr », « en ») for assistive technology and tests; the full language name is the tooltip.
 * The slide is off for people who asked for reduced motion.
 */
export function LanguageSwitch({ locales, locale, onChange, label, onDark = false }: Props) {
  const index = Math.max(0, locales.indexOf(locale));
  const names: Record<Locale, string> = { fr: 'Français', en: 'English' };

  return (
    <div role="group" aria-label={label} className={`inline-flex items-center gap-2 ${onDark ? 'text-white' : 'text-slate-700 dark:text-slate-300'}`}>
      <Globe size={15} aria-hidden className="shrink-0 opacity-70" />
      <div className={`relative grid rounded-full p-1 ring-1 ${onDark ? 'bg-white/10 ring-white/25' : 'bg-slate-100 ring-slate-950/5 dark:bg-slate-800 dark:ring-white/10'}`} style={{ gridTemplateColumns: `repeat(${locales.length}, minmax(3.25rem, 1fr))` }}>
        {/* The sliding pill: its width is one segment, its position follows the locale in use. */}
        <span
          aria-hidden
          className={`pointer-events-none absolute inset-y-1 left-1 rounded-full transition-transform duration-300 ease-out motion-reduce:transition-none ${onDark ? 'bg-white shadow-md' : 'bg-white shadow-sm ring-1 ring-slate-950/5 dark:bg-slate-600 dark:ring-white/10'}`}
          style={{ width: `calc((100% - 0.5rem) / ${locales.length})`, transform: `translateX(${index * 100}%)` }}
        />
        {locales.map((code) => {
          const active = code === locale;
          return (
            <button
              key={code}
              type="button"
              aria-pressed={active}
              title={names[code]}
              onClick={() => !active && onChange(code)}
              className={`relative z-10 inline-flex min-h-9 items-center justify-center rounded-full px-3 text-[12px] font-semibold uppercase tracking-[0.08em] outline-offset-2 transition-colors duration-200 focus-visible:outline-2 motion-reduce:transition-none ${onDark ? 'focus-visible:outline-white' : 'focus-visible:outline-(--lx-accent)'} ${
                active
                  ? onDark ? 'text-slate-950' : 'text-slate-950 dark:text-slate-50'
                  : onDark ? 'text-white/75 hover:text-white' : 'text-slate-500 hover:text-slate-900 dark:text-slate-400 dark:hover:text-slate-100'
              }`}
            >
              {code}
            </button>
          );
        })}
      </div>
    </div>
  );
}
