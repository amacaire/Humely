'use client';

import Link from 'next/link';
import { CheckCircle2, ChevronRight } from 'lucide-react';
import { useT } from '../../../lib/i18n';
import type { DiagnosticItem } from '../../../lib/settings-diagnostic';
import { focusRing, itemHref, panel, whereLabels } from './overview-ui';

/**
 * What is really configured, in plain sight: each line names the setting and what it is set to (the real value, not "enabled"). Every line is a
 * link to its setting. Always shown — what works is part of the picture, not a footnote.
 */
export function InPlaceList({ items }: { items: DiagnosticItem[] }) {
  const t = useT();
  if (items.length === 0) return null;
  return (
    <section id="ov-ok" tabIndex={-1} aria-labelledby="ov-ok-title" className="scroll-mt-28 outline-none">
      <h2 id="ov-ok-title" className="text-lg font-semibold tracking-tight text-slate-950 dark:text-slate-100">{t('En place')}<span className="ml-2 text-sm font-medium tabular-nums text-slate-500 dark:text-slate-400">{items.length}</span></h2>
      <ul className={`${panel} mt-3 grid divide-y divide-slate-100 sm:grid-cols-2 sm:divide-y-0 dark:divide-slate-800`}>
        {items.map((item, index) => {
          const where = whereLabels(item.href);
          return (
            <li key={item.id} className={`min-w-0 ${index >= 2 ? 'sm:border-t sm:border-slate-100 sm:dark:border-slate-800' : ''} ${index % 2 === 1 ? 'sm:border-l sm:border-slate-100 sm:dark:border-slate-800' : ''}`}>
              <Link href={itemHref(item)} className={`group flex h-full items-start gap-3 rounded-2xl px-5 py-4 hover:bg-slate-50 dark:hover:bg-slate-800/60 ${focusRing} focus-visible:ring-inset`}>
                <CheckCircle2 size={18} aria-hidden className="mt-0.5 shrink-0 text-emerald-600 dark:text-emerald-300" />
                <span className="min-w-0 flex-1">
                  <span className="block text-sm font-semibold text-slate-950 dark:text-slate-100"><span className="sr-only">{t('En place : ')}</span>{item.title}</span>
                  <span className="mt-0.5 line-clamp-2 text-[13px] text-slate-600 dark:text-slate-400" title={item.detail}>{item.detail}</span>
                  {where && <span className="mt-1 block text-xs text-slate-500 dark:text-slate-400">{t(where.section)}</span>}
                </span>
                <ChevronRight size={16} aria-hidden className="mt-1 shrink-0 text-slate-400 transition-transform group-hover:translate-x-0.5 group-hover:text-violet-600 motion-reduce:transition-none dark:text-slate-500" />
              </Link>
            </li>
          );
        })}
      </ul>
    </section>
  );
}
