'use client';

import { useEffect, useRef, useState } from 'react';
import { useInfiniteQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import { AlertTriangle, CheckCircle2, Loader2, Search, UserPlus } from 'lucide-react';
import { apiFetch } from '../../lib/api';
import { useToast } from '../../lib/toast-context';
import { tr, tx, useT } from '../../lib/i18n';
import { jobSummary, useDirectoryJob } from './useMicrosoftJob';
import { DIRECTORY_PROVIDERS, directoryMessage, providerOf, type DirectoryConnection } from './directory-providers';

type PickerStatus = 'NEW' | 'ALREADY_IN_HUMELY' | 'REMOVED_IN_HUMELY' | 'ERASED' | 'SAME_EMAIL_EXISTS' | 'DISABLED' | 'NO_EMAIL';
type PickerUser = { externalId: string | null; displayName: string | null; email: string | null; jobTitle: string | null; company: string | null; orgUnitPath?: string | null; status: PickerStatus; importable: boolean };
type PickerPage = { users: PickerUser[]; nextCursor: string | null };

const MAX_SELECTION = 500;

const STATUS: Record<PickerStatus, { label: string; className: string }> = {
  NEW: { label: tx('Nouveau'), className: 'bg-violet-50 text-violet-700' },
  ALREADY_IN_HUMELY: { label: tx('Déjà dans Humely'), className: 'bg-emerald-50 text-emerald-700' },
  REMOVED_IN_HUMELY: { label: tx('Sera recréé'), className: 'bg-amber-50 text-amber-800' },
  // Erased at their request (GDPR): never imported again from the directory; adding them by hand stays possible if they come back.
  ERASED: { label: tx('Données effacées à sa demande'), className: 'bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-300' },
  SAME_EMAIL_EXISTS: { label: tx('Adresse déjà présente'), className: 'bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-300' },
  DISABLED: { label: tx('Compte désactivé'), className: 'bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-400' },
  NO_EMAIL: { label: tx('Pas d’adresse exploitable'), className: 'bg-rose-50 text-rose-700' },
};

/**
 * The people of one directory (Microsoft 365 or Google Workspace), with a choice for each: the list appears wherever it is used (quick start or
 * dialog), and only the people ticked here are imported. Nothing else is created in Humely. `connections` may mix both providers: the API used
 * is the one of the directory currently chosen.
 */
export function DirectorySelectionPanel({ connections, initialConnectionId }: { connections: DirectoryConnection[]; initialConnectionId: string | null }) {
  const t = useT();
  const toast = useToast();
  const queryClient = useQueryClient();
  const [connectionId, setConnectionId] = useState<string>(initialConnectionId ?? connections[0]?.id ?? '');
  const [search, setSearch] = useState('');
  const [term, setTerm] = useState('');
  const [selected, setSelected] = useState<Map<string, PickerUser>>(new Map());
  const [jobId, setJobId] = useState<string | null>(null);
  const announced = useRef<string | null>(null);
  const headerBox = useRef<HTMLInputElement | null>(null);

  const current = connections.find((c) => c.id === connectionId);
  const provider = providerOf(current);
  const info = DIRECTORY_PROVIDERS[provider];

  useEffect(() => {
    const timer = setTimeout(() => setTerm(search.trim()), 300);
    return () => clearTimeout(timer);
  }, [search]);

  const picker = useInfiniteQuery<PickerPage>({
    queryKey: [info.pickerKey, connectionId, term],
    queryFn: ({ pageParam }) => {
      const params = new URLSearchParams();
      if (term) params.set('search', term);
      if (pageParam) params.set('cursor', pageParam as string);
      const query = params.toString();
      return apiFetch(`${info.apiBase}/connections/${connectionId}/users${query ? `?${query}` : ''}`);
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

  const job = useDirectoryJob(provider, jobId);
  useEffect(() => {
    const finished = job.data;
    if (!finished || announced.current === finished.id) return;
    if (finished.status === 'COMPLETED') {
      announced.current = finished.id;
      toast.success(tr('Import terminé : {summary}', { summary: jobSummary(finished) }));
      void queryClient.invalidateQueries({ queryKey: ['employees'] });
      void queryClient.invalidateQueries({ queryKey: info.statusKey });
      void queryClient.invalidateQueries({ queryKey: [info.pickerKey] });
    } else if (finished.status === 'FAILED') {
      announced.current = finished.id;
      toast.error(finished.errorCode === 'REAUTH_REQUIRED' ? directoryMessage(provider, 'REAUTH_REQUIRED') : tr('L’import a échoué. Réessayez, ou contactez le support si le problème persiste.'));
    }
  }, [job.data, queryClient, toast, info, provider]);

  const importSelection = useMutation({
    mutationFn: () => apiFetch<{ jobId: string }>(`${info.apiBase}/connections/${connectionId}/import`, { method: 'POST', body: JSON.stringify({ externalIds: [...selected.keys()] }) }),
    onSuccess: ({ jobId: id }) => setJobId(id),
    onError: (cause) => toast.error(cause instanceof Error ? cause.message : tr('Import impossible')),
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

  const nameOf = (c: DirectoryConnection) => c.tenantName ?? t(DIRECTORY_PROVIDERS[providerOf(c)].fallbackName);
  const tenantLabel = current ? nameOf(current) : t(info.fallbackName);
  const mixed = new Set(connections.map(providerOf)).size > 1;
  const showUnit = provider === 'google';
  const selectedCount = selected.size;

  return (
    <div className="flex min-h-0 flex-1 flex-col">
      <div className="flex flex-wrap items-center gap-3 border-b border-slate-200 px-5 py-3.5 sm:px-8 md:pr-16 dark:border-slate-800">
        <div className="relative min-w-[14rem] flex-1">
          <Search size={15} aria-hidden className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-slate-400 dark:text-slate-500" />
          <label htmlFor="ms-search" className="sr-only">{t('Rechercher par nom ou e-mail')}</label>
          <input id="ms-search" type="search" value={search} onChange={(e) => setSearch(e.target.value)} placeholder={t('Nom, prénom ou e-mail')} className="h-10 w-full rounded-xl border border-slate-200 bg-white pl-9 pr-3 text-sm text-slate-900 outline-none transition-[border-color,box-shadow] placeholder:text-slate-400 hover:border-slate-300 focus:border-violet-500 focus:ring-4 focus:ring-violet-500/10 dark:border-slate-700 dark:bg-slate-950 dark:text-slate-100 dark:placeholder:text-slate-500" />
        </div>
        <div className="flex items-center gap-3 text-xs text-slate-500 dark:text-slate-400">
          {connections.length > 1 ? (
            <>
              <label htmlFor="ms-tenant" className="sr-only">{t('Annuaire')}</label>
              <select id="ms-tenant" value={connectionId} onChange={(e) => { setConnectionId(e.target.value); setSelected(new Map()); setJobId(null); }} className="h-10 rounded-xl border border-slate-200 bg-white px-3 text-sm font-medium text-slate-800 outline-none focus:border-violet-500 focus:ring-4 focus:ring-violet-500/10 dark:border-slate-700 dark:bg-slate-950 dark:text-slate-200">
                {connections.map((c) => <option key={c.id} value={c.id}>{mixed ? `${DIRECTORY_PROVIDERS[providerOf(c)].label} · ${nameOf(c)}` : nameOf(c)}</option>)}
              </select>
            </>
          ) : <span className="truncate font-medium text-slate-700 dark:text-slate-300">{tenantLabel}</span>}
          <span className="whitespace-nowrap tabular-nums">{t('{count, plural, one {# affiché} other {# affichés}}', { count: users.length })}{picker.hasNextPage ? ` · ${t('d’autres')}` : ''}</span>
        </div>
      </div>

      <div className="min-h-[12rem] flex-1 overflow-y-auto overscroll-contain">
        {job.data && (job.data.status === 'COMPLETED' || job.data.status === 'FAILED') && (
          <div role="status" className={`mx-5 mt-5 flex items-start gap-2.5 rounded-xl border px-4 py-3 text-sm sm:mx-8 ${job.data.status === 'COMPLETED' ? 'border-emerald-200 bg-emerald-50 text-emerald-900 dark:border-emerald-500/30 dark:bg-emerald-500/10 dark:text-emerald-200' : 'border-rose-200 bg-rose-50 text-rose-800 dark:border-rose-500/30 dark:bg-rose-500/10 dark:text-rose-200'}`}>
            {job.data.status === 'COMPLETED' ? <CheckCircle2 size={16} aria-hidden className="mt-0.5 shrink-0" /> : <AlertTriangle size={16} aria-hidden className="mt-0.5 shrink-0" />}
            <p>{job.data.status === 'COMPLETED' ? t('Import terminé : {summary}', { summary: jobSummary(job.data) }) : `${t('L’import a échoué.')} ${directoryMessage(provider, job.data.errorCode)}`}</p>
          </div>
        )}

        {picker.isLoading && <div role="status" className="mx-5 mt-5 space-y-2 sm:mx-8">{[0, 1, 2, 3].map((i) => <div key={i} className="h-11 animate-pulse rounded-lg bg-slate-100 dark:bg-slate-800 motion-reduce:animate-none" />)}<span className="sr-only">{t('Chargement des collaborateurs…')}</span></div>}
        {picker.isError && <p role="alert" className="mx-5 mt-5 rounded-xl border border-rose-200 bg-rose-50 px-4 py-3 text-sm text-rose-800 sm:mx-8 dark:border-rose-500/30 dark:bg-rose-500/10 dark:text-rose-200">{picker.error instanceof Error && picker.error.message ? picker.error.message : t('Impossible de charger les collaborateurs de cet annuaire.')}</p>}

        {picker.data && users.length === 0 && (
          <div className="mx-5 mt-8 flex flex-col items-center gap-1.5 rounded-xl border border-dashed border-slate-300 px-6 py-10 text-center sm:mx-8 dark:border-slate-700">
            <p className="text-sm font-semibold text-slate-800 dark:text-slate-200">{t('Aucun collaborateur trouvé')}</p>
            <p className="text-xs text-slate-500 dark:text-slate-400">{t('Essayez une autre recherche.')}</p>
          </div>
        )}

        {users.length > 0 && (
          <table className="w-full text-left text-sm">
            <caption className="sr-only">{t('Collaborateurs de l’annuaire, à cocher pour l’import')}</caption>
            <thead className="sticky top-0 z-10 bg-white dark:bg-slate-900">
              <tr className="border-b border-slate-200 text-xs font-medium text-slate-500 dark:border-slate-800 dark:text-slate-400">
                <th scope="col" className="w-12 py-3 pl-5 sm:pl-8"><input ref={headerBox} type="checkbox" aria-label={t('Tout sélectionner')} checked={allSelected} disabled={selectable.length === 0} onChange={toggleAll} className="h-4 w-4 rounded border-slate-300 bg-white accent-violet-600 dark:border-slate-500 dark:bg-slate-950 disabled:opacity-40" /></th>
                <th scope="col" className="min-w-[11rem] py-3 pr-3 font-medium">{t('Nom')}</th>
                <th scope="col" className="hidden py-3 pr-3 font-medium lg:table-cell">{t('E-mail')}</th>
                <th scope="col" className="hidden py-3 pr-3 font-medium xl:table-cell">{showUnit ? t('Unité') : t('Fonction')}</th>
                <th scope="col" className="hidden py-3 pr-5 font-medium sm:table-cell sm:pr-8">{t('Statut')}</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
              {users.map((user, index) => {
                const isSelected = Boolean(user.externalId && selected.has(user.externalId));
                const status = STATUS[user.status];
                const name = user.displayName ?? user.email ?? t('Sans nom');
                return (
                  <tr key={user.externalId ?? `row-${index}`} onClick={() => toggle(user)} className={`transition-colors ${user.importable ? 'cursor-pointer hover:bg-slate-50 dark:hover:bg-slate-800/60' : 'opacity-60'} ${isSelected ? 'bg-violet-50/70 dark:bg-violet-500/10' : ''}`}>
                    <td className="py-3 pl-5 sm:pl-8" onClick={(e) => e.stopPropagation()}>
                      <input type="checkbox" aria-label={t('Sélectionner {name}', { name })} checked={isSelected} disabled={!user.importable} onChange={() => toggle(user)} className="h-4 w-4 rounded border-slate-300 bg-white accent-violet-600 dark:border-slate-500 dark:bg-slate-950 disabled:opacity-40" />
                    </td>
                    <td className="min-w-[11rem] py-3 pr-3">
                      <p className="truncate font-medium text-slate-900 dark:text-slate-100">{name}</p>
                      <p className="truncate text-xs text-slate-500 lg:hidden dark:text-slate-400">{user.email ?? '—'}</p>
                      <span className={`mt-1 inline-flex whitespace-nowrap rounded-full px-2.5 py-0.5 text-[11px] font-semibold sm:hidden ${status.className}`}>{t(status.label)}</span>
                    </td>
                    <td className="hidden max-w-[16rem] truncate py-3 pr-3 text-slate-600 lg:table-cell dark:text-slate-400">{user.email ?? '—'}</td>
                    <td className="hidden max-w-[12rem] truncate py-3 pr-3 text-slate-600 xl:table-cell dark:text-slate-400" title={showUnit ? user.jobTitle ?? undefined : undefined}>{showUnit ? user.orgUnitPath ?? '—' : user.jobTitle ?? '—'}</td>
                    <td className="hidden py-3 pr-5 sm:table-cell sm:pr-8"><span className={`inline-flex whitespace-nowrap rounded-full px-2.5 py-0.5 text-[11px] font-semibold ${status.className}`}>{t(status.label)}</span></td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        )}

        {picker.hasNextPage && (
          <div className="px-5 py-5 text-center sm:px-8">
            <button type="button" disabled={picker.isFetchingNextPage} onClick={() => void picker.fetchNextPage()} className="inline-flex min-h-10 items-center gap-2 rounded-xl border border-slate-200 bg-white px-4 text-sm font-semibold text-slate-700 outline-none transition hover:bg-slate-50 focus-visible:ring-2 focus-visible:ring-violet-500 disabled:opacity-50 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-200 dark:hover:bg-slate-800">
              {picker.isFetchingNextPage && <Loader2 size={14} className="animate-spin motion-reduce:animate-none" aria-hidden />}{t('Charger plus de collaborateurs')}
            </button>
          </div>
        )}
      </div>

      <footer className="flex shrink-0 flex-wrap items-center justify-between gap-3 border-t border-slate-200 px-5 py-3.5 sm:px-8 dark:border-slate-800">
        <div className="min-w-0">
          <p className="text-sm font-semibold text-slate-900 dark:text-slate-100">{selectedCount === 0 ? t('Aucune personne choisie') : t('{count, plural, one {# personne choisie} other {# personnes choisies}}', { count: selectedCount })}</p>
          <p className={`text-xs ${tooMany ? 'text-rose-700 dark:text-rose-300' : 'text-slate-500 dark:text-slate-400'}`}>{tooMany ? t('Maximum {count} personnes par import.', { count: MAX_SELECTION }) : t('Les personnes non cochées ne sont pas ajoutées à Humely.')}</p>
        </div>
        <button type="button" disabled={selectedCount === 0 || tooMany || running} onClick={() => importSelection.mutate()} className="inline-flex min-h-11 items-center gap-2 rounded-xl bg-slate-950 px-5 text-sm font-semibold text-white outline-none transition hover:bg-slate-800 focus-visible:ring-4 focus-visible:ring-violet-500/30 disabled:cursor-not-allowed disabled:opacity-50 dark:bg-violet-600 dark:hover:bg-violet-500">
          {running ? <Loader2 size={15} className="animate-spin motion-reduce:animate-none" aria-hidden /> : <UserPlus size={15} aria-hidden />}
          {running ? t('Import en cours…') : selectedCount > 0 ? t('Importer {count}', { count: selectedCount }) : t('Importer')}
        </button>
      </footer>
    </div>
  );
}
