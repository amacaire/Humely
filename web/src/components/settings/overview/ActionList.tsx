'use client';

import Link from 'next/link';
import { AlertTriangle, ArrowRight, Lightbulb } from 'lucide-react';
import { useT } from '../../../lib/i18n';
import type { DiagnosticItem } from '../../../lib/settings-diagnostic';
import { STATE_STYLE, focusRing, itemHref, panel, whereLabels } from './overview-ui';

/**
 * Lines that call for a decision: what the situation is, why it matters, and ONE button that leads to the exact setting. « À traiter » carries the
 * filled button (it is the thing to do first); « Recommandé » carries a quiet one — advice is never dressed as an alert.
 */
export function ActionList({ id, tone, title, intro, items }: { id: string; tone: 'attention' | 'advice'; title: string; intro?: string; items: DiagnosticItem[] }) {
  const t = useT();
  if (items.length === 0) return null;
  const Icon = tone === 'attention' ? AlertTriangle : Lightbulb;
  const style = STATE_STYLE[tone];

  return (
    <section id={id} tabIndex={-1} aria-labelledby={`${id}-title`} className="scroll-mt-28 outline-none">
      <div className="flex flex-wrap items-baseline gap-x-3">
        <h2 id={`${id}-title`} className="text-lg font-semibold tracking-tight text-slate-950 dark:text-slate-100">{title}<span className="ml-2 text-sm font-medium tabular-nums text-slate-500 dark:text-slate-400">{items.length}</span></h2>
        {intro && <p className="text-sm text-slate-600 dark:text-slate-400">{intro}</p>}
      </div>
      <ul className={`${panel} mt-3 divide-y divide-slate-100 dark:divide-slate-800`}>
        {items.map((item) => {
          const where = whereLabels(item.href);
          return (
            <li key={item.id} id={`ov-${item.id}`} className="scroll-mt-28 flex flex-col gap-3 px-5 py-4 sm:flex-row sm:items-center sm:gap-5">
              <span aria-hidden className={`hidden h-9 w-9 shrink-0 items-center justify-center rounded-xl sm:flex ${style.soft}`}><Icon size={17} /></span>
              <div className="min-w-0 flex-1">
                <h3 className="text-[15px] font-semibold text-slate-950 dark:text-slate-100"><span className="sr-only">{tone === 'attention' ? t('À traiter : ') : t('Recommandé : ')}</span>{item.title}</h3>
                <p className="mt-0.5 text-sm leading-6 text-slate-600 dark:text-slate-400">{item.detail}</p>
                {where && <p className="mt-1 text-xs text-slate-500 dark:text-slate-400">{t(where.section)}{where.section !== where.page ? ` › ${t(where.page)}` : ''}</p>}
              </div>
              <Link
                href={itemHref(item)}
                className={`inline-flex min-h-10 shrink-0 items-center justify-center gap-2 rounded-xl px-4 text-sm font-semibold sm:w-64 whitespace-nowrap ${focusRing} focus-visible:ring-offset-2 dark:focus-visible:ring-offset-slate-900 ${tone === 'attention' ? 'bg-violet-600 text-white hover:bg-violet-500' : 'border border-slate-200 bg-white text-slate-800 hover:bg-slate-50 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-100 dark:hover:bg-slate-800'}`}
              >
                {item.action}<ArrowRight size={15} aria-hidden />
              </Link>
            </li>
          );
        })}
      </ul>
    </section>
  );
}
