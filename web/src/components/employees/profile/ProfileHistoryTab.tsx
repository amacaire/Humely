"use client";

import { useInfiniteQuery } from '@tanstack/react-query';
import { Cloud, History, Pencil, Power, UserPlus, Users } from 'lucide-react';
import { apiFetch } from '../../../lib/api';
import { describeEvent, eventKind, groupEventsByDay, type HistoryEvent } from '../../../lib/employee-history';
import { useLocale, useT } from '../../../lib/i18n';

const ICON = { record: Pencil, groups: Users, presence: Power, directory: Cloud } as const;

/**
 * « Historique »: what changed on this record, when and by whom — from the profile, a CSV import, a directory sync or an automatic group — newest first, by day,
 * 50 at a time. With nothing recorded, the tab says so plainly and says what will appear here: it never fills the space with made-up lines.
 */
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
  if (changes.isError) return <p role="alert" className="rounded-2xl border border-rose-200 bg-rose-50 p-4 text-sm text-rose-800 dark:border-rose-500/30 dark:bg-rose-500/10 dark:text-rose-200">{t('Impossible de charger l’historique.')} <button type="button" onClick={() => void changes.refetch()} className="font-semibold underline">{t('Réessayer')}</button></p>;

  if (items.length === 0) {
    const kinds = [
      { icon: Pencil, label: t('Modifications de la fiche'), hint: t('nom, e-mail, département') },
      { icon: Users, label: t('Changements de groupes'), hint: t('ajout, retrait, groupe automatique') },
      { icon: Power, label: t('Pause, départ et restauration'), hint: t('la présence dans l’organisation') },
      { icon: Cloud, label: t('Imports et annuaire'), hint: t('fichier CSV, synchronisation') },
    ];
    return (
      <section aria-labelledby="history-empty" className="grid gap-x-12 gap-y-6 rounded-2xl border border-slate-200/80 bg-white px-6 py-8 dark:border-slate-800 dark:bg-slate-900 md:grid-cols-[minmax(0,1fr)_minmax(0,1.1fr)]">
        <div>
          <span aria-hidden className="flex h-10 w-10 items-center justify-center rounded-full bg-slate-100 text-slate-500 dark:bg-slate-800 dark:text-slate-400"><History size={18} /></span>
          <h3 id="history-empty" className="mt-4 text-base font-semibold text-slate-950 dark:text-slate-100">{t('Aucune modification enregistrée')}</h3>
          <p className="mt-1.5 max-w-sm text-sm leading-6 text-slate-600 dark:text-slate-400">{t('Chaque changement apporté à cette fiche sera consigné ici, avec sa date et son auteur : de quoi savoir qui a modifié quoi, et quand.')}</p>
        </div>
        <div>
          <p className="text-xs font-medium text-slate-500 dark:text-slate-400">{t('Ce qui apparaîtra ici')}</p>
          <ul className="mt-3 space-y-3.5">
            {kinds.map(({ icon: Icon, label, hint }) => (
              <li key={label} className="flex items-start gap-3">
                <Icon size={16} aria-hidden className="mt-0.5 shrink-0 text-slate-400 dark:text-slate-500" />
                <span className="text-sm text-slate-800 dark:text-slate-200">{label}<span className="block text-xs text-slate-500 dark:text-slate-400">{hint}</span></span>
              </li>
            ))}
          </ul>
        </div>
      </section>
    );
  }

  const days = groupEventsByDay(items);
  return (
    <section aria-label={t('Historique des modifications')} className="rounded-2xl border border-slate-200/80 bg-white px-5 py-5 dark:border-slate-800 dark:bg-slate-900 md:px-6">
      <div className="space-y-7">
        {days.map((day) => (
          <div key={day.key}>
            <h3 className="mb-3 text-xs font-semibold text-slate-500 dark:text-slate-400">{day.when === 'today' ? t('Aujourd’hui') : day.when === 'yesterday' ? t('Hier') : day.date.toLocaleDateString(locale, { weekday: 'long', day: 'numeric', month: 'long', year: 'numeric' })}</h3>
            <ol className="relative space-y-5 before:absolute before:bottom-2 before:left-[11px] before:top-2 before:w-px before:bg-slate-200 dark:before:bg-slate-700">
              {day.events.map((event) => {
                const d = describeEvent(event, t);
                const Icon = event.action === 'CREATED' ? UserPlus : ICON[eventKind(event.action)];
                return (
                  <li key={event.id} className="relative flex gap-3.5">
                    <span aria-hidden className="relative z-10 flex h-6 w-6 shrink-0 items-center justify-center rounded-full bg-slate-100 text-slate-500 ring-4 ring-white dark:bg-slate-800 dark:text-slate-400 dark:ring-slate-900"><Icon size={12} /></span>
                    <div className="min-w-0 flex-1">
                      <p className="flex flex-wrap items-baseline gap-x-2 text-sm"><span className="font-semibold text-slate-900 dark:text-slate-100">{d.title}</span><span className="text-xs text-slate-500 dark:text-slate-400">{new Date(event.createdAt).toLocaleTimeString(locale, { hour: '2-digit', minute: '2-digit' })} · {d.by}</span></p>
                      {d.reason && <p className="mt-0.5 text-xs text-amber-800 dark:text-amber-300">{d.reason}</p>}
                      {d.lines.length > 0 && <ul className="mt-1 space-y-0.5 text-sm text-slate-600 dark:text-slate-300">{d.lines.map((line) => <li key={line}>{line}</li>)}</ul>}
                    </div>
                  </li>
                );
              })}
            </ol>
          </div>
        ))}
      </div>
      {changes.hasNextPage && <button type="button" onClick={() => void changes.fetchNextPage()} disabled={changes.isFetchingNextPage} className="mt-6 min-h-10 rounded-xl border border-slate-200 px-4 text-sm font-semibold text-slate-700 outline-none hover:bg-slate-50 focus-visible:ring-2 focus-visible:ring-violet-400 disabled:opacity-50 dark:border-slate-700 dark:text-slate-300 dark:hover:bg-slate-800">{changes.isFetchingNextPage ? t('Chargement…') : t('Voir plus')}</button>}
    </section>
  );
}
