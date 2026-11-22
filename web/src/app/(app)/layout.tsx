"use client";

import Link from 'next/link';
import { usePathname, useRouter } from 'next/navigation';
import { AlertTriangle, LogOut, Menu, ShieldHalf } from 'lucide-react';
import { useEffect, useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import { apiFetch } from '../../lib/api';
import { useAuth, useRequireAuth } from '../../lib/auth-context';
import { homePath } from '../../lib/home-path';
import { useMemberAvatars } from '../../lib/member-avatars';
import { applyTheme, watchSystemTheme, type ThemePreference } from '../../lib/theme';
import { isLanguage, setLanguage, useLanguage, useLocale, useT } from '../../lib/i18n';
import { OrgSwitcher, type MyOrganization } from '../../components/OrgSwitcher';
import { OrgAvatar } from '../../components/OrgAvatar';
import { NotificationBell } from '../../components/NotificationBell';
import { ThemeToggle } from '../../components/ThemeToggle';
import { QuickStartButton } from '../../components/QuickStartButton';
import { QuickStartDialog } from '../../components/QuickStartDialog';
import { HumelyLogo } from '../../components/brand/HumelyLogo';
import { AssistantWidget } from '../../components/assistant/AssistantWidget';
import { TenantConflictDialog } from '../../components/TenantConflictDialog';
import { MobileNavDrawer } from '../../components/nav/MobileNavDrawer';
import { ProductTourProvider } from '../../components/tour/ProductTour';
import { SidebarNav } from '../../components/nav/SidebarNav';
import { TopbarSearch } from '../../components/nav/TopbarSearch';
import { UserMenu } from '../../components/nav/UserMenu';
import { IS_ADMIN_SURFACE } from '../../lib/app-surface';
import { canAccessPath } from '../../lib/route-access';
import { AccessDenied } from '../../components/training/AccessDenied';
import { ReadOnlyBanner } from '../../components/commercial/ReadOnlyBanner';

type Organization = { id: string; name: string; logoUrl?: string | null; status?: 'ACTIVE' | 'SUSPENDED' | 'ARCHIVED'; deletionScheduledAt?: string | null; aiAssistant?: { enabled?: boolean; showWidget?: boolean } };

export default function AppLayout({ children }: { children: React.ReactNode }) {
  const ready = useRequireAuth();
  const t = useT();
  const locale = useLocale();
  const { user, logout, hasPermission, switchOrganization } = useAuth();
  // One's own photo comes with the colleagues' (cached map), not with the session — see AuthService.toUserResponse.
  const memberAvatars = useMemberAvatars();
  const pathname = usePathname();
  const router = useRouter();
  // The admin console build (lib/app-surface.ts) keeps this shell but none of the organisation's own chrome: no switcher, quick
  // start, notifications or assistant — those belong to the SaaS, and the console works across organisations.
  const admin = IS_ADMIN_SURFACE;
  // One rule for every page (lib/route-access.ts), the same data that draws the menus: a member who types the address of a module they do not hold gets "Accès réservé",
  // never the page. The API refuses the calls anyway; this is the clear answer, not the protection. Unknown session (still loading) is not a refusal.
  const denied = !admin && Boolean(user) && !canAccessPath(pathname, hasPermission, Boolean(user?.isPlatformAdmin));
  const { data: organization } = useQuery<Organization>({
    queryKey: ['organization', 'me'],
    queryFn: () => apiFetch<Organization>('/organizations/me'),
    enabled: ready && !admin,
    retry: false,
  });
  // GET /organizations/me returns the organisation's profile to every member (organizations.service.ts#toProfile), including
  // the AI widget switches — read off the query above rather than the admin-only /settings/ai-assistant endpoint.
  // Missing keys default to visible, matching DEFAULT_AI_ASSISTANT_SETTINGS server-side.
  const aiWidgetVisible = organization?.aiAssistant?.enabled !== false && organization?.aiAssistant?.showWidget !== false;
  // Almost every account has exactly one organization — this stays a lightweight list call
  // (id/name/role only) rather than something that needs its own loading state to gate the page.
  const { data: myOrganizations } = useQuery<MyOrganization[]>({
    queryKey: ['organizations', 'mine'],
    queryFn: () => apiFetch<MyOrganization[]>('/organizations/mine'),
    enabled: ready && !admin,
    retry: false,
  });

  // Personal (Settings → Mon compte → Préférences). "Système" is resolved against the OS at apply
  // time and kept live with a matchMedia listener while it stays the active choice — see lib/theme.ts.
  const { data: preferences } = useQuery<{ theme: ThemePreference; language?: string }>({
    queryKey: ['me', 'preferences'],
    queryFn: () => apiFetch('/me/preferences'),
    enabled: ready,
    retry: false,
  });
  useEffect(() => {
    applyTheme(preferences?.theme);
    return watchSystemTheme(preferences?.theme, () => applyTheme(preferences?.theme));
  }, [preferences?.theme]);
  // The account's saved language wins over the one remembered in this browser (another person may have used it, or it was changed on another device).
  useEffect(() => {
    if (isLanguage(preferences?.language)) setLanguage(preferences.language);
  }, [preferences?.language]);
  const language = useLanguage();
  useEffect(() => {
    document.documentElement.lang = language;
    return () => { document.documentElement.lang = 'fr'; };
  }, [language]);

  const [menuOpen, setMenuOpen] = useState(false);
  // Coming back from the Microsoft or Google consent started in the quick start: reopen it, and confirm the connection once.
  const [returnState] = useState(() => {
    if (typeof window === 'undefined') return { open: false, connected: false, provider: 'microsoft' as 'microsoft' | 'google', error: undefined as string | undefined };
    const params = new URLSearchParams(window.location.search);
    const google = params.has('google') || params.has('google_error');
    const connected = params.get('microsoft') === 'connected' || params.get('google') === 'connected' || params.get('google') === 'renewed';
    return { open: params.get('quickstart') === '1', connected, provider: google ? ('google' as const) : ('microsoft' as const), error: params.get('microsoft_error') ?? params.get('google_error') ?? undefined };
  });
  const [welcomeOpen, setWelcomeOpen] = useState(returnState.open);
  useEffect(() => {
    const params = new URLSearchParams(window.location.search);
    // Only when the quick start is the one coming back: the integrations page reads (and cleans) its own parameters.
    if (!params.has('quickstart')) return;
    params.delete('quickstart');
    params.delete('microsoft');
    params.delete('microsoft_error');
    params.delete('google');
    params.delete('google_error');
    const query = params.toString();
    window.history.replaceState(null, '', `${window.location.pathname}${query ? `?${query}` : ''}`);
  }, []);

  if (!ready) {
    return <div className="flex min-h-screen items-center justify-center bg-[#f7f8fc] text-sm text-slate-400 dark:bg-slate-950 dark:text-slate-500">{t('Chargement…')}</div>;
  }

  const orgName = organization?.name ?? '…';
  const orgId = organization?.id ?? user?.tenantId ?? '';
  const userLabel = user?.name ?? user?.email ?? '';
  // The switcher only earns its place in the UI once there's actually something to switch to or
  // create — otherwise it's a panel with nothing in it, pure noise for the common single-org
  // account, which just gets the same organization badge without the interactive chrome.
  const showOrgSwitcher = (myOrganizations?.length ?? 0) > 1 || Boolean(user?.canCreateOrganizations);

  async function handleSwitch(organizationId: string) {
    const next = await switchOrganization(organizationId);
    if (next) router.push(homePath(next.permissions));
  }

  // One block, rendered twice: as the permanent desktop sidebar and inside the mobile drawer.
  const sidebar = (onNavigate?: () => void) => (
    <>
      <div className="flex h-[72px] shrink-0 items-center justify-center border-b border-slate-100 px-6 dark:border-slate-800">
        <Link href={homePath(user?.permissions)} onClick={onNavigate} className="flex items-center gap-2.5 rounded-lg outline-none focus-visible:ring-2 focus-visible:ring-violet-400">
          <HumelyLogo height={42} priority className="dark:hidden" />
          <HumelyLogo height={42} variant="white" className="hidden dark:block" />
        </Link>
      </div>
      <SidebarNav pathname={pathname} can={hasPermission} isPlatformAdmin={Boolean(user?.isPlatformAdmin)} onNavigate={onNavigate} />
      <div className="shrink-0 border-t border-slate-100 p-3 dark:border-slate-800">
        {admin ? (
          <div className="flex items-center gap-2.5 rounded-xl border border-amber-200 bg-amber-50/70 px-2.5 py-2 dark:border-amber-900/60 dark:bg-amber-950/30">
            <ShieldHalf size={18} aria-hidden className="shrink-0 text-amber-600 dark:text-amber-400" />
            <span className="min-w-0 flex-1"><span className="block truncate text-xs font-semibold text-slate-800 dark:text-slate-200">{t('Console d’administration')}</span><span className="text-[10px] text-slate-500 dark:text-slate-400">{t('Toutes les organisations')}</span></span>
          </div>
        ) : showOrgSwitcher ? (
          <OrgSwitcher organizations={myOrganizations ?? []} currentOrgId={orgId} currentOrgName={orgName} canCreate={Boolean(user?.canCreateOrganizations)} onSwitch={handleSwitch} placement="above" />
        ) : (
          <div className="flex items-center gap-2.5 rounded-xl border border-slate-200 bg-slate-50/70 px-2.5 py-2 dark:border-slate-700 dark:bg-slate-800/50">
            <OrgAvatar id={orgId} name={orgName} logoUrl={organization?.logoUrl} />
            <span className="min-w-0 flex-1"><span className="block truncate text-xs font-semibold text-slate-800 dark:text-slate-200">{orgName}</span><span className="text-[10px] text-slate-600 dark:text-slate-400">{t('Organisation')}</span></span>
          </div>
        )}
      </div>
    </>
  );

  return (
    <ProductTourProvider enabled={!admin}>
    <div className="min-h-screen bg-[#f7f8fc] text-slate-900 dark:bg-slate-950 dark:text-slate-100">
      <a href="#contenu" className="sr-only z-[100] rounded-lg bg-white px-4 py-2 text-xs font-semibold text-violet-700 shadow-lg focus:not-sr-only focus:fixed focus:left-4 focus:top-4 dark:bg-slate-900 dark:text-violet-300">{t('Aller au contenu')}</a>
      <aside className="fixed inset-y-0 left-0 z-30 hidden h-screen w-[250px] flex-col border-r border-slate-200/80 bg-white lg:flex dark:border-slate-800 dark:bg-slate-900">{sidebar()}</aside>
      <MobileNavDrawer open={menuOpen} onClose={() => setMenuOpen(false)}>{sidebar(() => setMenuOpen(false))}</MobileNavDrawer>
      <main className="min-w-0 lg:pl-[250px]">
        <header className="sticky top-0 z-20 flex h-[72px] items-center justify-between gap-3 border-b border-slate-200/80 bg-white/90 px-4 backdrop-blur-xl md:px-8 dark:border-slate-800 dark:bg-slate-900/90">
          <div className="flex min-w-0 shrink-0 items-center gap-3">
            <button type="button" onClick={() => setMenuOpen(true)} aria-label={t('Ouvrir le menu')} aria-haspopup="dialog" aria-expanded={menuOpen} className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl border border-slate-200 text-slate-600 outline-none hover:bg-slate-50 focus-visible:ring-2 focus-visible:ring-violet-400 lg:hidden dark:border-slate-700 dark:text-slate-300 dark:hover:bg-slate-800"><Menu size={18} aria-hidden /></button>
          </div>
          {admin ? (
            <div className="flex shrink-0 items-center gap-3">
              <ThemeToggle />
              <span className="hidden text-sm text-slate-500 sm:inline dark:text-slate-400">{userLabel}</span>
              <button type="button" onClick={logout} className="inline-flex h-10 items-center gap-2 rounded-xl border border-slate-200 px-3 text-sm font-semibold text-slate-700 outline-none hover:bg-slate-50 focus-visible:ring-2 focus-visible:ring-violet-400 dark:border-slate-700 dark:text-slate-200 dark:hover:bg-slate-800"><LogOut size={15} aria-hidden />{t('Se déconnecter')}</button>
            </div>
          ) : (
            <div className="flex min-w-0 flex-1 items-center justify-end gap-3">
              {/* The search takes the room the buttons leave (up to a wide field), right next to the quick start. */}
              <TopbarSearch />
              {/* The quick start sets the organisation up: only for those who can (its completion needs organization.settings.manage). */}
              {hasPermission('organization.settings.manage') && <QuickStartButton onOpen={() => setWelcomeOpen(true)} />}
              <ThemeToggle />
              <NotificationBell />
              <UserMenu name={userLabel} role={user?.role} avatarDataUrl={user ? memberAvatars[user.id] : null} onLogout={logout} />
            </div>
          )}
        </header>
        {/* A client switched off by its owner (suspended or archived): told to EVERY member, on every page — they would otherwise meet closed modules without knowing why. */}
        {!admin && organization?.status && organization.status !== 'ACTIVE' && (
          <div role="status" className="border-b border-amber-200 bg-amber-50 px-4 py-3 text-xs text-amber-900 md:px-8 dark:border-amber-500/30 dark:bg-amber-500/10 dark:text-amber-200">
            <span className="mx-auto flex max-w-[1450px] flex-wrap items-center gap-x-3 gap-y-1">
              <AlertTriangle size={14} aria-hidden className="shrink-0" />
              <span className="font-semibold">{organization.status === 'ARCHIVED' ? t('Cette organisation est archivée') : t('Cette organisation est suspendue')}</span>
              <span>{t('Les simulations, formations et envois sont à l’arrêt ; aucune donnée n’est supprimée.')}</span>
              {user?.role === 'OWNER' ? <Link href={`/organizations/${organization.id}`} className="font-semibold underline underline-offset-2">{t('La réactiver')}</Link> : <span>{t('Son propriétaire peut la réactiver.')}</span>}
            </span>
          </div>
        )}
        {/* An erasure the owner asked for is pending: told to everyone who manages the organisation until it is cancelled, on every page —
            a co-administrator who never opens "Données & confidentialité" would otherwise find out when the data is gone. */}
        {!admin && organization?.deletionScheduledAt && hasPermission('organization.settings.manage') && (
          <div role="alert" className="border-b border-rose-200 bg-rose-50 px-4 py-3 text-xs text-rose-800 md:px-8 dark:border-rose-500/30 dark:bg-rose-500/10 dark:text-rose-200">
            <span className="mx-auto flex max-w-[1450px] flex-wrap items-center gap-x-3 gap-y-1">
              <AlertTriangle size={14} aria-hidden className="shrink-0" />
              <span className="font-semibold">{t('La suppression de cette organisation est demandée')}</span>
              <span>{t('Toutes ses données seront effacées à partir du {date}.', { date: new Date(organization.deletionScheduledAt).toLocaleDateString(locale, { day: 'numeric', month: 'long', year: 'numeric' }) })}</span>
              <Link href="/settings/organization/data" className="font-semibold underline underline-offset-2">{t('Voir ou annuler la demande')}</Link>
            </span>
          </div>
        )}
        {!admin && <ReadOnlyBanner />}
        <div id="contenu" tabIndex={-1} className={`mx-auto px-4 py-6 outline-none md:px-8 md:py-9 ${/^\/formations\/[^/]+\/edit$/.test(pathname) ? 'max-w-none' : 'max-w-[1450px]'}`}>{denied ? <AccessDenied /> : children}</div>
      </main>
      {/* Reopened from the quick-start button: closing it only hides the dialog, no setup state is changed. */}
      <QuickStartDialog open={!admin && welcomeOpen && hasPermission('organization.settings.manage')} onStart={() => setWelcomeOpen(false)} onClose={() => setWelcomeOpen(false)} starting={false} notice={returnState.connected ? (returnState.provider === 'google' ? t('Votre annuaire Google Workspace est relié. Vous pouvez maintenant importer vos collaborateurs.') : t('Votre annuaire Microsoft 365 est relié. Vous pouvez maintenant importer vos collaborateurs.')) : undefined} connectError={returnState.error} connectErrorProvider={returnState.provider} />
      <TenantConflictDialog organizationName={organization?.name} />
      {!admin && aiWidgetVisible && <AssistantWidget firstName={user?.name?.split(' ')[0]} />}
    </div>
    </ProductTourProvider>
  );
}
