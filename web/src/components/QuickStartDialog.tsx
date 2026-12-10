"use client";

import { useRouter } from 'next/navigation';
import { useEffect, useRef, useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import { ArrowLeft, ArrowRight, Loader2, X } from 'lucide-react';
import { apiFetch, type AuthUser } from '../lib/api';
import { useAuth } from '../lib/auth-context';
import { gamificationApi } from '../lib/gamification-api';
import { tx, useT } from '../lib/i18n';
import { registerQuickStartOpen } from '../lib/quickstart-gate';
import { essentialProgress, isSettled, readiness as readinessOf, setupStatus, type SetupStepKey, type SmtpFacts } from '../lib/quickstart-status';
import { DirectorySyncDialog } from './integrations/DirectorySyncDialog';
import { MfaStep } from './quickstart/MfaStep';
import { PeopleStep, type Connection, type PeopleStats } from './quickstart/PeopleStep';
import { QuickStartRail } from './quickstart/QuickStartRail';
import { ReadySummary, type StepMeta } from './quickstart/ReadySummary';
import { SmtpStep, type SmtpConfig } from './quickstart/SmtpStep';
import { btnGhost, btnPrimary, btnSecondary, rise } from './quickstart/quickstart-ui';

const STEPS: StepMeta[] = [
  { key: 'users', title: tx('Collaborateurs'), essential: true, action: { todo: tx('Ajouter'), settled: tx('Modifier') } },
  { key: 'smtp', title: tx('Envoi des e-mails'), essential: true, action: { todo: tx('Configurer'), settled: tx('Modifier') } },
  { key: 'mfa', title: tx('Sécurité du compte'), essential: false, action: { todo: tx('Activer'), settled: tx('Modifier') } },
];
const SUMMARY = STEPS.length; // index of the summary screen

/**
 * True when this page load is the return from a directory consent started in the quick start (`?quickstart=1`). Captured as the module loads:
 * the layout removes the parameters from the address as soon as it mounts, before the dashboard (which would otherwise open a second quick start
 * on top of the one the layout reopens) can read them.
 */
export const CAME_BACK_TO_QUICK_START = typeof window !== 'undefined' && new URLSearchParams(window.location.search).get('quickstart') === '1';

/** GET /settings/smtp answers an empty body when nothing is saved yet (the API returns null): that is "not configured", not an error. */
async function fetchSmtpConfig(): Promise<SmtpConfig> {
  try {
    return (await apiFetch<SmtpConfig>('/settings/smtp')) ?? null;
  } catch (cause) {
    if (cause instanceof SyntaxError) return null;
    throw cause;
  }
}

const FOCUSABLE = 'a[href], button:not([disabled]), input:not([disabled]), select:not([disabled]), textarea:not([disabled]), [tabindex]:not([tabindex="-1"])';

type Props = { open: boolean; onStart: () => void; starting: boolean; onClose: () => void; notice?: string; connectError?: string; connectErrorProvider?: 'microsoft' | 'google' };

/**
 * Quick start: a guided set-up toward a first simulation. The two settings without which no campaign can leave (people, sending server),
 * then the account's own security (recommended), then a summary built from the server's real state. The rail shows where the person is and
 * what is really done; every step saves through its own button and says so; moving between steps never saves, never loses what was typed
 * (every step stays mounted) and never changes anything. Closing (cross, Escape, "Terminer plus tard") only hides the dialog.
 * `onStart` — recording the walkthrough as finished — is only offered once the essentials are in place.
 * The panel is mounted only while open, so each opening starts from the server's state again.
 */
export function QuickStartDialog(props: Props) {
  return props.open ? <QuickStartPanel {...props} /> : null;
}

function QuickStartPanel({ onStart, starting, onClose, notice, connectError, connectErrorProvider }: Props) {
  const t = useT();
  // The guided tour opens once this is out of the way (lib/quickstart-gate.ts).
  useEffect(() => registerQuickStartOpen(), []);
  const router = useRouter();
  const { hasPermission } = useAuth();
  // null until the person picks a step; then the facts have loaded, the panel opens on the first thing left to do (see below).
  const [picked, setPicked] = useState<number | null>(null);
  const [connectProvider, setConnectProvider] = useState<'microsoft' | 'google' | null>(null);
  // The backup codes of the two-step sign-in are shown once: until they are acknowledged, the footer offers no way to move on.
  const [codesPending, setCodesPending] = useState(false);
  const panelRef = useRef<HTMLDivElement>(null);
  // Where the consent brings the admin back: the screen this quick start was opened from.
  const [returnTo] = useState(() => {
    if (typeof window === 'undefined') return '/dashboard?quickstart=1';
    return window.location.pathname.startsWith('/employees') ? '/employees?quickstart=1' : '/dashboard?quickstart=1';
  });

  const can = { viewPeople: hasPermission('employees.view'), addPeople: hasPermission('employees.create'), viewSmtp: hasPermission('smtp.view'), editSmtp: hasPermission('smtp.edit'), testSmtp: hasPermission('smtp.test'), createCampaign: hasPermission('campaigns.create') };
  // The real state of each setting, read from the server: the steps, the progress and the summary all derive from it.
  const { data: integration } = useQuery<{ connections: Connection[] }>({ queryKey: ['microsoft-integration'], queryFn: () => apiFetch('/integrations/microsoft') });
  const { data: googleIntegration } = useQuery<{ connections: Connection[] }>({ queryKey: ['google-workspace-integration'], queryFn: () => apiFetch('/integrations/google-workspace') });
  const directories: Connection[] = [
    ...(integration?.connections ?? []).map((c) => ({ ...c, provider: 'microsoft' as const })),
    ...(googleIntegration?.connections ?? []).filter((c) => c.authStatus !== 'REAUTH_REQUIRED').map((c) => ({ ...c, provider: 'google' as const })),
  ];
  const { data: employeeStats } = useQuery<PeopleStats>({ queryKey: ['employees', 'stats'], queryFn: () => apiFetch('/employees/stats'), enabled: can.viewPeople });
  const { data: smtpConfig, isLoading: smtpLoading } = useQuery<SmtpConfig>({ queryKey: ['smtp-config'], queryFn: fetchSmtpConfig, enabled: can.viewSmtp });
  const { data: me } = useQuery<AuthUser>({ queryKey: ['auth', 'me'], queryFn: () => apiFetch('/auth/me') });
  const { data: exposure } = useQuery<{ enabled: boolean }>({ queryKey: ['exposure', 'overview'], queryFn: () => apiFetch('/exposure/overview'), retry: false });
  const { data: league } = useQuery<{ enabled: boolean }>({ queryKey: ['gamification-settings'], queryFn: gamificationApi.settings, retry: false });
  const status = setupStatus({ employees: employeeStats?.total, activeEmployees: employeeStats?.active, smtp: smtpConfig === undefined ? undefined : (smtpConfig as SmtpFacts), mfaEnabled: me?.mfaEnabled });
  const readiness = readinessOf(status);
  const progress = essentialProgress(status.steps);

  // Opening: on the first essential still to do — and on the summary when everything is already in place — rather than always on the first
  // screen. Only while nothing was picked, and not when coming back from a directory consent (that return is about people). Decided once.
  const factsLoaded = (!can.viewPeople || employeeStats !== undefined) && (!can.viewSmtp || smtpConfig !== undefined) && me !== undefined;
  const returning = Boolean(notice || connectError);
  if (picked === null && factsLoaded) {
    const firstMissing = status.missing.length > 0 ? STEPS.findIndex((s) => s.key === status.missing[0]) : -1;
    setPicked(returning ? 0 : firstMissing >= 0 ? firstMissing : readiness === 'ready' ? SUMMARY : 0);
  }
  const index = picked ?? 0;
  const go = (i: number) => setPicked(Math.max(0, Math.min(SUMMARY, i)));

  // Open: remember what had focus, keep the page behind still, give it back on close.
  useEffect(() => {
    const previous = document.activeElement as HTMLElement | null;
    const overflow = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    return () => { document.body.style.overflow = overflow; previous?.focus?.(); };
  }, []);

  // Each step's heading takes focus when it opens (and the first one when the dialog opens).
  useEffect(() => {
    const id = requestAnimationFrame(() => document.getElementById(`quickstart-heading-${index}`)?.focus({ preventScroll: false }));
    return () => cancelAnimationFrame(id);
  }, [index]);

  // Escape closes; Tab stays inside the dialog — listened on the document, so it holds even when the focused control has just
  // disappeared (a form replaced by its result). Both belong to the directory dialog while it is on top.
  useEffect(() => {
    if (connectProvider) return;
    const onKey = (event: KeyboardEvent) => {
      if (event.key === 'Escape') { onClose(); return; }
      const panel = panelRef.current;
      if (event.key !== 'Tab' || !panel) return;
      const items = Array.from(panel.querySelectorAll<HTMLElement>(FOCUSABLE)).filter((el) => el.offsetParent !== null);
      if (items.length === 0) return;
      const first = items[0], last = items[items.length - 1];
      const inside = panel.contains(document.activeElement);
      if (!inside) { event.preventDefault(); (event.shiftKey ? last : first).focus(); }
      else if (event.shiftKey && document.activeElement === first) { event.preventDefault(); last.focus(); }
      else if (!event.shiftKey && document.activeElement === last) { event.preventDefault(); first.focus(); }
    };
    document.addEventListener('keydown', onKey);
    return () => document.removeEventListener('keydown', onKey);
  }, [connectProvider, onClose]);

  const current = index < SUMMARY ? STEPS[index] : null;
  const currentStatus = current ? status.steps[current.key as SetupStepKey] : null;
  const finishAndPlan = () => { onStart(); router.push('/campaigns?create=1'); };
  const firstMissing = status.missing.length > 0 ? STEPS.findIndex((s) => s.key === status.missing[0]) : -1;
  const stepClass = (i: number) => (index === i ? rise : '');

  return (
    <div className="fixed inset-0 z-[100] flex items-stretch justify-center bg-slate-950/50 sm:items-center sm:p-4 motion-safe:animate-[login-in_200ms_ease-out_both]">
      <div ref={panelRef} role="dialog" aria-modal="true" aria-labelledby="quickstart-title" className="flex h-dvh w-full flex-col overflow-hidden bg-white text-slate-900 shadow-2xl shadow-slate-950/30 sm:h-[min(820px,calc(100dvh-2rem))] sm:max-w-[1080px] sm:rounded-2xl md:flex-row dark:bg-slate-900 dark:text-slate-100">
        <QuickStartRail meta={STEPS} steps={status.steps} current={index} summaryIndex={SUMMARY} readiness={readiness} progress={progress} onSelect={go} onClose={onClose} />

        <div className="relative flex min-h-0 min-w-0 flex-1 flex-col">
          <button type="button" onClick={onClose} aria-label={t('Fermer le démarrage rapide')} className="absolute right-4 top-4 z-10 hidden h-10 w-10 items-center justify-center rounded-lg text-slate-600 outline-none hover:bg-slate-100 hover:text-slate-900 focus-visible:ring-2 focus-visible:ring-violet-500 md:flex dark:text-slate-300 dark:hover:bg-slate-800 dark:hover:text-white"><X size={18} aria-hidden /></button>

          <div className="min-h-0 flex-1 overflow-y-auto overscroll-contain px-5 sm:px-8 md:px-12">
            <div className="@container mx-auto max-w-[40rem] py-7 md:mx-0 md:py-11">
              {/* Every step stays mounted: going back and forth keeps what was typed and never re-runs anything. */}
              <div hidden={index !== 0} className={stepClass(0)}><PeopleStep index={0} status={status.steps.users} stats={employeeStats} canView={can.viewPeople} canCreate={can.addPeople} connections={directories} onConnect={setConnectProvider} onNavigate={onClose} notice={notice} connectError={connectError} connectErrorProvider={connectErrorProvider} /></div>
              <div hidden={index !== 1} className={stepClass(1)}><SmtpStep index={1} config={smtpConfig} loading={smtpLoading} canView={can.viewSmtp} canEdit={can.editSmtp} canTest={can.testSmtp} /></div>
              <div hidden={index !== 2} className={stepClass(2)}><MfaStep index={2} mfaEnabled={me?.mfaEnabled} onDone={() => go(SUMMARY)} onCodesShown={setCodesPending} /></div>
              {index === SUMMARY && <div className={rise}><ReadySummary index={SUMMARY} steps={status.steps} meta={STEPS} readiness={readiness} missingCount={status.missing.length} stats={employeeStats} exposureEnabled={exposure?.enabled} leagueEnabled={league?.enabled} onGoTo={go} onNavigate={onClose} /></div>}
            </div>
          </div>

          <footer className="grid shrink-0 grid-cols-2 items-center gap-x-3 gap-y-2 border-t border-slate-200 bg-white px-5 py-3.5 pb-[max(0.875rem,env(safe-area-inset-bottom))] sm:flex sm:flex-wrap sm:justify-between sm:px-8 md:px-12 dark:border-slate-800 dark:bg-slate-900">
            {index > 0 ? <button type="button" onClick={() => go(index - 1)} className={`${btnGhost} order-2 justify-self-start sm:order-none`}><ArrowLeft size={15} aria-hidden />{t('Précédent')}</button> : <span className="hidden sm:block" />}
            {current && currentStatus ? (
              current.key === 'mfa' && codesPending ? null
                : isSettled(currentStatus)
                ? <button type="button" onClick={() => go(index + 1)} className={`${btnPrimary} order-1 col-span-2 sm:order-none sm:col-span-1`}>{t('Continuer')}<ArrowRight size={15} aria-hidden /></button>
                : <button type="button" onClick={() => go(index + 1)} className={`${btnSecondary} order-1 col-span-2 sm:order-none sm:col-span-1`}>{current.essential ? t('Passer pour l’instant') : t('Plus tard')}<ArrowRight size={15} aria-hidden /></button>
            ) : status.ready ? (
              <div className="contents sm:flex sm:flex-wrap sm:items-center sm:justify-end sm:gap-2">
                <button type="button" onClick={onStart} disabled={starting} className={`${can.createCampaign ? btnGhost : btnPrimary} order-3 justify-self-end sm:order-none`}>{starting ? <><Loader2 size={15} aria-hidden className="motion-safe:animate-spin" />{t('Enregistrement…')}</> : t('Terminer la configuration')}</button>
                {can.createCampaign && <button type="button" onClick={finishAndPlan} disabled={starting} className={`${btnPrimary} order-1 col-span-2 sm:order-none sm:col-span-1`}>{readiness === 'ready' ? t('Planifier ma première campagne') : t('Planifier une campagne')}<ArrowRight size={15} aria-hidden /></button>}
              </div>
            ) : (
              <div className="contents sm:flex sm:flex-wrap sm:items-center sm:justify-end sm:gap-2">
                <button type="button" onClick={onClose} className={`${btnGhost} order-3 justify-self-end sm:order-none`}>{t('Terminer plus tard')}</button>
                {firstMissing >= 0 && <button type="button" onClick={() => go(firstMissing)} className={`${btnPrimary} order-1 col-span-2 sm:order-none sm:col-span-1`}>{t('Reprendre : {step}', { step: t(STEPS[firstMissing].title).toLowerCase() })}<ArrowRight size={15} aria-hidden /></button>}
              </div>
            )}
          </footer>
        </div>
      </div>
      {/* Remounted per directory so it opens on the one that was chosen; both return to the screen this quick start came from. */}
      <DirectorySyncDialog key={connectProvider ?? 'none'} open={connectProvider !== null} onClose={() => setConnectProvider(null)} returnTo={returnTo} initialProvider={connectProvider ?? 'microsoft'} />
    </div>
  );
}
