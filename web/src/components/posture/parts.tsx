"use client";

import Link from 'next/link';
import { ArrowRight, Lock, RefreshCw } from 'lucide-react';
import { CARD, Skeleton } from '../campaign-report/parts';
import { useT } from '../../lib/i18n';
import { useCanOpen } from '../../lib/use-can-open';
import type { Source } from './use-posture-data';

export type ModuleName = 'simulation' | 'academy' | 'risk' | 'sentinel';

/** What a section shows when its module cannot answer: say why (no right or not in the offer / a failure), never a zero. */
export function Unavailable({ source, module, className = '' }: { source: Pick<Source<unknown>, 'state' | 'retry'>; module: ModuleName; className?: string }) {
  const t = useT();
  const NAME: Record<ModuleName, string> = { simulation: t('Simulation'), academy: t('Académie'), risk: t('Risque humain'), sentinel: t('Sentinel') };
  if (source.state === 'loading') return <div aria-busy="true" className={`${CARD} p-6 ${className}`}><span className="sr-only">{t('Chargement : {module}…', { module: NAME[module] })}</span><Skeleton className="h-4 w-40" /><Skeleton className="mt-4 h-16 w-full" /></div>;
  if (source.state === 'error') {
    return (
      <div role="alert" className={`${CARD} flex flex-wrap items-center justify-between gap-3 p-5 text-sm ${className}`}>
        <p className="text-slate-700 dark:text-slate-200">{t('Les données du module {module} n’ont pas pu être chargées. Le reste de la page reste valable.', { module: NAME[module] })}</p>
        <button type="button" onClick={source.retry} className="inline-flex min-h-9 items-center gap-1.5 rounded-lg border border-slate-200 px-3 text-sm font-semibold text-slate-700 outline-none hover:bg-slate-50 focus-visible:ring-2 focus-visible:ring-violet-500 dark:border-slate-700 dark:text-slate-200 dark:hover:bg-slate-800"><RefreshCw size={13} aria-hidden />{t('Réessayer')}</button>
      </div>
    );
  }
  return (
    <div className={`${CARD} flex items-start gap-3 p-5 text-sm leading-6 text-slate-600 dark:text-slate-300 ${className}`}>
      <Lock size={16} aria-hidden className="mt-1 shrink-0 text-slate-400" />
      <p><span className="font-semibold text-slate-900 dark:text-slate-100">{t('{module} : non disponible.', { module: NAME[module] })}</span> {t('Votre rôle n’y donne pas accès, ou ce module n’est pas inclus dans l’offre de l’organisation. Ce qui n’est pas affiché n’est pas « bon » ni « mauvais » : il n’est simplement pas lu ici.')}</p>
    </div>
  );
}

/** A link into a module, shown only when this reader may open it (same rule as the menus): no dead link. */
export function ModuleLink({ href, children, className = '' }: { href: string; children: React.ReactNode; className?: string }) {
  const canOpen = useCanOpen();
  if (!canOpen(href)) return null;
  return <Link href={href} className={`inline-flex min-h-9 items-center gap-1.5 rounded text-sm font-semibold text-violet-700 outline-none hover:underline focus-visible:ring-2 focus-visible:ring-violet-500 dark:text-violet-300 ${className}`}>{children}<ArrowRight size={14} aria-hidden /></Link>;
}

import { ArrowDownRight, ArrowUpRight, Minus } from 'lucide-react';
import type { Delta } from '../../lib/posture';

/**
 * A movement against the previous period, in an arrow AND words. « Better / worse » only when the gap is significant (the model decides: non-overlapping 95 %
 * intervals); otherwise « écart non significatif ». `unit` is the figure's own unit (« pt » for rates and scores).
 */
export function Movement({ delta, className = '' }: { delta: Delta; className?: string }) {
  const t = useT();
  const Icon = delta.direction === 'up' ? ArrowUpRight : delta.direction === 'down' ? ArrowDownRight : Minus;
  // Green frame for an improvement, red for a worsening, grey when not significant: the frame carries the reading, the words repeat it.
  const tone = delta.verdict === 'better' ? 'border-emerald-500 bg-emerald-50 text-emerald-800 dark:border-emerald-400 dark:bg-emerald-500/15 dark:text-emerald-300' : delta.verdict === 'worse' ? 'border-rose-500 bg-rose-50 text-rose-800 dark:border-rose-400 dark:bg-rose-500/15 dark:text-rose-300' : 'border-slate-300 bg-slate-50 text-slate-600 dark:border-slate-600 dark:bg-slate-800 dark:text-slate-300';
  const words = delta.verdict === 'better' ? t('en amélioration') : delta.verdict === 'worse' ? t('en dégradation') : delta.direction === 'flat' ? t('stable') : t('écart non significatif');
  const sign = delta.points > 0 ? '+' : delta.points < 0 ? '−' : '';
  return (
    <span className={`inline-flex flex-wrap items-center gap-x-1.5 rounded-lg border-2 px-2.5 py-0.5 text-sm font-semibold ${tone} ${className}`}>
      <Icon size={15} aria-hidden />{sign}{t('{count, plural, one {# pt} other {# pts}}', { count: Math.abs(delta.points) })}<span className="font-medium">· {words}</span>
    </span>
  );
}

import { missingText } from '../simulation-results/parts';
import type { DeltaMissing } from '../../lib/simulation-results';
import type { TFunction } from '../../lib/i18n';
export const missingReason = (t: TFunction, reason: DeltaMissing) => missingText(t, reason);

/** The colour of a figure by how good it is for the organisation: good = emerald, watch = amber, alert = rose, neutral = plain. */
export const FIGURE_TONE = { good: 'text-emerald-700 dark:text-emerald-300', watch: 'text-amber-700 dark:text-amber-300', alert: 'text-rose-700 dark:text-rose-300', neutral: 'text-slate-900 dark:text-slate-100' } as const;
