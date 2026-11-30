"use client";

import Link from 'next/link';
import { usePathname } from 'next/navigation';
import { useT } from '../../lib/i18n';
import { activeSettingsItem, type SettingsNavItem } from './settings-nav';

/**
 * The pages of one section, as tabs under its heading. They are links (each page keeps its own address and its own permission), so the current
 * one is marked with `aria-current`, not with the tab roles. Scrolls sideways on a narrow screen rather than wrapping into a second row.
 */
export function SettingsSectionTabs({ label, pages }: { label: string; pages: SettingsNavItem[] }) {
  const t = useT();
  const pathname = usePathname();
  const active = activeSettingsItem(pathname)?.href;
  if (pages.length < 2) return null;
  return (
    <nav aria-label={t('Pages de {section}', { section: label })} className="-mb-px flex gap-1 overflow-x-auto">
      {pages.map((page) => {
        const current = page.href === active;
        return (
          <Link
            key={page.href}
            href={page.href}
            aria-current={current ? 'page' : undefined}
            className={`inline-flex min-h-11 shrink-0 items-center border-b-2 px-3.5 text-sm font-semibold outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-violet-400 ${current ? 'border-violet-600 text-violet-700 dark:border-violet-400 dark:text-violet-300' : 'border-transparent text-slate-600 hover:text-slate-900 dark:text-slate-400 dark:hover:text-slate-200'}`}
          >
            {t(page.label)}
          </Link>
        );
      })}
    </nav>
  );
}
