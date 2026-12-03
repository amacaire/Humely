'use client';

import { Rocket } from 'lucide-react';
import { useT } from '../lib/i18n';
import { TOOL_ICON } from './nav/topbar-styles';

/**
 * Always in the top bar: reopens the quick start at any time. A secondary entry, not a call to action: a faintly tinted tile with the rocket, which
 * carries its name in words from `xl` up (where there is room) and, below that, as a tooltip. The accessible name starts with the visible words.
 */
export function QuickStartButton({ onOpen }: { onOpen: () => void }) {
  const t = useT();
  return (
    <div data-tour="quickstart" className="group relative">
      <button
        type="button"
        onClick={onOpen}
        aria-label={t('Démarrage rapide : revoir les premières étapes de configuration')}
        className="flex h-10 w-10 shrink-0 items-center justify-center gap-2 rounded-lg bg-violet-50/70 text-violet-700 outline-none transition-colors duration-150 hover:bg-violet-100/80 focus-visible:ring-2 focus-visible:ring-violet-400 motion-reduce:transition-none xl:w-auto xl:px-3.5 dark:bg-violet-500/15 dark:text-violet-200 dark:hover:bg-violet-500/25"
      >
        <Rocket {...TOOL_ICON} aria-hidden />
        <span className="hidden text-[13px] font-medium xl:inline">{t('Démarrage rapide')}</span>
      </button>
      <span aria-hidden className="pointer-events-none absolute left-1/2 top-full z-50 mt-2 -translate-x-1/2 whitespace-nowrap rounded-md bg-slate-900 px-2.5 py-1.5 text-xs font-medium text-white opacity-0 shadow-md transition-opacity group-hover:opacity-100 group-focus-within:opacity-100 xl:hidden dark:bg-slate-700">
        {t('Démarrage rapide')}
      </span>
    </div>
  );
}
