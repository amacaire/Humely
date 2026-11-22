"use client";

import { useInfiniteQuery } from '@tanstack/react-query';
import { apiFetch } from '../../../lib/api';
import { describeEvent, type HistoryEvent } from '../../../lib/employee-history';
import { useLocale, useT } from '../../../lib/i18n';

/** "Historique": what changed on this person, when and by whom — from the profile, a CSV import, Microsoft Entra or a department
 * group. Newest first, 50 at a time. */
export function ProfileHistoryTab({ employeeId }: { employeeId: string }) {
  const t = useT();
  const locale = useLocale();
  const changes = useInfiniteQuery<{ items: HistoryEvent[]; nextOffset: number | null }>({
    queryKey: ['employee-events', employeeId],
    queryFn: ({ pageParam }) => apiFetch(`/employees/${employeeId}/events?offset=${pageParam}`),
    initialPageParam: 0,
    getNextPageParam: (last) => last.nextOffset,
  });
  const items = changes.data?.pages.flatMap((p) => p.items) ?? [];
  if (changes.isLoading) return <div role="status" aria-label={t('Chargement')} className="h-40 animate-pulse rounded-2xl bg-slate-100 dark:bg-slate-800 motion-reduce:animate-none" />;
  if (changes.isError) return <p role="alert" className="rounded-2xl bg-rose-50 p-4 text-sm text-rose-700">{t('Impossible de charger l’historique.')}</p>;
  if (items.length === 0) {
    return <section className="rounded-2xl border border-dashed border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-10 text-center text-sm text-slate-500 dark:text-slate-400">{t('Aucune modification enregistrée pour l’instant. Les prochaines (fiche, import, annuaire, groupes) apparaîtront ici.')}</section>;
  }
  return (
    <section aria-label={t('Historique des modifications')} className="rounded-2xl border border-slate-200/80 dark:border-slate-800 bg-white dark:bg-slate-900 p-5">
      <ol className="space-y-4">
        {items.map((event) => {
          const d = describeEvent(event, t);
          return (
            <li key={event.id} className="relative border-l-2 border-slate-100 pl-4 dark:border-slate-800">
              <span aria-hidden className="absolute -left-[5px] top-1.5 h-2 w-2 rounded-full bg-violet-500" />
              <p className="flex flex-wrap items-baseline gap-x-2 text-sm">
                <span className="font-semibold text-slate-900 dark:text-slate-100">{d.title}</span>
                <span className="text-xs text-slate-500 dark:text-slate-400">{new Date(event.createdAt).toLocaleString(locale, { dateStyle: 'medium', timeStyle: 'short' })} · {d.by}</span>
              </p>
              {d.reason && <p className="mt-0.5 text-xs text-amber-700 dark:text-amber-300">{d.reason}</p>}
              {d.lines.length > 0 && <ul className="mt-1 space-y-0.5 text-xs text-slate-600 dark:text-slate-400">{d.lines.map((line) => <li key={line}>{line}</li>)}</ul>}
            </li>
          );
        })}
      </ol>
      {changes.hasNextPage && (
        <button type="button" onClick={() => void changes.fetchNextPage()} disabled={changes.isFetchingNextPage} className="mt-4 min-h-10 rounded-xl border border-slate-200 dark:border-slate-800 px-4 text-sm font-semibold text-slate-700 dark:text-slate-300 hover:bg-slate-50 dark:hover:bg-slate-800 disabled:opacity-50">{changes.isFetchingNextPage ? t('Chargement…') : t('Voir plus')}</button>
      )}
    </section>
  );
}
