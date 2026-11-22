"use client";

import Link from 'next/link';
import { usePathname } from 'next/navigation';
import { useEffect, useState } from 'react';
import { ArrowLeft, ChevronDown, LockKeyhole, X } from 'lucide-react';
import { useQuery } from '@tanstack/react-query';
import { apiFetch } from '../../../lib/api';
import { useAuth } from '../../../lib/auth-context';
import { useT } from '../../../lib/i18n';
import { SettingsSidebar } from '../../../components/settings/SettingsSidebar';
import { activeSettingsItem, canAccessConfiguration, configurationItemFor, scopeOf } from '../../../components/settings/settings-nav';

type Organization = { name: string };

/**
 * Shell of every /settings/* page. Two distinct areas share it, told apart by the URL: "Mon compte" (personal, opened from the user menu)
 * and "Configuration" (the organization's settings, reserved to members who hold at least one of its permissions). Desktop: navigation and
 * content side by side; mobile: the navigation folds behind a button. The access check here is a courtesy that explains instead of showing a
 * form that would fail — the backend is what actually enforces every permission.
 */
export default function SettingsLayout({ children }: { children: React.ReactNode }) {
  const t = useT();
  const pathname = usePathname();
  const { hasPermission } = useAuth();
  const scope = scopeOf(pathname);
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

  const title = scope === 'account' ? t('Mon compte') : t('Configuration');
  const eyebrow = scope === 'account' ? t('Espace personnel') : organization?.name ? t('Organisation · {name}', { name: organization.name }) : t('Organisation');
  // What sets the two areas apart, said once: a personal change concerns only you, an organization change concerns everyone.
  const subtitle = scope === 'account' ? t('Vos informations, votre sécurité et vos préférences personnelles — indépendantes de l’organisation affichée.') : t('Ces réglages s’appliquent à toute l’organisation : chaque modification concerne tous ses membres et collaborateurs.');
  const sectionLabel = activeSettingsItem(pathname)?.label;
  const section = sectionLabel ? t(sectionLabel) : undefined;

  // "/settings" itself only redirects (to Configuration or to the account, whichever the person may open): it must mount.
  if (pathname === '/settings') return <>{children}</>;

  const denied = scope === 'configuration' && (!canAccessConfiguration(hasPermission) || Boolean(configurationItemFor(pathname)?.permission && !hasPermission(configurationItemFor(pathname)!.permission!)));

  return (
    <div className="space-y-6">
      <div>
        <div className="flex items-center gap-2 text-[11px] font-bold uppercase tracking-[0.14em] text-violet-600 dark:text-violet-400">
          <span aria-hidden className="h-1.5 w-1.5 rounded-full bg-violet-500" />
          {eyebrow}
        </div>
        <h2 className="mt-1.5 text-2xl font-bold tracking-tight text-slate-950 dark:text-slate-100">{title}</h2>
        <p className="mt-1 text-sm text-slate-500 dark:text-slate-400">{subtitle}</p>
      </div>

      {scope === 'configuration' && !canAccessConfiguration(hasPermission) ? (
        <AccessDenied whole />
      ) : (
        <div className="flex gap-8">
          <aside className="hidden w-64 shrink-0 lg:block">
            <div className="sticky top-24 rounded-2xl border border-slate-200/80 bg-white p-3 shadow-[0_2px_10px_rgba(15,23,42,0.025)] dark:border-slate-800 dark:bg-slate-900">
              <SettingsSidebar scope={scope} />
            </div>
          </aside>

          <div className="min-w-0 flex-1 space-y-4">
            {/* Mobile: the menu folds behind a button that says where you are. */}
            <button type="button" onClick={() => setMobileNavOpen(true)} aria-haspopup="dialog" aria-expanded={mobileNavOpen} className="flex min-h-11 w-full items-center justify-between gap-3 rounded-xl border border-slate-200 bg-white px-4 text-sm outline-offset-2 hover:bg-slate-50 focus-visible:outline-2 focus-visible:outline-violet-500 lg:hidden dark:border-slate-800 dark:bg-slate-900 dark:hover:bg-slate-800">
              <span className="min-w-0 truncate"><span className="text-slate-500 dark:text-slate-400">{title}{section ? ' · ' : ''}</span><span className="font-semibold text-slate-900 dark:text-slate-100">{section ?? ''}</span></span>
              <span className="flex shrink-0 items-center gap-1 text-xs font-semibold text-violet-700 dark:text-violet-300">{t('Changer')}<ChevronDown size={14} aria-hidden /></span>
            </button>

            {mobileNavOpen && (
              <div role="dialog" aria-modal="true" aria-label={title} className="fixed inset-0 z-[80] flex lg:hidden">
                <div className="absolute inset-0 bg-black/30" onClick={() => setMobileNavOpen(false)} />
                <div className="relative flex h-full w-[85%] max-w-xs flex-col overflow-y-auto bg-white p-5 shadow-xl dark:bg-slate-900">
                  <div className="mb-4 flex items-center justify-between">
                    <span className="text-sm font-bold text-slate-900 dark:text-slate-100">{title}</span>
                    <button type="button" onClick={() => setMobileNavOpen(false)} aria-label={t('Fermer le menu')} className="rounded-lg p-1 text-slate-400 hover:bg-slate-100 hover:text-slate-700 dark:hover:bg-slate-800 dark:hover:text-slate-200"><X size={18} /></button>
                  </div>
                  <SettingsSidebar scope={scope} onNavigate={() => setMobileNavOpen(false)} />
                </div>
              </div>
            )}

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
    <div role="alert" className="rounded-2xl border border-slate-200/80 bg-white p-10 text-center shadow-[0_2px_10px_rgba(15,23,42,0.025)] dark:border-slate-800 dark:bg-slate-900">
      <span className="mx-auto flex h-11 w-11 items-center justify-center rounded-xl bg-slate-100 text-slate-500 dark:bg-slate-800 dark:text-slate-400"><LockKeyhole size={20} aria-hidden /></span>
      <h3 className="mt-4 text-base font-bold text-slate-900 dark:text-slate-100">{t('Accès réservé')}</h3>
      <p className="mx-auto mt-1 max-w-md text-sm text-slate-500 dark:text-slate-400">{whole ? t('La configuration de l’organisation est réservée aux personnes qui disposent des droits correspondants.') : t('Vous n’avez pas les droits nécessaires pour cette section de la configuration.')} {t('Contactez un administrateur de votre organisation si vous en avez besoin.')}</p>
      <Link href="/settings/account/profile" className="mt-5 inline-flex items-center gap-2 text-xs font-semibold text-violet-700 outline-offset-2 hover:underline focus-visible:outline-2 focus-visible:outline-violet-500 dark:text-violet-400"><ArrowLeft size={13} aria-hidden />{t('Aller à mon compte')}</Link>
    </div>
  );
}
