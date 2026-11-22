"use client";

import { useEffect, useState } from 'react';
import { useT } from '../../lib/i18n';

export type NavItem = { id: string; label: string };

/**
 * The report's table of contents: sticky under the app bar, one link per section that exists on this report, the section in view marked. On a phone it scrolls
 * sideways inside itself — the page never does. Plain anchors: they work without script, with the keyboard, and in a new tab.
 */
export function ReportNav({ items, variant = 'app' }: { items: NavItem[]; variant?: 'app' | 'public' }) {
  const t = useT();
  const [current, setCurrent] = useState(items[0]?.id ?? '');
  const key = items.map((i) => i.id).join('|');

  useEffect(() => {
    const ids = key.split('|').filter(Boolean);
    const sections = ids.map((id) => document.getElementById(id)).filter((el): el is HTMLElement => Boolean(el));
    if (sections.length === 0 || typeof IntersectionObserver === 'undefined') return;
    // The section whose top has passed the band under the sticky bars is the one being read.
    const observer = new IntersectionObserver(
      (entries) => {
        const visible = entries.filter((e) => e.isIntersecting).sort((a, b) => a.boundingClientRect.top - b.boundingClientRect.top);
        if (visible[0]) setCurrent(visible[0].target.id);
      },
      { rootMargin: variant === 'public' ? '-90px 0px -55% 0px' : '-140px 0px -55% 0px', threshold: 0 },
    );
    sections.forEach((s) => observer.observe(s));
    return () => observer.disconnect();
  }, [key, variant]);

  const list = (
    <ul className="flex gap-1 overflow-x-auto py-2 [scrollbar-width:none] [&::-webkit-scrollbar]:hidden">
      {items.map((item) => (
        <li key={item.id} className="shrink-0">
          <a
            href={`#${item.id}`}
            aria-current={current === item.id ? 'location' : undefined}
            onClick={() => setCurrent(item.id)}
            className={`inline-flex h-9 items-center rounded-lg px-3 text-sm font-medium outline-none transition-colors focus-visible:ring-2 focus-visible:ring-violet-500 motion-reduce:transition-none ${current === item.id ? 'bg-slate-950 text-white dark:bg-slate-100 dark:text-slate-950' : 'text-slate-600 hover:bg-slate-100 dark:text-slate-300 dark:hover:bg-slate-800'}`}
          >{item.label}</a>
        </li>
      ))}
    </ul>
  );

  // `public`: the shared report has no app bar above it — the bar sticks to the very top, spans the page, and does not print.
  if (variant === 'public') {
    return (
      <nav aria-label={t('Sections du rapport')} className="sticky top-0 z-20 border-b border-slate-200/70 bg-white/90 backdrop-blur print:hidden">
        <div className="mx-auto w-full max-w-5xl px-4 sm:px-6">{list}</div>
      </nav>
    );
  }
  return (
    <nav aria-label={t('Sections du rapport')} className="sticky top-[72px] z-10 -mx-4 border-b border-slate-200/70 bg-[#f7f8fc]/90 px-4 backdrop-blur md:-mx-8 md:px-8 dark:border-slate-800 dark:bg-slate-950/90">
      {list}
    </nav>
  );
}
