'use client';

import Link from 'next/link';
import { AlertTriangle, CheckCircle2, Lightbulb } from 'lucide-react';
import { useAuth } from '../../../lib/auth-context';
import { useT } from '../../../lib/i18n';
import type { DiagnosticItem, SectionId } from '../../../lib/settings-diagnostic';
import { SettingsSearch } from '../SettingsSearch';
import { visibleSections, visiblePages } from '../settings-nav';
import { STATE_STYLE, focusRing } from './overview-ui';

/** What the checks say about one family of settings: the heaviest state wins, and only what was really checked is said. */
function sectionStatus(items: DiagnosticItem[]) {
  const count = (state: DiagnosticItem['state']) => items.filter((i) => i.state === state).length;
  if (count('attention') > 0) return { state: 'attention' as const, count: count('attention') };
  if (count('advice') > 0) return { state: 'advice' as const, count: count('advice') };
  if (count('ok') > 0) return { state: 'ok' as const, count: count('ok') };
  return null;
}

/**
 * Where to go to change something: the families of settings, each as one block — its name, what it holds, how it stands (from the checks above) and
 * its pages. The whole block leads to the family; the pages lead straight to them. On a phone, where the menu is folded, the search of settings
 * is here too.
 */
export function SettingsMap({ items }: { items: DiagnosticItem[] }) {
  const t = useT();
  const { hasPermission } = useAuth();
  const sections = visibleSections(hasPermission);
  const odd = sections.length % 2 === 1;

  return (
    <section aria-labelledby="ov-map-title">
      <h2 id="ov-map-title" className="text-lg font-semibold tracking-tight text-slate-950 dark:text-slate-100">{t('Accéder à un réglage')}</h2>
      <p className="mt-1 text-sm text-slate-600 dark:text-slate-400">{t('Choisissez une rubrique, ou cherchez un réglage par son nom.')}</p>
      <div className="mt-3 lg:hidden"><SettingsSearch /></div>

      <ul className="mt-3 grid gap-px overflow-hidden rounded-2xl border border-slate-200/80 bg-slate-200/80 sm:grid-cols-2 dark:border-slate-800 dark:bg-slate-800">
        {sections.map((section) => {
          const Icon = section.icon;
          const status = sectionStatus(items.filter((i) => i.section === (section.id as SectionId)));
          const pages = visiblePages(section, hasPermission);
          const StatusIcon = status ? { attention: AlertTriangle, advice: Lightbulb, ok: CheckCircle2 }[status.state] : null;
          return (
            <li key={section.id} className="group relative bg-white p-5 transition-colors hover:bg-slate-50 dark:bg-slate-900 dark:hover:bg-slate-800/60">
              <div className="flex items-start gap-3">
                <span aria-hidden className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-slate-100 text-slate-600 dark:bg-slate-800 dark:text-slate-300"><Icon size={17} /></span>
                <div className="min-w-0 flex-1">
                  <h3 className="text-[15px] font-semibold text-slate-950 dark:text-slate-100">
                    <Link href={pages[0]?.href ?? '/settings/organization/overview'} className={`rounded after:absolute after:inset-0 ${focusRing} focus-visible:after:rounded-none`}>{t(section.label)}</Link>
                  </h3>
                  <p className="mt-0.5 text-[13px] leading-5 text-slate-600 dark:text-slate-400">{t(section.description)}</p>
                  {status && StatusIcon && (
                    <p className={`mt-2 flex items-center gap-1.5 text-xs font-semibold ${STATE_STYLE[status.state].text}`}>
                      <StatusIcon size={13} aria-hidden />
                      {status.state === 'attention' ? t('{count, plural, one {# à traiter} other {# à traiter}}', { count: status.count }) : status.state === 'advice' ? t('{count, plural, one {# recommandé} other {# recommandés}}', { count: status.count }) : t('En place')}
                    </p>
                  )}
                  {pages.length > 1 && (
                    <p className="relative z-10 mt-2.5 flex flex-wrap gap-x-3 gap-y-1 text-[13px]">
                      {pages.map((page) => <Link key={page.href} href={page.href} className={`rounded font-medium text-violet-700 hover:underline dark:text-violet-300 ${focusRing}`}>{t(page.label)}</Link>)}
                    </p>
                  )}
                </div>
              </div>
            </li>
          );
        })}
        {odd && <li aria-hidden className="hidden bg-white sm:block dark:bg-slate-900" />}
      </ul>
    </section>
  );
}
