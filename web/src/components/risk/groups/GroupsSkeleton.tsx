"use client";

import { PANEL } from '../risk-ui';

/** The shape of the page while it loads: an overview band and rows, so nothing jumps when the figures arrive. Static under reduced motion. */
export function GroupsSkeleton() {
  const bar = 'rounded-md bg-slate-100 dark:bg-slate-800 animate-pulse motion-reduce:animate-none';
  return (
    <div role="status" aria-busy="true" aria-label="Chargement des groupes" className="space-y-9">
      <div className={`${PANEL} p-5 sm:p-6`}>
        <div className={`${bar} h-6 w-3/4 max-w-xl`} />
        <div className="mt-6 grid gap-6 sm:grid-cols-2 lg:grid-cols-4">{[0, 1, 2, 3].map((i) => <div key={i} className="space-y-2"><div className={`${bar} h-3 w-24`} /><div className={`${bar} h-8 w-32`} /></div>)}</div>
      </div>
      <div className={`${PANEL} divide-y divide-slate-100 dark:divide-slate-800`}>
        {[0, 1, 2, 3].map((i) => <div key={i} className="flex items-center gap-6 px-6 py-5"><div className={`${bar} h-5 w-28`} /><div className={`${bar} h-8 flex-1`} /><div className={`${bar} hidden h-5 w-24 sm:block`} /></div>)}
      </div>
      <span className="sr-only">Chargement…</span>
    </div>
  );
}
