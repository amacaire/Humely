"use client";

import Link from 'next/link';
import { usePathname } from 'next/navigation';
import { useAuth } from '../../lib/auth-context';
import { ACCOUNT_NAV, activeSettingsItem, visibleConfigurationGroups, type Scope, type SettingsNavGroup } from './settings-nav';
import { SettingsSearch } from './SettingsSearch';
import { tx, useT } from '../../lib/i18n';

/**
 * Left-hand navigation of /settings/*. It shows ONE area at a time — "Mon compte" or "Configuration" (the organization) — chosen by the
 * URL, so personal and organizational settings can never be confused (docs/architecture/settings.md). Configuration entries are hidden
 * without their permission; this hides UI only — the backend re-checks every permission on every request.
 */
export function SettingsSidebar({ scope, onNavigate }: { scope: Scope; onNavigate?: () => void }) {
  const t = useT();
  const pathname = usePathname();
  const { hasPermission } = useAuth();
  const groups: SettingsNavGroup[] = scope === 'account' ? [{ id: 'account', label: tx('Mon compte'), items: ACCOUNT_NAV }] : visibleConfigurationGroups(hasPermission);
  const activeHref = activeSettingsItem(pathname)?.href;

  return (
    <nav aria-label={scope === 'account' ? t('Paramètres du compte') : t('Configuration de l’organisation')} className="space-y-5">
      {scope === 'configuration' && <SettingsSearch onNavigate={onNavigate} />}
      {groups.map((group, groupIndex) => (
        <div key={group.id} role="group" aria-labelledby={`settings-nav-${group.id}`} className={groupIndex > 0 ? 'border-t border-slate-100 pt-4 dark:border-slate-800' : undefined}>
          {scope === 'configuration' && <div id={`settings-nav-${group.id}`} className="mb-1.5 px-2.5 text-[11px] font-bold uppercase tracking-[0.12em] text-slate-400 dark:text-slate-500">{t(group.label)}</div>}
          <ul className="space-y-0.5">
            {group.items.map((item) => {
              const active = item.href === activeHref;
              const Icon = item.icon;
              return (
                <li key={item.href}>
                  <Link
                    href={item.href}
                    onClick={onNavigate}
                    aria-current={active ? 'page' : undefined}
                    className={`group relative flex items-center gap-2.5 rounded-lg py-2 pl-3.5 pr-2.5 text-[13px] font-medium outline-none transition focus-visible:ring-2 focus-visible:ring-violet-400 ${active ? 'bg-violet-50 text-violet-700 dark:bg-violet-500/10 dark:text-violet-300' : 'text-slate-600 hover:bg-slate-50 hover:text-slate-900 dark:text-slate-400 dark:hover:bg-slate-800 dark:hover:text-slate-100'}`}
                  >
                    <span aria-hidden className={`absolute left-0 top-1/2 h-4 w-0.5 -translate-y-1/2 rounded-full transition ${active ? 'bg-violet-600' : 'bg-transparent'}`} />
                    <span className={`flex h-6 w-6 shrink-0 items-center justify-center rounded-md transition ${active ? 'bg-violet-100 text-violet-600 dark:bg-violet-500/20 dark:text-violet-300' : 'text-slate-400 group-hover:text-slate-600 dark:text-slate-500 dark:group-hover:text-slate-300'}`}>
                      <Icon size={14} aria-hidden />
                    </span>
                    {t(item.label)}
                  </Link>
                </li>
              );
            })}
          </ul>
        </div>
      ))}
    </nav>
  );
}
