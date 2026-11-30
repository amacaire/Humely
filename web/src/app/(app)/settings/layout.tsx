"use client";

import Link from 'next/link';
import { usePathname } from 'next/navigation';
import { useEffect, useState } from 'react';
import { ArrowLeft, ChevronDown, LockKeyhole, X } from 'lucide-react';
import { useQuery } from '@tanstack/react-query';
import { apiFetch } from '../../../lib/api';
import { useAuth } from '../../../lib/auth-context';
import { useT } from '../../../lib/i18n';
import { HelpLink } from '../../../components/help/HelpLink';
import { SettingsSidebar } from '../../../components/settings/SettingsSidebar';
import { SettingsSectionTabs } from '../../../components/settings/SettingsSectionTabs';
import { SimulationTabs } from '../../../components/simulations/SimulationTabs';
import { useSettingsDeepLink } from '../../../components/settings/use-settings-deep-link';
import { activeSettingsItem, canAccessConfiguration, configurationItemFor, scopeOf, sectionFor, visiblePages } from '../../../components/settings/settings-nav';

type Organization = { name: string };

/**
 * Shell of every /settings/* page. Two distinct areas share it, told apart by the URL: "Mon compte" (personal, opened from the user menu)
 * and "Configuration" (the organization's settings, reserved to members who hold at least one of its permissions). Desktop: navigation and
 * content side by side; mobile: the navigation folds behind a button. The access check here is a courtesy that explains instead of showing a
 * form that would fail — the backend is what actually enforces every permission.
 *
 * In Configuration this shell owns the heading — the organisation's name, the section, what the current page is for, the way to its guide and
 * the section's tabs — so that no page repeats a title of its own.
 */
export default function SettingsLayout({ children }: { children: React.ReactNode }) {
  const t = useT();
  const pathname = usePathname();
  const { hasPermission } = useAuth();
  const scope = scopeOf(pathname);
  useSettingsDeepLink(pathname);
  // Open "on" the page it was opened from: any navigation (a link, or one confirmed after an unsaved-changes warning) closes it.
  const [mobileNavOpenOn, setMobileNavOpenOn] = useState<string | null>(null);
  const mobileNavOpen = mobileNavOpenOn !== null && mobileNavOpenOn === pathname;
  const setMobileNavOpen = (open: boolean) => setMobileNavOpenOn(open ? pathname : null);
  useEffect(() => {
    if (!mobileNavOpen) return;
    const onKeyDown = (event: KeyboardEvent) => { if (event.key === 'Escape') setMobileNavOpenOn(null); };
    document.addEventListener('keydown', onKeyDown);
    return () => document.removeEventListener('keydown', onKeyDown);
  }, [mobileNavOpen]);
  const { data: organization } = useQuery<Organization>({ queryKey: ['organization', 'me'], queryFn: () => apiFetch('/organizations/me') });

  // "/settings" itself only redirects (to Configuration or to the account, whichever the person may open): it must mount.
  if (pathname === '/settings') return <>{children}</>;

  const item = activeSettingsItem(pathname);
  const section = scope === 'configuration' ? sectionFor(pathname) : undefined;
  const pages = section ? visiblePages(section, hasPermission) : [];
  const area = scope === 'account' ? t('Mon compte') : t('Configuration');
  const heading = scope === 'account' ? t('Mon compte') : section ? t(section.label) : item ? t(item.label) : t('Configuration');
  // What sets the two areas apart, said once: a personal change concerns only you, an organization change concerns everyone.
  const eyebrow = scope === 'account' ? t('Espace personnel') : organization?.name ? t('Configuration · {name}', { name: organization.name }) : t('Configuration');
  const description = scope === 'account'
    ? t('Vos informations, votre sécurité et vos préférences personnelles — indépendantes de l’organisation affichée.')
    : item?.description ? t(item.description) : section ? t(section.description) : t('Ces réglages s’appliquent à toute l’organisation : chaque modification concerne tous ses membres et collaborateurs.');
  const menuLabel = section ? t(section.label) : item ? t(item.label) : undefined;

  const target = scope === 'configuration' ? configurationItemFor(pathname) : undefined;
  const denied = scope === 'configuration' && (!canAccessConfiguration(hasPermission) || Boolean(target?.permission && !hasPermission(target.permission)));

  return (
    <div>
      {scope === 'configuration' && !canAccessConfiguration(hasPermission) ? (
        <AccessDenied whole />
      ) : (
        <div className="flex gap-8">
          <div className="hidden w-64 shrink-0 lg:block">
            <div className="sticky top-24 rounded-2xl border border-slate-200/80 bg-white p-3 dark:border-slate-800 dark:bg-slate-900">
              <SettingsSidebar scope={scope} />
            </div>
          </div>

          <div className="min-w-0 flex-1 space-y-6">
            {/* Mobile: the menu folds behind a button that says where you are. */}
            <button type="button" onClick={() => setMobileNavOpen(true)} aria-haspopup="dialog" aria-expanded={mobileNavOpen} className="flex min-h-11 w-full items-center justify-between gap-3 rounded-xl border border-slate-200 bg-white px-4 text-left text-sm outline-none focus-visible:ring-2 focus-visible:ring-violet-400 lg:hidden dark:border-slate-800 dark:bg-slate-900">
              <span className="min-w-0 truncate"><span className="text-slate-500 dark:text-slate-400">{area}{menuLabel ? ' · ' : ''}</span><span className="font-semibold text-slate-900 dark:text-slate-100">{menuLabel ?? ''}</span></span>
              <span className="flex shrink-0 items-center gap-1 text-xs font-semibold text-violet-700 dark:text-violet-300">{t('Changer')}<ChevronDown size={14} aria-hidden /></span>
            </button>

            {mobileNavOpen && (
              <div role="dialog" aria-modal="true" aria-label={area} className="fixed inset-0 z-[80] flex lg:hidden">
                <div className="absolute inset-0 bg-black/30" onClick={() => setMobileNavOpen(false)} />
                <div className="relative flex h-full w-[85%] max-w-xs flex-col overflow-y-auto bg-white p-5 shadow-xl dark:bg-slate-900">
                  <div className="mb-4 flex items-center justify-between">
                    <span className="text-sm font-bold text-slate-900 dark:text-slate-100">{area}</span>
                    <button type="button" onClick={() => setMobileNavOpen(false)} aria-label={t('Fermer le menu')} className="rounded-lg p-1 text-slate-400 hover:bg-slate-100 hover:text-slate-700 dark:hover:bg-slate-800 dark:hover:text-slate-200"><X size={18} aria-hidden /></button>
                  </div>
                  <SettingsSidebar scope={scope} onNavigate={() => setMobileNavOpen(false)} />
                </div>
              </div>
            )}

            <header>
              <p className="flex items-center gap-2 text-xs font-semibold text-violet-700 dark:text-violet-300">
                <span aria-hidden className="h-1.5 w-1.5 shrink-0 rounded-full bg-violet-500" />
                <span className="min-w-0 truncate">{eyebrow}</span>
              </p>
              <h1 className="mt-1.5 text-2xl font-bold tracking-tight text-slate-950 dark:text-slate-100">{heading}</h1>
              <p className="mt-1 max-w-3xl text-sm leading-6 text-slate-600 dark:text-slate-400">
                {description}
                {scope === 'configuration' && item?.help && <> <HelpLink slug={item.help.slug} label={t(item.help.label)} /></>}
              </p>
              {section && pages.length > 1 && <div className="mt-4 border-b border-slate-200 dark:border-slate-800">{section.id === 'simulations' ? <SimulationTabs label={t(section.label)} pages={pages} /> : <SettingsSectionTabs label={t(section.label)} pages={pages} />}</div>}
            </header>

            {denied ? <AccessDenied /> : children}
          </div>
        </div>
      )}
    </div>
  );
}

function AccessDenied({ whole = false }: { whole?: boolean }) {
  const t = useT();
  return (
    <div role="alert" className="rounded-2xl border border-slate-200/80 bg-white p-10 text-center dark:border-slate-800 dark:bg-slate-900">
      <span className="mx-auto flex h-11 w-11 items-center justify-center rounded-xl bg-slate-100 text-slate-500 dark:bg-slate-800 dark:text-slate-400"><LockKeyhole size={20} aria-hidden /></span>
      <h2 className="mt-4 text-base font-bold text-slate-900 dark:text-slate-100">{t('Accès réservé')}</h2>
      <p className="mx-auto mt-1 max-w-md text-sm text-slate-500 dark:text-slate-400">{whole ? t('La configuration de l’organisation est réservée aux personnes qui disposent des droits correspondants.') : t('Vous n’avez pas les droits nécessaires pour cette section de la configuration.')} {t('Contactez un administrateur de votre organisation si vous en avez besoin.')}</p>
      <Link href="/settings/account/profile" className="mt-5 inline-flex items-center gap-2 text-xs font-semibold text-violet-700 outline-offset-2 hover:underline focus-visible:outline-2 focus-visible:outline-violet-500 dark:text-violet-400"><ArrowLeft size={13} aria-hidden />{t('Aller à mon compte')}</Link>
    </div>
  );
}
