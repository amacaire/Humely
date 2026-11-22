'use client';

import { Rocket } from 'lucide-react';
import { useT } from '../lib/i18n';

/** Always visible in the top bar: reopens the quick-start dialog at any time. */
export function QuickStartButton({ onOpen }: { onOpen: () => void }) {
  const t = useT();
  return (
    <div data-tour="quickstart" className="group relative">
      <button
        type="button"
        onClick={onOpen}
        aria-label={t('Démarrage rapide : revoir les premières étapes de configuration')}
        className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl border border-violet-200 bg-violet-50 text-violet-700 outline-none hover:bg-violet-100 focus-visible:ring-2 focus-visible:ring-violet-400 dark:border-violet-500/40 dark:bg-violet-500/15 dark:text-violet-200 dark:hover:bg-violet-500/25"
      >
        <Rocket size={18} aria-hidden />
      </button>
      <span aria-hidden className="pointer-events-none absolute left-1/2 top-full z-50 mt-2 -translate-x-1/2 whitespace-nowrap rounded-lg bg-slate-900 px-2.5 py-1.5 text-xs font-medium text-white opacity-0 shadow-lg transition-opacity group-hover:opacity-100 group-focus-within:opacity-100">
        {t('Démarrage rapide')}
      </span>
    </div>
  );
}
