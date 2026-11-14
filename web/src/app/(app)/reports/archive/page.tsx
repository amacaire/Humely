"use client";

import Link from 'next/link';
import { ChevronRight, Download, Eye, Mail, Plus, Search, Settings2, Trash2 } from 'lucide-react';
import { useMemo, useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { apiFetch, getAccessToken, HttpError, bearerHeaders } from '../../../../lib/api';
import { pdfDownloadName } from '../../../../lib/report-pdf';
import { useAuth } from '../../../../lib/auth-context';
import { useToast } from '../../../../lib/toast-context';
import { EmptyState } from '../../../../components/analytics/EmptyState';
import { ConfirmDialog } from '../../../../components/ui/ConfirmDialog';
import { CreateReportModal } from '../../../../components/reports/CreateReportModal';
import { ReportScheduleModal } from '../../../../components/reports/ReportScheduleModal';
import type { ReportPeriodType, ReportSnapshotSummary } from '../../../../lib/report-overview';
import { HelpLink } from '../../../../components/help/HelpLink';

const PERIOD_TYPE_LABEL: Record<ReportPeriodType, string> = { MONTH: 'Mensuel', QUARTER: 'Trimestriel' };
const formatDate = (iso: string, timeZone?: string) => new Date(iso).toLocaleDateString('fr-FR', timeZone ? { timeZone } : undefined);

/**
 * The report archive: named, frozen monthly/quarterly reports, generated automatically (if the schedule is on) or on
 * demand — distinct from "Résultats de simulation" (the live, filterable, always-current view). Critically trimmed vs.
 * the reference this was inspired from: no separate "Actualiser" button (React Query already refetches on focus/mount,
 * a second manual control next to it is one more thing to explain for no real gain) and no standalone "Consulter le
 * rapport" toolbar action duplicating each row's own "Voir" — one clear way to open a report, not two.
 */
export default function ReportArchivePage() {
  const { hasPermission } = useAuth();
  const toast = useToast();
  const queryClient = useQueryClient();
  const canManage = hasPermission('reports.export');

  const [search, setSearch] = useState('');
  const [periodType, setPeriodType] = useState<ReportPeriodType | ''>('');
  const [createOpen, setCreateOpen] = useState(false);
  const [scheduleOpen, setScheduleOpen] = useState(false);
  const [downloadingId, setDownloadingId] = useState<string | null>(null);
  const [deleting, setDeleting] = useState<ReportSnapshotSummary | null>(null);

  const { data: snapshots, isLoading, isError, error } = useQuery<ReportSnapshotSummary[]>({ queryKey: ['report-snapshots'], queryFn: () => apiFetch('/reports/snapshots'), retry: (count, cause) => !(cause instanceof HttpError && cause.status === 403) && count < 2 });
  // A membership limited to some groups: the archive holds whole-organisation reports (api/src/reports/reports.controller.ts).
  const forbidden = error instanceof HttpError && error.status === 403;

  const visible = useMemo(() => {
    const rows = snapshots ?? [];
    return rows
      .filter((r) => (periodType ? r.periodType === periodType : true))
      .filter((r) => r.name.toLowerCase().includes(search.trim().toLowerCase()));
  }, [snapshots, search, periodType]);

  const remove = useMutation({
    mutationFn: (id: string) => apiFetch(`/reports/snapshots/${id}`, { method: 'DELETE' }),
    onSuccess: () => { void queryClient.invalidateQueries({ queryKey: ['report-snapshots'] }); setDeleting(null); toast.success('Rapport supprimé.'); },
    onError: (cause) => toast.error(cause instanceof Error ? cause.message : 'Suppression impossible.'),
  });

  const download = async (snapshot: ReportSnapshotSummary) => {
    setDownloadingId(snapshot.id);
    try {
      const token = getAccessToken();
      const base = process.env.NEXT_PUBLIC_API_URL ?? `${window.location.protocol}//${window.location.hostname}:3001/api/v1`;
      const res = await fetch(`${base}/reports/snapshots/${snapshot.id}/export.pdf`, { headers: bearerHeaders(token) });
      if (!res.ok) throw new Error('Le rapport PDF n’a pas pu être généré.');
      const blob = await res.blob();
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = pdfDownloadName(res, 'rapport-archive.pdf');
      document.body.appendChild(a);
      a.click();
      a.remove();
      URL.revokeObjectURL(url);
    } catch (cause) {
      toast.error(cause instanceof Error ? cause.message : 'Téléchargement impossible.');
    } finally {
      setDownloadingId(null);
    }
  };

  const lastDay = (r: ReportSnapshotSummary) => formatDate(new Date(new Date(r.periodTo).getTime() - 1).toISOString(), r.timeZone);
  const filtering = search.trim() !== '' || periodType !== '';

  return (
    <div className="space-y-5">
      <header className="flex flex-wrap items-end justify-between gap-4">
        <div className="min-w-0">
          <h2 className="text-3xl font-bold tracking-tight text-slate-950 dark:text-slate-100">Archives des rapports</h2>
          <p className="mt-1.5 max-w-2xl text-sm leading-6 text-slate-500 dark:text-slate-400">Des rapports mensuels ou trimestriels figés à leur création : leurs chiffres ne bougent plus. Pour garder une trace, ou comparer une période à une autre.</p>
          <p className="mt-2"><HelpLink slug="envoi-automatique-rapports" label="Guide : programmer l’envoi automatique" /></p>
        </div>
        {canManage && (
          <div className="flex flex-wrap items-center gap-2.5">
            <button type="button" onClick={() => setScheduleOpen(true)} className="inline-flex min-h-11 items-center gap-2 rounded-xl border border-slate-200 bg-white px-4 text-sm font-semibold text-slate-700 hover:bg-slate-50 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-300 dark:hover:bg-slate-800"><Settings2 size={15} aria-hidden />Envoi automatique</button>
            <button type="button" onClick={() => setCreateOpen(true)} className="inline-flex min-h-11 items-center gap-2 rounded-xl bg-slate-950 px-4 text-sm font-semibold text-white shadow-lg shadow-slate-900/10 hover:bg-slate-800 dark:bg-violet-600 dark:shadow-violet-950/40 dark:hover:bg-violet-500"><Plus size={16} aria-hidden />Créer un rapport</button>
          </div>
        )}
      </header>

      {snapshots && snapshots.length > 0 && (
        <div role="search" aria-label="Filtrer les rapports" className="grid grid-cols-[minmax(0,1fr)_auto] gap-2 rounded-2xl border border-slate-200/80 bg-white p-4 shadow-[0_2px_10px_rgba(15,23,42,0.025)] dark:border-slate-800 dark:bg-slate-900">
          <div className="relative min-w-0">
            <Search size={15} className="pointer-events-none absolute left-3.5 top-1/2 -translate-y-1/2 text-slate-400 dark:text-slate-500" aria-hidden />
            <input type="search" value={search} onChange={(e) => setSearch(e.target.value)} placeholder="Rechercher un rapport…" aria-label="Rechercher un rapport" className="h-10 w-full rounded-xl border border-slate-200 bg-white pl-10 pr-3 text-sm text-slate-900 outline-none focus:border-violet-300 focus:ring-2 focus:ring-violet-400/20 dark:border-slate-700 dark:bg-slate-950 dark:text-slate-100" />
          </div>
          <label className="sr-only" htmlFor="archive-type">Type de rapport</label>
          <select id="archive-type" value={periodType} onChange={(e) => setPeriodType(e.target.value as ReportPeriodType | '')} className="h-10 rounded-xl border border-slate-200 bg-white px-3 text-sm text-slate-700 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-300">
            <option value="">Tous les types</option>
            <option value="MONTH">Mensuels</option>
            <option value="QUARTER">Trimestriels</option>
          </select>
        </div>
      )}

      {isLoading && <div role="status" aria-label="Chargement des archives" className="h-48 animate-pulse rounded-2xl bg-slate-100 motion-reduce:animate-none dark:bg-slate-800" />}
      {isError && (forbidden
        ? <div className="rounded-2xl border border-slate-200 bg-slate-50 p-6 text-sm text-slate-600 dark:border-slate-800 dark:bg-slate-800 dark:text-slate-300">{error.message || 'Les rapports archivés portent sur toute l’organisation : ils ne sont pas accessibles avec un accès limité à certains groupes.'} Les résultats de vos groupes restent disponibles dans « Résultats de simulation ».</div>
        : <div role="alert" className="rounded-2xl border border-rose-200 bg-rose-50 p-6 text-sm text-rose-700 dark:border-rose-500/30 dark:bg-rose-500/10 dark:text-rose-300">Impossible de charger les archives. Rechargez la page ; si le problème persiste, contactez le support.</div>)}

      {snapshots && snapshots.length === 0 && (
        <EmptyState
          icon={Eye}
          title="Aucun rapport archivé pour le moment"
          description={canManage ? 'Créez un rapport mensuel ou trimestriel, ou activez l’envoi automatique pour qu’il se génère seul chaque mois.' : 'Aucun rapport n’a encore été archivé pour votre organisation.'}
          action={canManage && <button type="button" onClick={() => setCreateOpen(true)} className="inline-flex min-h-10 items-center gap-2 rounded-xl bg-slate-950 px-4 text-sm font-semibold text-white hover:bg-slate-800 dark:bg-violet-600 dark:hover:bg-violet-500"><Plus size={14} aria-hidden />Créer un rapport</button>}
        />
      )}

      {snapshots && snapshots.length > 0 && (
        <section aria-label="Rapports archivés" className="space-y-3">
          <p aria-live="polite" className="text-xs text-slate-500 dark:text-slate-400">{visible.length} rapport{visible.length > 1 ? 's' : ''}{filtering ? ` sur ${snapshots.length}` : ''}</p>
          {visible.length === 0 ? (
            <div className="rounded-2xl border border-dashed border-slate-300 bg-white px-6 py-10 text-center dark:border-slate-700 dark:bg-slate-900">
              <p className="text-sm font-semibold text-slate-700 dark:text-slate-300">Aucun rapport ne correspond à ces filtres.</p>
              <button type="button" onClick={() => { setSearch(''); setPeriodType(''); }} className="mt-3 inline-flex min-h-10 items-center rounded-xl border border-slate-200 px-4 text-sm font-semibold text-slate-700 hover:bg-slate-50 dark:border-slate-700 dark:text-slate-300 dark:hover:bg-slate-800">Réinitialiser les filtres</button>
            </div>
          ) : (
            <div className="overflow-hidden rounded-2xl border border-slate-200/80 bg-white shadow-[0_2px_10px_rgba(15,23,42,0.025)] dark:border-slate-800 dark:bg-slate-900">
              <table className="hidden w-full text-sm md:table">
                <thead><tr className="border-b border-slate-200 bg-slate-50/80 text-xs font-semibold text-slate-600 dark:border-slate-800 dark:bg-slate-800/60 dark:text-slate-300">
                  <th scope="col" className="px-5 py-3 text-left">Rapport</th>
                  <th scope="col" className="px-4 py-3 text-left">Type</th>
                  <th scope="col" className="px-4 py-3 text-left">Période</th>
                  <th scope="col" className="px-4 py-3 text-left">Envoi par e-mail</th>
                  <th scope="col" className="px-5 py-3 text-right"><span className="sr-only">Actions</span></th>
                </tr></thead>
                <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                  {visible.map((r) => (
                    <tr key={r.id} className="hover:bg-slate-50 dark:hover:bg-slate-800/50">
                      <td className="px-5 py-3.5"><Link href={`/reports/archive/${r.id}`} className="font-semibold text-slate-900 hover:text-violet-700 dark:text-slate-100 dark:hover:text-violet-300">{r.name}</Link></td>
                      <td className="px-4 py-3.5 text-slate-600 dark:text-slate-400">{PERIOD_TYPE_LABEL[r.periodType]}</td>
                      <td className="whitespace-nowrap px-4 py-3.5 tabular-nums text-slate-600 dark:text-slate-400">{formatDate(r.periodFrom, r.timeZone)} → {lastDay(r)}</td>
                      <td className="px-4 py-3.5">{r.emailedAt ? <span className="inline-flex items-center gap-1.5 rounded-full bg-emerald-50 px-2.5 py-1 text-[11px] font-medium text-emerald-700 dark:bg-emerald-500/15 dark:text-emerald-300"><Mail size={11} aria-hidden />Envoyé le {formatDate(r.emailedAt)}</span> : <span className="text-xs text-slate-500 dark:text-slate-400">Non envoyé</span>}</td>
                      <td className="px-5 py-3.5">
                        <div className="flex items-center justify-end gap-1">
                          <button type="button" onClick={() => void download(r)} disabled={downloadingId === r.id} className="inline-flex min-h-9 items-center gap-1.5 rounded-lg px-2.5 text-xs font-semibold text-slate-600 hover:bg-slate-100 disabled:opacity-50 dark:text-slate-300 dark:hover:bg-slate-800"><Download size={13} aria-hidden />{downloadingId === r.id ? 'Préparation…' : 'PDF'}</button>
                          {canManage && <button type="button" onClick={() => setDeleting(r)} aria-label={`Supprimer ${r.name}`} title="Supprimer" className="inline-flex h-9 w-9 items-center justify-center rounded-lg text-slate-500 hover:bg-rose-50 hover:text-rose-600 dark:text-slate-400 dark:hover:bg-rose-500/10 dark:hover:text-rose-300"><Trash2 size={14} aria-hidden /></button>}
                        </div>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
              <ul className="divide-y divide-slate-100 md:hidden dark:divide-slate-800">
                {visible.map((r) => (
                  <li key={r.id} className="flex items-center gap-2 px-4 py-3">
                    <Link href={`/reports/archive/${r.id}`} className="min-w-0 flex-1">
                      <span className="block truncate text-sm font-semibold text-slate-900 dark:text-slate-100">{r.name}</span>
                      <span className="mt-0.5 block text-xs text-slate-500 dark:text-slate-400">{PERIOD_TYPE_LABEL[r.periodType]} · {formatDate(r.periodFrom, r.timeZone)} → {lastDay(r)}{r.emailedAt ? ` · envoyé le ${formatDate(r.emailedAt)}` : ''}</span>
                    </Link>
                    <button type="button" onClick={() => void download(r)} disabled={downloadingId === r.id} aria-label={`Télécharger ${r.name} en PDF`} className="inline-flex h-9 w-9 shrink-0 items-center justify-center rounded-lg text-slate-500 hover:bg-slate-100 dark:text-slate-400 dark:hover:bg-slate-800"><Download size={15} aria-hidden /></button>
                    <ChevronRight size={16} aria-hidden className="shrink-0 text-slate-300 dark:text-slate-600" />
                  </li>
                ))}
              </ul>
            </div>
          )}
        </section>
      )}

      <CreateReportModal open={createOpen} onClose={() => setCreateOpen(false)} />
      <ReportScheduleModal open={scheduleOpen} onClose={() => setScheduleOpen(false)} />
      <ConfirmDialog
        open={deleting !== null}
        onClose={() => setDeleting(null)}
        onConfirm={() => deleting && remove.mutate(deleting.id)}
        pending={remove.isPending}
        title="Supprimer ce rapport archivé ?"
        description={deleting ? `« ${deleting.name} »` : undefined}
        consequences={['Le rapport et ses chiffres figés sont supprimés définitivement.', 'Les campagnes et leurs résultats ne sont pas touchés : un nouveau rapport sur la même période peut être recréé.']}
        confirmLabel="Supprimer définitivement"
      />
    </div>
  );
}
