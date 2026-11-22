"use client";

import { useT } from '../../lib/i18n';
import { CARD, Skeleton } from './parts';

/** The report's own silhouette while it loads: same blocks, same heights, so nothing jumps when the figures arrive. */
export function ReportSkeleton() {
  const t = useT();
  return (
    <div role="status" aria-busy="true" className="space-y-6">
      <span className="sr-only">{t('Chargement du rapport…')}</span>
      <div><Skeleton className="h-4 w-40" /><Skeleton className="mt-5 h-8 w-2/3 max-w-lg" /><Skeleton className="mt-3 h-4 w-1/2 max-w-md" /></div>
      <div className={`${CARD} p-8`}><Skeleton className="h-4 w-36" /><Skeleton className="mt-4 h-9 w-3/4" /><Skeleton className="mt-4 h-4 w-full max-w-xl" /><Skeleton className="mt-2 h-4 w-2/3 max-w-md" /></div>
      <div className={`${CARD} grid divide-y divide-slate-100 md:grid-cols-3 md:divide-x md:divide-y-0 dark:divide-slate-800`}>
        {[0, 1, 2].map((i) => <div key={i} className="p-6"><Skeleton className="h-4 w-32" /><Skeleton className="mt-5 h-11 w-24" /><Skeleton className="mt-3 h-4 w-40" /><Skeleton className="mt-5 h-2 w-full" /></div>)}
      </div>
      <div className={`${CARD} p-6`}><Skeleton className="h-9 w-full" /><div className="mt-5 space-y-3">{[0, 1, 2, 3].map((i) => <Skeleton key={i} className="h-10 w-full" />)}</div></div>
    </div>
  );
}
