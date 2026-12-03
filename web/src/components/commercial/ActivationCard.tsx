'use client';

import Link from 'next/link';
import { useState, useSyncExternalStore } from 'react';
import { ArrowRight, Check, ChevronDown, Circle, Clock, Lock } from 'lucide-react';
import { useQuery } from '@tanstack/react-query';
import { apiFetch } from '../../lib/api';
import { useAuth } from '../../lib/auth-context';
import { useT } from '../../lib/i18n';

type Step = { id: string; title: string; why: string; detail: string | null; done: boolean | null; href: string; cta: string; minutes: number; blockedBy: string | null };
type Activation = { steps: Step[]; done: number; total: number; percent: number; nextStepId: string | null; sendingReady: boolean; trial: { active: boolean; daysLeft: number | null; endsAt: string | null } };

const KEY = 'humely_activation_collapsed';
const listeners = new Set<() => void>();
const read = () => { try { return window.localStorage.getItem(KEY) === '1'; } catch { return false; } };
const write = (value: boolean) => { try { window.localStorage.setItem(KEY, value ? '1' : '0'); } catch { /* private mode: the choice simply is not kept */ } listeners.forEach((l) => l()); };
const subscribe = (l: () => void) => { listeners.add(l); window.addEventListener('storage', l); return () => { listeners.delete(l); window.removeEventListener('storage', l); }; };

/**
 * The path to the first perceived value: real progress (every step reads a fact about the organisation, never a promise), the one next action, what blocks
 * what, and — during the trial — how many days remain and that nothing is charged by itself. Collapsible, never gone until everything is done: the progress is
 * computed by the server, so leaving and coming back resumes exactly where the organisation is.
 */
export function ActivationCard() {
  const t = useT();
  const { hasPermission } = useAuth();
  const canSetUp = hasPermission('organization.settings.manage');
  const { data } = useQuery<Activation>({ queryKey: ['onboarding', 'activation'], queryFn: () => apiFetch('/onboarding/activation'), staleTime: 30_000, enabled: canSetUp });
  const collapsed = useSyncExternalStore(subscribe, read, () => false);
  const [showAll, setShowAll] = useState(false);
  if (!canSetUp || !data || data.done >= data.total) return null;

  const next = data.steps.find((s) => s.id === data.nextStepId);
  const titleOf = (id: string | null) => data.steps.find((s) => s.id === id)?.title.toLowerCase();

  return (
    <section aria-labelledby="activation-title" data-tour="activation" className="rounded-2xl border border-violet-200 bg-gradient-to-br from-violet-50/70 via-white to-indigo-50/50 p-5 dark:border-slate-800 dark:from-slate-900 dark:via-slate-900 dark:to-slate-900">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="min-w-0">
          <h3 id="activation-title" className="text-sm font-bold text-slate-900 dark:text-slate-100">{t('{done, plural, one {Mise en route · # étape sur {total}} other {Mise en route · # étapes sur {total}}}', { done: data.done, total: data.total })}</h3>
          {data.trial.active && data.trial.daysLeft !== null && (
            <p className="mt-0.5 flex items-center gap-1.5 text-xs text-slate-600 dark:text-slate-400"><Clock size={12} aria-hidden />{data.trial.daysLeft === 0 ? t('Essai gratuit : dernier jour.') : t('{count, plural, one {Essai gratuit : # jour restant.} other {Essai gratuit : # jours restants.}}', { count: data.trial.daysLeft })} {t('Aucun paiement n’est déclenché automatiquement.')}</p>
          )}
        </div>
        <div className="flex items-center gap-2">
          {next && !collapsed && (
            <Link href={next.href} className="inline-flex min-h-10 items-center gap-2 rounded-full bg-indigo-600 px-5 text-sm font-semibold text-white shadow-sm hover:bg-indigo-500 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-indigo-600">
              {next.cta} <ArrowRight size={14} aria-hidden />
            </Link>
          )}
          <button type="button" aria-expanded={!collapsed} aria-controls="activation-steps" onClick={() => write(!collapsed)} className="inline-flex min-h-10 items-center gap-1 rounded-full px-3 text-xs font-semibold text-slate-600 hover:text-violet-700 dark:text-slate-400">
            {collapsed ? t('Reprendre') : t('Réduire')} <ChevronDown size={14} aria-hidden className={collapsed ? '' : 'rotate-180'} />
          </button>
        </div>
      </div>
      <div className="mt-3 h-1.5 overflow-hidden rounded-full bg-slate-100 dark:bg-slate-800" role="progressbar" aria-valuemin={0} aria-valuemax={100} aria-valuenow={data.percent} aria-label={t('Avancement de la mise en route')}>
        <div className="h-full rounded-full bg-violet-500 transition-all motion-reduce:transition-none" style={{ width: `${data.percent}%` }} />
      </div>

      {!collapsed && (
        <div id="activation-steps">
          {next && <p className="mt-4 text-sm leading-6 text-slate-600 dark:text-slate-400"><strong className="font-semibold text-slate-900 dark:text-slate-100">{t('Prochaine étape : {title}.', { title: next.title })}</strong> {next.why} <span className="whitespace-nowrap text-xs text-slate-500 dark:text-slate-400">{t('Environ {minutes} min.', { minutes: next.minutes })}</span></p>}
          <button type="button" aria-expanded={showAll} onClick={() => setShowAll((v) => !v)} className="mt-3 text-xs font-semibold text-violet-700 hover:underline dark:text-violet-300">{showAll ? t('Masquer le détail') : t('Voir toutes les étapes')}</button>
          {showAll && (
            <ol className="mt-3 divide-y divide-slate-100 rounded-xl border border-slate-100 bg-white dark:divide-slate-800 dark:border-slate-800 dark:bg-slate-900">
              {data.steps.map((s) => {
                const blocked = s.done === false && s.blockedBy !== null && data.steps.find((o) => o.id === s.blockedBy)?.done === false;
                return (
                  <li key={s.id} className="flex items-start gap-3 px-4 py-3 text-sm">
                    <span className="mt-0.5 shrink-0" aria-hidden>
                      {s.done ? <Check size={16} className="text-emerald-600" /> : blocked ? <Lock size={14} className="text-slate-400" /> : <Circle size={14} className="text-slate-300" />}
                    </span>
                    <div className="min-w-0 flex-1">
                      <p className={`font-medium ${s.done ? 'text-slate-500 line-through decoration-slate-300' : 'text-slate-900 dark:text-slate-100'}`}>{s.title}{s.done === null && <span className="ml-2 rounded-full bg-slate-100 px-2 py-px text-[10px] font-semibold uppercase tracking-wide text-slate-600 no-underline dark:bg-slate-800 dark:text-slate-400">{t('À découvrir')}</span>}</p>
                      {s.detail && <p className="text-xs text-slate-500 dark:text-slate-400">{s.detail}</p>}
                      {blocked && <p className="text-xs text-slate-500 dark:text-slate-400">{t('D’abord : {title}.', { title: titleOf(s.blockedBy) ?? '' })}</p>}
                    </div>
                    {s.done !== true && !blocked && <Link href={s.href} className="shrink-0 text-xs font-semibold text-violet-700 hover:underline dark:text-violet-300">{s.cta}</Link>}
                  </li>
                );
              })}
            </ol>
          )}
        </div>
      )}
    </section>
  );
}
