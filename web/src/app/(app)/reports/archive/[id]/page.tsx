"use client";

import Link from 'next/link';
import { useParams } from 'next/navigation';
import { ArrowLeft, Download } from 'lucide-react';
import { useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import { apiFetch, getAccessToken, HttpError, bearerHeaders } from '../../../../../lib/api';
import { pdfDownloadName } from '../../../../../lib/report-pdf';
import { useAuth } from '../../../../../lib/auth-context';
import { useToast } from '../../../../../lib/toast-context';
import { ReportOverviewView } from '../../../../../components/analytics/ReportOverviewView';
import type { ReportSnapshotDetail } from '../../../../../lib/report-overview';

const formatDate = (iso: string) => new Date(iso).toLocaleDateString('fr-FR', { day: 'numeric', month: 'long', year: 'numeric' });

/** A single archived report, read-only: exactly the numbers frozen when it was generated. Campaign names are plain text
 * here (not links into a live campaign report) — an old snapshot may reference a campaign that has since changed or been
 * removed, and a broken link would be worse than no link. */
export default function ReportArchiveDetailPage() {
  const { id } = useParams<{ id: string }>();
  const { hasPermission } = useAuth();
  const toast = useToast();
  const canExport = hasPermission('reports.export');
  const [downloading, setDownloading] = useState(false);

  const { data, isLoading, error } = useQuery<ReportSnapshotDetail>({ queryKey: ['report-snapshots', 'detail', id], queryFn: () => apiFetch(`/reports/snapshots/${id}`), retry: (count, cause) => !(cause instanceof HttpError && cause.status < 500) && count < 1 });

  const back = <Link href="/reports/archive" className="inline-flex items-center gap-1.5 text-xs font-semibold text-slate-500 dark:text-slate-400 hover:text-slate-800 dark:hover:text-slate-200"><ArrowLeft size={14} aria-hidden />Retour aux archives des rapports</Link>;

  if (isLoading) return <div className="space-y-4">{back}<div className="h-40 animate-pulse rounded-2xl bg-slate-100 dark:bg-slate-800" /></div>;
  if (error || !data) {
    const notFound = error instanceof HttpError && error.status === 404;
    return (
      <div className="space-y-4">
        {back}
        <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-10 text-center">
          <h2 className="text-base font-bold text-slate-900 dark:text-slate-100">{notFound ? 'Rapport introuvable' : 'Impossible d’afficher ce rapport'}</h2>
          <p className="mt-1 text-sm text-slate-500 dark:text-slate-400">{notFound ? 'Ce rapport a peut-être été supprimé.' : 'Réessayez dans un instant.'}</p>
        </div>
      </div>
    );
  }

  const download = async () => {
    setDownloading(true);
    try {
      const token = getAccessToken();
      const base = process.env.NEXT_PUBLIC_API_URL ?? `${window.location.protocol}//${window.location.hostname}:3001/api/v1`;
      const res = await fetch(`${base}/reports/snapshots/${data.id}/export.pdf`, { headers: bearerHeaders(token) });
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
      setDownloading(false);
    }
  };

  return (
    <div className="space-y-6">
      {back}
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <h2 className="text-2xl font-semibold text-slate-900 dark:text-slate-100">{data.name}</h2>
          <p className="mt-1 text-sm text-slate-500 dark:text-slate-400">
            Généré le {formatDate(data.createdAt)} · figé — ces chiffres ne changeront plus.
            {data.emailedAt && ` Envoyé automatiquement le ${formatDate(data.emailedAt)}.`}
          </p>
        </div>
        {canExport && (
          <button type="button" onClick={() => void download()} disabled={downloading} className="flex items-center gap-2 rounded-xl bg-slate-950 px-4 py-2.5 text-sm font-semibold text-white shadow-lg shadow-slate-900/10 hover:bg-slate-800 disabled:opacity-50">
            <Download size={16} aria-hidden />{downloading ? 'Génération en cours…' : 'Télécharger le rapport PDF'}
          </button>
        )}
      </div>

      <ReportOverviewView overview={data.overview} linkToCampaign={false} />
    </div>
  );
}
