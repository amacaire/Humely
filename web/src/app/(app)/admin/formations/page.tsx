"use client";

import Link from 'next/link';
import { Archive, ArrowLeft, Globe, Pencil, Plus, ShieldHalf } from 'lucide-react';
import { useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { apiFetch } from '../../../../lib/api';
import { useAuth } from '../../../../lib/auth-context';
import { useToast } from '../../../../lib/toast-context';
import { useDebouncedValue } from '../../../../lib/use-debounced-value';
import { friendlyError, metaLine, relativeDate, type TrainingCardData, type TrainingStatus } from '../../../../lib/training';
import { PLATFORM_SCOPE } from '../../../../lib/training-scope';
import { StatusBadge } from '../../../../components/training/TrainingCard';
import { TrainingThumbnail } from '../../../../components/training/TrainingThumbnail';

type PlatformCourse = TrainingCardData & { studioDraft: boolean };
const FILTERS: { id: 'ALL' | TrainingStatus; label: string }[] = [{ id: 'ALL', label: 'Toutes' }, { id: 'PUBLISHED', label: 'Publiées' }, { id: 'DRAFT', label: 'Brouillons' }, { id: 'ARCHIVED', label: 'Archivées' }];

/**
 * Humely staff's catalogue of platform courses. Built with the same studio as an organization's own courses; what is PUBLISHED here
 * is what every organization finds in its "Bibliothèque de formations". Courses that pre-date the studio are listed too (read-only).
 */
export default function AdminTrainingsPage() {
  const { user } = useAuth();
  const toast = useToast();
  const queryClient = useQueryClient();
  const [filter, setFilter] = useState<'ALL' | TrainingStatus>('ALL');
  const [search, setSearch] = useState('');
  const debounced = useDebouncedValue(search.trim(), 300);
  const params = new URLSearchParams({ ...(filter !== 'ALL' ? { status: filter } : {}), ...(debounced ? { search: debounced } : {}) }).toString();

  const { data, isLoading, isError, refetch } = useQuery<{ data: PlatformCourse[] }>({
    queryKey: [PLATFORM_SCOPE.queryRoot, 'list', filter, debounced],
    queryFn: () => apiFetch(`${PLATFORM_SCOPE.apiBase}${params ? `?${params}` : ''}`),
    enabled: Boolean(user?.isPlatformAdmin),
    placeholderData: (previous) => previous,
  });
  const archive = useMutation({
    mutationFn: (id: string) => apiFetch(`${PLATFORM_SCOPE.apiBase}/${id}`, { method: 'DELETE' }),
    onSuccess: () => { void queryClient.invalidateQueries({ queryKey: [PLATFORM_SCOPE.queryRoot] }); toast.success('Formation archivée : elle disparaît de la bibliothèque des clients (les assignations existantes continuent).'); },
    onError: (cause) => toast.error(friendlyError(cause, 'archive')),
  });

  if (!user?.isPlatformAdmin) return <div className="rounded-2xl border border-rose-200 bg-rose-50 p-8 text-sm text-rose-700">Réservé à l’équipe Humely.</div>;
  const courses = data?.data ?? [];

  return (
    <div className="space-y-6">
      <Link href="/admin" className="inline-flex items-center gap-2 text-xs font-semibold text-slate-500 dark:text-slate-400 hover:text-slate-800 dark:hover:text-slate-200"><ArrowLeft size={14} aria-hidden />Administration</Link>
      <div className="flex flex-wrap items-start justify-between gap-4">
        <div>
          <h2 className="flex items-center gap-2 text-2xl font-semibold text-slate-900 dark:text-slate-100"><ShieldHalf size={22} className="text-amber-600" aria-hidden />Formations Humely</h2>
          <p className="mt-1 max-w-2xl text-sm text-slate-500 dark:text-slate-400">Le catalogue partagé avec tous les clients. Une formation publiée ici apparaît immédiatement dans la « Bibliothèque de formations » de chaque organisation ; un brouillon reste invisible.</p>
        </div>
        <Link href="/admin/formations/create" className="inline-flex min-h-11 items-center gap-2 rounded-xl bg-slate-950 px-5 text-sm font-semibold text-white outline-none hover:bg-slate-800 focus-visible:ring-2 focus-visible:ring-violet-400 focus-visible:ring-offset-2"><Plus size={15} aria-hidden />Créer une formation</Link>
      </div>

      <div className="flex flex-wrap items-center justify-between gap-3">
        <div role="group" aria-label="Filtrer par statut" className="flex gap-1 rounded-xl bg-slate-100 dark:bg-slate-800 p-1">
          {FILTERS.map((f) => <button key={f.id} type="button" aria-pressed={filter === f.id} onClick={() => setFilter(f.id)} className={`min-h-9 rounded-lg px-3 text-xs font-semibold outline-offset-2 focus-visible:outline-2 focus-visible:outline-violet-500 ${filter === f.id ? 'bg-white dark:bg-slate-900 text-slate-900 dark:text-slate-100 shadow-sm' : 'text-slate-500 dark:text-slate-400 hover:text-slate-800 dark:hover:text-slate-200'}`}>{f.label}</button>)}
        </div>
        <div>
          <label htmlFor="admin-trainings-search" className="sr-only">Rechercher une formation</label>
          <input id="admin-trainings-search" type="search" value={search} onChange={(e) => setSearch(e.target.value)} placeholder="Rechercher…" className="min-h-10 w-64 rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 px-3.5 text-sm outline-none placeholder:text-slate-400 dark:placeholder:text-slate-500 focus:border-violet-400 focus:ring-2 focus:ring-violet-100" />
        </div>
      </div>

      {isLoading && !data && <div role="status" aria-label="Chargement" className="h-48 animate-pulse rounded-2xl bg-slate-100 dark:bg-slate-800 motion-reduce:animate-none" />}
      {isError && !data && <p role="alert" className="rounded-2xl bg-rose-50 p-4 text-sm text-rose-700">Impossible de charger les formations. <button type="button" onClick={() => void refetch()} className="font-semibold underline">Réessayer</button></p>}

      {data && courses.length === 0 && (
        <div className="rounded-2xl border border-dashed border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 p-10 text-center">
          <p className="text-sm font-semibold text-slate-800 dark:text-slate-200">{debounced || filter !== 'ALL' ? 'Aucune formation ne correspond.' : 'Aucune formation Humely pour le moment.'}</p>
          <p className="mt-1 text-sm text-slate-500 dark:text-slate-400">Créez la première : elle sera visible par tous les clients dès sa publication.</p>
        </div>
      )}

      {courses.length > 0 && (
        <ul className="divide-y divide-slate-100 dark:divide-slate-800 overflow-hidden rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900">
          {courses.map((c) => {
            const meta = metaLine(c);
            return (
              <li key={c.id} className="flex flex-wrap items-center gap-4 p-4">
                <TrainingThumbnail url={c.thumbnailUrl} category={c.category} className="aspect-video w-28 shrink-0 rounded-lg" />
                <div className="min-w-0 flex-1">
                  <div className="flex flex-wrap items-center gap-2">
                    <p className="truncate text-sm font-bold text-slate-950 dark:text-slate-100">{c.title}</p>
                    <StatusBadge status={c.status} />
                    {c.status === 'PUBLISHED' && <span className="inline-flex items-center gap-1 text-[11px] font-semibold text-emerald-700"><Globe size={11} aria-hidden />Visible par tous les clients</span>}
                    {!c.studioDraft && <span className="rounded-full bg-slate-100 dark:bg-slate-800 px-2 py-0.5 text-[11px] font-semibold text-slate-500 dark:text-slate-400">Contenu historique · non modifiable</span>}
                  </div>
                  <p className="mt-0.5 truncate text-xs text-slate-500 dark:text-slate-400">{[c.category, meta].filter(Boolean).join(' · ')} · modifiée {relativeDate(c.updatedAt)}</p>
                </div>
                <div className="flex items-center gap-2">
                  {c.studioDraft && c.status !== 'ARCHIVED' && <Link href={PLATFORM_SCOPE.editHref(c.id)} className="inline-flex min-h-9 items-center gap-1.5 rounded-lg border border-slate-200 dark:border-slate-800 px-3 text-xs font-semibold text-slate-700 dark:text-slate-300 outline-none hover:bg-slate-50 dark:hover:bg-slate-800 focus-visible:ring-2 focus-visible:ring-violet-400"><Pencil size={13} aria-hidden />{c.status === 'DRAFT' ? 'Continuer' : 'Modifier'}</Link>}
                  {c.status !== 'ARCHIVED' && c.studioDraft && (
                    <button type="button" disabled={archive.isPending} onClick={() => { if (confirm('Archiver cette formation ? Elle disparaîtra de la bibliothèque de tous les clients ; les assignations déjà faites continueront de fonctionner.')) archive.mutate(c.id); }} className="inline-flex min-h-9 items-center gap-1.5 rounded-lg border border-rose-200 px-3 text-xs font-semibold text-rose-600 outline-none hover:bg-rose-50 focus-visible:ring-2 focus-visible:ring-rose-300 disabled:opacity-50"><Archive size={13} aria-hidden />Archiver</button>
                  )}
                </div>
              </li>
            );
          })}
        </ul>
      )}
    </div>
  );
}
