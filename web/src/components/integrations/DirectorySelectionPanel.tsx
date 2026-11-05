'use client';

import { useEffect, useRef, useState } from 'react';
import { useInfiniteQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import { AlertTriangle, CheckCircle2, Loader2, Search, UserPlus } from 'lucide-react';
import { apiFetch } from '../../lib/api';
import { useToast } from '../../lib/toast-context';
import { jobSummary, useMicrosoftJob } from './useMicrosoftJob';
import type { Connection } from './DirectorySelectionDialog';

type PickerStatus = 'NEW' | 'ALREADY_IN_HUMELY' | 'REMOVED_IN_HUMELY' | 'SAME_EMAIL_EXISTS' | 'DISABLED' | 'NO_EMAIL';
type PickerUser = { externalId: string | null; displayName: string | null; email: string | null; jobTitle: string | null; company: string | null; status: PickerStatus; importable: boolean };
type PickerPage = { users: PickerUser[]; nextCursor: string | null };

const MAX_SELECTION = 500;

const STATUS: Record<PickerStatus, { label: string; className: string }> = {
  NEW: { label: 'Nouveau', className: 'bg-violet-50 text-violet-700' },
  ALREADY_IN_HUMELY: { label: 'Déjà dans Humely', className: 'bg-emerald-50 text-emerald-700' },
  REMOVED_IN_HUMELY: { label: 'Sera recréé', className: 'bg-amber-50 text-amber-800' },
  SAME_EMAIL_EXISTS: { label: 'Adresse déjà présente', className: 'bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-300' },
  DISABLED: { label: 'Compte désactivé', className: 'bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-400' },
  NO_EMAIL: { label: 'Pas d’adresse exploitable', className: 'bg-rose-50 text-rose-700' },
};

/**
 * The people of one directory, with a choice for each: the list appears wherever it is used (quick start or dialog), and only
 * the people ticked here are imported. Nothing else is created in Humely.
 */
export function DirectorySelectionPanel({ connections, initialConnectionId }: { connections: Connection[]; initialConnectionId: string | null }) {
  const toast = useToast();
  const queryClient = useQueryClient();
  const [connectionId, setConnectionId] = useState<string>(initialConnectionId ?? connections[0]?.id ?? '');
  const [search, setSearch] = useState('');
  const [term, setTerm] = useState('');
  const [selected, setSelected] = useState<Map<string, PickerUser>>(new Map());
  const [jobId, setJobId] = useState<string | null>(null);
  const announced = useRef<string | null>(null);
  const headerBox = useRef<HTMLInputElement | null>(null);

  useEffect(() => {
    const timer = setTimeout(() => setTerm(search.trim()), 300);
    return () => clearTimeout(timer);
  }, [search]);

  const picker = useInfiniteQuery<PickerPage>({
    queryKey: ['microsoft-picker', connectionId, term],
    queryFn: ({ pageParam }) => {
      const params = new URLSearchParams();
      if (term) params.set('search', term);
      if (pageParam) params.set('cursor', pageParam as string);
      const query = params.toString();
      return apiFetch(`/integrations/microsoft/connections/${connectionId}/users${query ? `?${query}` : ''}`);
    },
    initialPageParam: null as string | null,
    getNextPageParam: (last) => last.nextCursor,
    enabled: Boolean(connectionId),
  });

  const seen = new Set<string>();
  const users = (picker.data?.pages.flatMap((page) => page.users) ?? []).filter((user) => {
    const key = user.externalId ?? `row-${user.email ?? user.displayName}`;
    if (seen.has(key)) return false;
    seen.add(key);
    return true;
  });
  const selectable = users.filter((user) => user.importable && user.externalId);
  const allSelected = selectable.length > 0 && selectable.every((user) => selected.has(user.externalId!));
  const someSelected = selectable.some((user) => selected.has(user.externalId!));

  useEffect(() => {
    if (headerBox.current) headerBox.current.indeterminate = someSelected && !allSelected;
  }, [someSelected, allSelected]);

  const job = useMicrosoftJob(jobId);
  useEffect(() => {
    const finished = job.data;
    if (!finished || announced.current === finished.id) return;
    if (finished.status === 'COMPLETED') {
      announced.current = finished.id;
      toast.success(`Import terminé : ${jobSummary(finished)}`);
      void queryClient.invalidateQueries({ queryKey: ['employees'] });
      void queryClient.invalidateQueries({ queryKey: ['microsoft-integration'] });
      void queryClient.invalidateQueries({ queryKey: ['microsoft-picker'] });
    } else if (finished.status === 'FAILED') {
      announced.current = finished.id;
      toast.error('L’import a échoué. Réessayez, ou contactez le support si le problème persiste.');
    }
  }, [job.data, queryClient, toast]);

  const importSelection = useMutation({
    mutationFn: () => apiFetch<{ jobId: string }>(`/integrations/microsoft/connections/${connectionId}/import`, { method: 'POST', body: JSON.stringify({ externalIds: [...selected.keys()] }) }),
    onSuccess: ({ jobId: id }) => setJobId(id),
    onError: (cause) => toast.error(cause instanceof Error ? cause.message : 'Import impossible'),
  });

  const running = importSelection.isPending || (Boolean(jobId) && job.data?.status !== 'COMPLETED' && job.data?.status !== 'FAILED');
  const tooMany = selected.size > MAX_SELECTION;

  function toggle(user: PickerUser) {
    if (!user.importable || !user.externalId) return;
    setSelected((prev) => {
      const next = new Map(prev);
      if (next.has(user.externalId!)) next.delete(user.externalId!);
      else next.set(user.externalId!, user);
      return next;
    });
  }

  function toggleAll() {
    setSelected((prev) => {
      const next = new Map(prev);
      if (allSelected) selectable.forEach((user) => next.delete(user.externalId!));
      else selectable.forEach((user) => next.set(user.externalId!, user));
      return next;
    });
  }

  const tenantLabel = connections.find((c) => c.id === connectionId)?.tenantName ?? 'Annuaire Microsoft 365';

  return (
    <div className="flex min-h-0 flex-1 flex-col">
      <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-100 dark:border-slate-800 px-7 py-4">
        <p className="text-sm text-slate-600 dark:text-slate-400">Tenant : <strong className="text-slate-900 dark:text-slate-100">{tenantLabel}</strong></p>
        {connections.length > 1 && (
          <select value={connectionId} onChange={(e) => { setConnectionId(e.target.value); setSelected(new Map()); setJobId(null); }} className="h-9 rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 px-3 text-sm font-semibold text-slate-800 dark:text-slate-200 outline-none focus:ring-2 focus:ring-violet-400/30">
            {connections.map((c) => <option key={c.id} value={c.id}>{c.tenantName ?? 'Annuaire Microsoft 365'}</option>)}
          </select>
        )}
      </div>

        <div className="flex flex-wrap items-center gap-3 border-b border-slate-100 dark:border-slate-800 px-7 py-4">
          <label className="relative min-w-[16rem] flex-1">
            <span className="sr-only">Rechercher par nom ou e-mail</span>
            <Search size={15} aria-hidden className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-slate-400 dark:text-slate-500" />
            <input value={search} onChange={(e) => setSearch(e.target.value)} placeholder="Rechercher par nom, prénom ou e-mail" className="h-10 w-full rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 pl-9 pr-3 text-sm outline-none focus:border-violet-400 focus:ring-2 focus:ring-violet-400/30" />
          </label>
          <span className="text-xs text-slate-500 dark:text-slate-400">{users.length} affiché{users.length > 1 ? 's' : ''}{picker.hasNextPage ? ' · d’autres disponibles' : ''}</span>
        </div>

        <div className="max-h-[26rem] min-h-[8rem] overflow-y-auto">
          {job.data && (job.data.status === 'COMPLETED' || job.data.status === 'FAILED') && (
            <div role="status" className={`mx-7 mt-5 flex items-start gap-3 rounded-2xl p-4 text-sm ${job.data.status === 'COMPLETED' ? 'bg-emerald-50 text-emerald-900' : 'bg-rose-50 text-rose-800'}`}>
              {job.data.status === 'COMPLETED' ? <CheckCircle2 size={18} aria-hidden className="mt-0.5 shrink-0" /> : <AlertTriangle size={18} aria-hidden className="mt-0.5 shrink-0" />}
              <p>{job.data.status === 'COMPLETED' ? `Import terminé : ${jobSummary(job.data)}` : 'L’import a échoué.'}</p>
            </div>
          )}

          {picker.isLoading && <div role="status" className="mx-7 mt-5 h-40 animate-pulse rounded-2xl bg-slate-100 dark:bg-slate-800 motion-reduce:animate-none"><span className="sr-only">Chargement des collaborateurs…</span></div>}
          {picker.isError && <p role="alert" className="mx-7 mt-5 rounded-2xl bg-rose-50 p-4 text-sm text-rose-800">Impossible de charger les collaborateurs de cet annuaire.</p>}

          {picker.data && users.length === 0 && (
            <div className="mx-7 mt-6 rounded-2xl border border-dashed border-slate-300 dark:border-slate-700 p-8 text-center text-sm text-slate-500 dark:text-slate-400">Aucun collaborateur ne correspond à cette recherche.</div>
          )}

          {users.length > 0 && (
            <table className="mx-7 mt-5 w-[calc(100%-3.5rem)] text-left text-sm">
              <thead className="sticky top-0 bg-white dark:bg-slate-900 text-xs uppercase tracking-wide text-slate-500 dark:text-slate-400">
                <tr className="border-b border-slate-200 dark:border-slate-800">
                  <th className="w-10 py-3"><input ref={headerBox} type="checkbox" aria-label="Tout sélectionner" checked={allSelected} disabled={selectable.length === 0} onChange={toggleAll} className="h-4 w-4 rounded accent-violet-600" /></th>
                  <th className="py-3 font-semibold">Nom</th>
                  <th className="py-3 font-semibold">E-mail</th>
                  <th className="py-3 font-semibold">Fonction</th>
                  <th className="py-3 font-semibold">Entreprise</th>
                  <th className="py-3 font-semibold">Statut</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                {users.map((user, index) => {
                  const isSelected = Boolean(user.externalId && selected.has(user.externalId));
                  const status = STATUS[user.status];
                  return (
                    <tr key={user.externalId ?? `row-${index}`} className={`${user.importable ? 'hover:bg-violet-50/40' : 'opacity-70'} ${isSelected ? 'bg-violet-50/60' : ''}`}>
                      <td className="py-3"><input type="checkbox" aria-label={`Sélectionner ${user.displayName ?? user.email ?? 'cette personne'}`} checked={isSelected} disabled={!user.importable} onChange={() => toggle(user)} className="h-4 w-4 rounded accent-violet-600 disabled:opacity-40" /></td>
                      <td className="py-3 font-semibold text-slate-900 dark:text-slate-100">{user.displayName ?? '—'}</td>
                      <td className="max-w-[16rem] truncate py-3 text-slate-600 dark:text-slate-400">{user.email ?? '—'}</td>
                      <td className="py-3 text-slate-600 dark:text-slate-400">{user.jobTitle ?? '—'}</td>
                      <td className="py-3 text-slate-600 dark:text-slate-400">{user.company ?? '—'}</td>
                      <td className="py-3"><span className={`inline-flex whitespace-nowrap rounded-full px-2.5 py-1 text-[11px] font-semibold ${status.className}`}>{status.label}</span></td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          )}

          {picker.hasNextPage && (
            <div className="px-7 py-5 text-center">
              <button type="button" disabled={picker.isFetchingNextPage} onClick={() => void picker.fetchNextPage()} className="inline-flex min-h-10 items-center gap-2 rounded-xl border border-slate-200 dark:border-slate-800 px-4 text-sm font-semibold text-slate-700 dark:text-slate-300 hover:border-violet-200 hover:text-violet-700 disabled:opacity-50">
                {picker.isFetchingNextPage && <Loader2 size={14} className="animate-spin" aria-hidden />}Charger plus de collaborateurs
              </button>
            </div>
          )}
        </div>

        <footer className="flex shrink-0 flex-col-reverse items-stretch justify-between gap-3 border-t border-slate-100 dark:border-slate-800 bg-slate-50/70 dark:bg-slate-800 px-7 py-4 sm:flex-row sm:items-center">
          <div className="text-sm">
            <p className="font-semibold text-slate-900 dark:text-slate-100">{selected.size} sélectionné{selected.size > 1 ? 's' : ''}</p>
            <p className="text-xs text-slate-500 dark:text-slate-400">{tooMany ? `Maximum ${MAX_SELECTION} personnes par import.` : 'Les personnes non cochées ne sont pas ajoutées à Humely.'}</p>
          </div>
          <div className="flex gap-2">
            <button type="button" disabled={selected.size === 0 || tooMany || running} onClick={() => importSelection.mutate()} className="inline-flex min-h-11 items-center gap-2 rounded-xl bg-violet-600 px-5 text-sm font-semibold text-white shadow-lg shadow-violet-600/25 hover:bg-violet-500 disabled:opacity-50">
              {running ? <Loader2 size={16} className="animate-spin" aria-hidden /> : <UserPlus size={16} aria-hidden />}
              {running ? 'Import en cours…' : `Importer ${selected.size > 0 ? selected.size : 'la sélection'}`}
            </button>
          </div>
        </footer>
    </div>
  );
}
