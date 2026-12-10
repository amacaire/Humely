'use client';

import { usePathname, useRouter } from 'next/navigation';
import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState } from 'react';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { Compass, X } from 'lucide-react';
import { apiFetch } from '../../lib/api';
import { useAuth } from '../../lib/auth-context';
import { buildTourSteps, resolveStartIndex, type TourStep } from '../../lib/product-tour';
import { isQuickStartDismissed } from '../../lib/quickstart-dismissal';
import { useQuickStartGate } from '../../lib/quickstart-gate';
import { useT } from '../../lib/i18n';
import { CAME_BACK_TO_QUICK_START } from '../QuickStartDialog';
import type { NavGroup, ProductModule } from '../nav/nav-groups';
import { TourStage, type MenuControl } from './TourStage';

/* The guided tour of the product (steps and their order: lib/product-tour.ts; the stage and its motion: TourStage.tsx; the cards: TourCards.tsx).
   It opens the real pages and lights up what they contain. Its progress is stored on the account (PUT /me/tour), not in the browser: it
   follows the person across devices and organizations. */

type TourStatus = 'NOT_STARTED' | 'IN_PROGRESS' | 'COMPLETED' | 'DISMISSED';
type TourState = { status: TourStatus; stepId: string | null; autoStart: boolean; resumable: boolean };

type TourContextValue = {
  /** The tour exists on this surface (not the admin console). */
  available: boolean;
  /** Replays it from the beginning. */
  start: () => void;
  /** The menu group the current step is about: the sidebar holds it open (without changing what the person chose) so its pages can be seen. */
  focusedGroup: NavGroup['id'] | null;
};
const TourContext = createContext<TourContextValue>({ available: false, start: () => {}, focusedGroup: null });
export const useProductTour = () => useContext(TourContext);

const localState = (status: TourStatus, stepId: string | null): TourState => ({ status, stepId: status === 'COMPLETED' ? null : stepId, autoStart: false, resumable: status !== 'COMPLETED' && stepId !== null });
const QUERY_KEY = ['me', 'tour'];
/** Let the page settle before the tour appears on top of it. */
const AUTO_START_DELAY_MS = 700;
/** The veil fades out over this long when the visit is left. */
const LEAVE_MS = 170;

export function ProductTourProvider({ enabled, menu, children }: { enabled: boolean; /** The mobile menu drawer: the tour opens it for the steps that are about the menu. */ menu?: MenuControl; children: React.ReactNode }) {
  const { hasPermission, user } = useAuth();
  const queryClient = useQueryClient();
  const router = useRouter();
  const pathname = usePathname();
  // Same key and request as the sidebar: one call for both.
  const modules = useQuery<{ locked: ProductModule[] }>({ queryKey: ['org-modules'], queryFn: () => apiFetch('/modules'), enabled });
  const tour = useQuery<TourState>({ queryKey: QUERY_KEY, queryFn: () => apiFetch('/me/tour'), enabled, retry: false, staleTime: Infinity });
  const [index, setIndex] = useState<number | null>(null);
  const [finished, setFinished] = useState(false);
  const [leaving, setLeaving] = useState(false);
  const direction = useRef<1 | -1>(1);

  const steps: TourStep[] = buildTourSteps({ can: hasPermission, locked: new Set(modules.data?.locked ?? []) });

  const save = useCallback(async (status: Exclude<TourStatus, 'NOT_STARTED'>, stepId: string | null, restart = false) => {
    try {
      const next = await apiFetch<TourState>('/me/tour', { method: 'PUT', body: JSON.stringify({ status, ...(stepId ? { stepId } : {}), ...(restart ? { restart: true } : {}) }) });
      queryClient.setQueryData(QUERY_KEY, next);
    } catch {
      // Not worth interrupting someone's visit: what they see stays right, and the next write catches up.
      queryClient.setQueryData(QUERY_KEY, localState(status, stepId));
    }
  }, [queryClient]);

  /** The visit opens the page a step is about, so that what is explained is what is on screen. */
  const showPageOf = (target: TourStep | undefined) => { if (target?.route && pathname !== target.route) router.push(target.route); };

  const open = (at: number, restart: boolean) => {
    direction.current = 1;
    setFinished(false);
    setLeaving(false);
    setIndex(at);
    showPageOf(steps[at]);
    void save('IN_PROGRESS', steps[at]?.id ?? null, restart);
  };
  const latestOpen = useRef(open);
  useEffect(() => { latestOpen.current = open; });

  // The quick start sets the organization up; the tour shows the person around afterwards, never before. While a quick start is on screen, or is
  // about to open on the dashboard (an organization that has started nothing, a member who can set it up, not put off before), the tour waits.
  // It reads the dashboard's own request (same key: one call for both) for the two facts that decide it.
  const gate = useQuickStartGate();
  const neverOffered = enabled && tour.data?.autoStart === true;
  const canSetUp = hasPermission('organization.settings.manage') && hasPermission('analytics.view');
  const dashboard = useQuery<{ attention?: { campaigns?: { nothingStarted?: boolean } }; onboarding?: { completed?: boolean } }>({ queryKey: ['dashboard', '30d'], queryFn: () => apiFetch('/dashboard?period=30d'), enabled: neverOffered && canSetUp, retry: false });
  const quickStartDue = canSetUp && !gate.handled && !CAME_BACK_TO_QUICK_START && !isQuickStartDismissed(user?.tenantId, user?.id)
    && (dashboard.isLoading || (dashboard.data !== undefined && dashboard.data.attention?.campaigns?.nothingStarted === true && dashboard.data.onboarding?.completed !== true));
  const waitsForQuickStart = gate.open || quickStartDue;

  // Never offered before: it opens by itself, once. Finishing or quitting it never brings it back by itself.
  const autoStartDue = neverOffered && modules.isFetched && index === null && !waitsForQuickStart;
  const autoStarted = useRef(false);
  useEffect(() => {
    if (!autoStartDue || autoStarted.current) return;
    const timer = window.setTimeout(() => { autoStarted.current = true; latestOpen.current(0, false); }, AUTO_START_DELAY_MS);
    return () => window.clearTimeout(timer);
  }, [autoStartDue]);

  /** The veil fades out, then the tour is gone. With reduced motion there is no fade to wait for. */
  const close = (then?: () => void) => {
    const run = () => { setIndex(null); setFinished(false); setLeaving(false); then?.(); };
    if (window.matchMedia('(prefers-reduced-motion: reduce)').matches) { run(); return; }
    setLeaving(true);
    window.setTimeout(run, LEAVE_MS);
  };

  const finish = () => {
    setFinished(true);
    void save('COMPLETED', null);
  };
  const go = (to: number) => {
    direction.current = index !== null && to < index ? -1 : 1;
    setIndex(to);
    showPageOf(steps[to]);
    void save('IN_PROGRESS', steps[to].id);
  };
  const next = () => { if (index !== null && !leaving) { if (index >= steps.length - 1) finish(); else go(index + 1); } };
  const previous = () => { if (index !== null && index > 0 && !leaving) go(index - 1); };
  /** A step whose subject is not on this page (the assistant switched off by the organization, say) is passed over, in the direction of travel. */
  const passOver = () => {
    if (index === null) return;
    const to = index + direction.current;
    if (to >= steps.length) finish(); else go(Math.min(Math.max(to, 0), steps.length - 1));
  };
  // Quitting on the welcome card is declining, not interrupting: nothing to resume. Anywhere else the step is remembered.
  const quit = () => {
    if (index === null || leaving) return;
    const at = Math.min(index, steps.length - 1);
    void save('DISMISSED', at > 0 ? steps[at].id : null);
    close();
  };
  /** After the congratulations: back to the dashboard, where the quick start waits for an organization that has not set up yet. */
  const closeFinish = (goHome: boolean) => {
    if (leaving) return;
    close(() => { if (goHome && hasPermission('analytics.view') && pathname !== '/dashboard') router.push('/dashboard'); });
  };

  const resumeAt = resolveStartIndex(steps, tour.data?.stepId);
  const at = index === null ? null : Math.min(index, steps.length - 1);
  // The context is read by the whole application (the menu, the account menu, the dashboard): its value only changes when what they read changes,
  // not on every step of the tour, or each step would re-render the page behind it.
  const start = useCallback(() => latestOpen.current(0, true), []);
  const focusedGroup = at !== null && !finished && !leaving ? (steps[at].focusGroup ?? null) : null;
  const value = useMemo<TourContextValue>(() => ({ available: enabled, start, focusedGroup }), [enabled, start, focusedGroup]);

  return (
    <TourContext.Provider value={value}>
      {children}
      {at !== null && (
        <TourStage
          steps={steps} index={at} finished={finished} leaving={leaving} menu={menu}
          onNext={next} onPrevious={previous} onQuit={quit} onJump={go} onPassOver={passOver}
          onCloseFinish={closeFinish} onReplay={() => open(0, true)}
        />
      )}
      {enabled && index === null && tour.data?.resumable && modules.isFetched && (
        <ResumePill position={Math.max(1, resumeAt)} total={steps.length - 1} onResume={() => open(resumeAt, false)} onForget={() => void save('DISMISSED', null)} />
      )}
    </TourContext.Provider>
  );
}

/* ─── Offer to pick a left-over tour back up ─────────────────────────────────────────────────────────────────────────── */

function ResumePill({ position, total, onResume, onForget }: { position: number; total: number; onResume: () => void; onForget: () => void }) {
  const t = useT();
  return (
    <div role="region" aria-label={t('Visite guidée')} className="tour-pop fixed bottom-4 left-4 z-40 flex max-w-[calc(100vw-2rem)] items-center rounded-full border border-slate-200 bg-white p-1 shadow-[0_8px_24px_-8px_rgba(15,23,42,0.25)] lg:left-[272px] dark:border-slate-700 dark:bg-slate-900">
      <button type="button" onClick={onResume} className="inline-flex h-10 items-center gap-2.5 rounded-full pl-2 pr-3.5 text-[13px] font-medium text-slate-800 outline-none transition-colors hover:bg-slate-50 focus-visible:ring-2 focus-visible:ring-violet-500 motion-reduce:transition-none dark:text-slate-100 dark:hover:bg-slate-800">
        <span aria-hidden className="flex h-6 w-6 items-center justify-center rounded-full bg-violet-50 text-violet-600 dark:bg-violet-500/15 dark:text-violet-300"><Compass size={14} strokeWidth={1.75} /></span>
        <span>{t('Reprendre la visite guidée')}</span>
        <span className="text-xs tabular-nums text-slate-400 dark:text-slate-500">{position} / {total}</span>
      </button>
      <button type="button" onClick={onForget} aria-label={t('Ne plus proposer la visite guidée')} title={t('Ne plus proposer la visite guidée')} className="flex h-10 w-10 items-center justify-center rounded-full text-slate-400 outline-none transition-colors hover:bg-slate-100 hover:text-slate-700 focus-visible:ring-2 focus-visible:ring-violet-500 motion-reduce:transition-none dark:hover:bg-slate-800 dark:hover:text-slate-200">
        <X size={15} strokeWidth={1.75} aria-hidden />
      </button>
    </div>
  );
}
