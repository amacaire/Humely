export function TrainingCardSkeleton() {
  return (
    <div aria-hidden className="overflow-hidden rounded-2xl border border-slate-200/80 dark:border-slate-800 bg-white dark:bg-slate-900">
      <div className="aspect-video animate-pulse bg-slate-100 dark:bg-slate-800 motion-reduce:animate-none" />
      <div className="space-y-3 p-5">
        <div className="h-3 w-24 animate-pulse rounded bg-slate-100 dark:bg-slate-800 motion-reduce:animate-none" />
        <div className="h-4 w-3/4 animate-pulse rounded bg-slate-100 dark:bg-slate-800 motion-reduce:animate-none" />
        <div className="h-3 w-full animate-pulse rounded bg-slate-100 dark:bg-slate-800 motion-reduce:animate-none" />
        <div className="h-3 w-2/3 animate-pulse rounded bg-slate-100 dark:bg-slate-800 motion-reduce:animate-none" />
      </div>
    </div>
  );
}

export function TrainingGridSkeleton({ count = 4, label = 'Chargement des formations' }: { count?: number; label?: string }) {
  return (
    <div role="status" aria-label={label} className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3 2xl:grid-cols-4">
      {Array.from({ length: count }, (_, i) => <TrainingCardSkeleton key={i} />)}
    </div>
  );
}

/** The whole library while its first response is on the way: header, filter row and the two sections. */
export function TrainingLibrarySkeleton() {
  return (
    <div role="status" aria-label="Chargement de la bibliothèque de formations" className="space-y-8">
      <div className="space-y-2"><div className="h-8 w-48 animate-pulse rounded bg-slate-100 dark:bg-slate-800 motion-reduce:animate-none" /><div className="h-4 w-96 max-w-full animate-pulse rounded bg-slate-100 dark:bg-slate-800 motion-reduce:animate-none" /></div>
      <div className="h-11 animate-pulse rounded-xl bg-slate-100 dark:bg-slate-800 motion-reduce:animate-none" />
      <TrainingGridSkeleton />
    </div>
  );
}
