"use client";

import Link from 'next/link';
import { usePathname } from 'next/navigation';
import { useAuth } from '../../lib/auth-context';
import { ACCOUNT_NAV, OVERVIEW_HREF, OVERVIEW_ITEM, SECTION_BLOCKS, activeSettingsItem, sectionFor, sectionHref, visibleSections, type Scope, type SettingsSection } from './settings-nav';
import { SettingsSearch } from './SettingsSearch';
import { useConfigurationDiagnostic } from './use-configuration-diagnostic';
import { useT } from '../../lib/i18n';

const linkClass = (active: boolean) => `group relative flex min-h-10 items-center gap-2.5 rounded-lg py-2 pl-3.5 pr-2.5 text-[13px] font-medium outline-none transition focus-visible:ring-2 focus-visible:ring-violet-400 ${active ? 'bg-violet-50 text-violet-800 dark:bg-violet-500/10 dark:text-violet-200' : 'text-slate-600 hover:bg-slate-50 hover:text-slate-900 dark:text-slate-300 dark:hover:bg-slate-800 dark:hover:text-slate-100'}`;
const markClass = (active: boolean) => `absolute left-0 top-1/2 h-4 w-0.5 -translate-y-1/2 rounded-full transition ${active ? 'bg-violet-600 dark:bg-violet-400' : 'bg-transparent'}`;
const iconClass = (active: boolean) => `flex h-6 w-6 shrink-0 items-center justify-center rounded-md transition ${active ? 'bg-violet-100 text-violet-700 dark:bg-violet-500/20 dark:text-violet-300' : 'text-slate-400 group-hover:text-slate-600 dark:text-slate-500 dark:group-hover:text-slate-300'}`;

/**
 * Left-hand navigation of /settings/*. It shows ONE area at a time — "Mon compte" or "Configuration" (the organization) — chosen by the
 * URL, so personal and organizational settings can never be confused (docs/architecture/settings.md). Configuration lists nine SECTIONS (the
 * pages of a section are its tabs, in the content), hidden without the permission to open any of their pages; a dot says a section holds
 * something to do. This hides UI only — the backend re-checks every permission on every request.
 */
export function SettingsSidebar({ scope, onNavigate }: { scope: Scope; onNavigate?: () => void }) {
  const t = useT();
  const pathname = usePathname();
  const { hasPermission } = useAuth();
  const diagnostic = useConfigurationDiagnostic();

  if (scope === 'account') {
    const activeHref = activeSettingsItem(pathname)?.href;
    return (
      <nav aria-label={t('Paramètres du compte')}>
        <ul className="space-y-0.5">
          {ACCOUNT_NAV.map((item) => {
            const active = item.href === activeHref;
            const Icon = item.icon;
            return (
              <li key={item.href}>
                <Link href={item.href} onClick={onNavigate} aria-current={active ? 'page' : undefined} className={linkClass(active)}>
                  <span aria-hidden className={markClass(active)} />
                  <span className={iconClass(active)}><Icon size={14} aria-hidden /></span>
                  {t(item.label)}
                </Link>
              </li>
            );
          })}
        </ul>
      </nav>
    );
  }

  const sections = visibleSections(hasPermission);
  const current = sectionFor(pathname);
  const OverviewIcon = OVERVIEW_ITEM.icon;
  const overviewActive = pathname === OVERVIEW_HREF;

  const entry = (section: SettingsSection) => {
    const active = current?.id === section.id;
    const Icon = section.icon;
    const todo = diagnostic.attentionBySection[section.id] ?? 0;
    return (
      <li key={section.id}>
        <Link href={sectionHref(section)} onClick={onNavigate} aria-current={active ? 'page' : undefined} className={linkClass(active)}>
          <span aria-hidden className={markClass(active)} />
          <span className={iconClass(active)}><Icon size={14} aria-hidden /></span>
          <span className="min-w-0 flex-1 truncate">{t(section.label)}</span>
          {todo > 0 && (
            <span title={t('{count, plural, one {# point à traiter} other {# points à traiter}}', { count: todo })} className="flex h-5 min-w-5 shrink-0 items-center justify-center rounded-full bg-amber-100 px-1.5 text-[11px] font-bold tabular-nums text-amber-800 dark:bg-amber-500/20 dark:text-amber-300">
              {todo}<span className="sr-only"> {t('{count, plural, one {point à traiter} other {points à traiter}}', { count: todo })}</span>
            </span>
          )}
        </Link>
      </li>
    );
  };

  return (
    <nav aria-label={t('Configuration de l’organisation')} className="space-y-4">
      <SettingsSearch onNavigate={onNavigate} />
      <ul className="space-y-0.5">
        <li>
          <Link href={OVERVIEW_HREF} onClick={onNavigate} aria-current={overviewActive ? 'page' : undefined} className={linkClass(overviewActive)}>
            <span aria-hidden className={markClass(overviewActive)} />
            <span className={iconClass(overviewActive)}><OverviewIcon size={14} aria-hidden /></span>
            {t(OVERVIEW_ITEM.label)}
          </Link>
        </li>
      </ul>
      {SECTION_BLOCKS.map((block) => {
        const inBlock = sections.filter((s) => s.block === block);
        if (inBlock.length === 0) return null;
        return <ul key={block} className="space-y-0.5 border-t border-slate-100 pt-3 dark:border-slate-800">{inBlock.map(entry)}</ul>;
      })}
    </nav>
  );
}
