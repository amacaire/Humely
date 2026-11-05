"use client";

import Link from 'next/link';
import { useState } from 'react';
import { ArrowLeft, Database, Download, Loader2, RefreshCw } from 'lucide-react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { apiFetch, getAccessToken, bearerHeaders } from '../../../../lib/api';
import { useAuth } from '../../../../lib/auth-context';
import { useToast } from '../../../../lib/toast-context';

type Backup = { filename: string; sizeBytes: number; createdAt: string };

function formatSize(bytes: number) {
  if (bytes < 1024 * 1024) return `${Math.round(bytes / 1024)} Ko`;
  return `${(bytes / (1024 * 1024)).toFixed(1)} Mo`;
}

async function downloadBackup(filename: string) {
  const token = getAccessToken();
  const base = process.env.NEXT_PUBLIC_API_URL ?? `${window.location.protocol}//${window.location.hostname}:3001/api/v1`;
  const res = await fetch(`${base}/admin/backups/${encodeURIComponent(filename)}/download`, { headers: bearerHeaders(token) });
  if (!res.ok) throw new Error('Le fichier n’a pas pu être téléchargé.');
  const url = URL.createObjectURL(await res.blob());
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  a.remove();
  URL.revokeObjectURL(url);
}

export default function AdminBackupsPage() {
  const { user } = useAuth();
  const toast = useToast();
  const queryClient = useQueryClient();
  const [downloading, setDownloading] = useState<string | null>(null);

  const { data, isLoading } = useQuery<Backup[]>({
    queryKey: ['admin-backups'],
    queryFn: () => apiFetch('/admin/backups'),
    enabled: Boolean(user?.isPlatformAdmin),
  });

  const run = useMutation({
    mutationFn: () => apiFetch<Backup>('/admin/backups', { method: 'POST' }),
    onSuccess: (backup) => {
      toast.success(`Sauvegarde créée : ${backup.filename}`);
      queryClient.invalidateQueries({ queryKey: ['admin-backups'] });
    },
    onError: (cause) => toast.error(cause instanceof Error ? cause.message : 'La sauvegarde a échoué.'),
  });

  async function handleDownload(filename: string) {
    setDownloading(filename);
    try {
      await downloadBackup(filename);
    } catch (cause) {
      toast.error(cause instanceof Error ? cause.message : 'Le fichier n’a pas pu être téléchargé.');
    } finally {
      setDownloading(null);
    }
  }

  if (!user?.isPlatformAdmin) {
    return <div className="rounded-2xl border border-rose-200 bg-rose-50 p-8 text-sm text-rose-700">Réservé à l’équipe Humely.</div>;
  }

  return (
    <div className="space-y-6 pb-16">
      <Link href="/admin" className="inline-flex items-center gap-2 text-xs font-semibold text-slate-500 dark:text-slate-400 hover:text-slate-800 dark:hover:text-slate-200"><ArrowLeft size={14} />Administration</Link>
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h2 className="flex items-center gap-2 text-2xl font-bold tracking-tight text-slate-950 dark:text-slate-100"><Database size={22} className="text-amber-600" />Sauvegardes de la base de données</h2>
          <p className="mt-2 max-w-2xl text-sm text-slate-500 dark:text-slate-400">Une sauvegarde complète est prise automatiquement chaque jour à 3h. Voir <code>api/scripts/README-backups.md</code> pour la procédure de test de restauration.</p>
        </div>
        <button type="button" disabled={run.isPending} onClick={() => run.mutate()} className="inline-flex items-center gap-2 rounded-full bg-violet-600 px-4 py-2.5 text-sm font-semibold text-white outline-none hover:bg-violet-500 disabled:cursor-not-allowed disabled:opacity-60">
          {run.isPending ? <Loader2 size={15} className="animate-spin" aria-hidden /> : <RefreshCw size={15} aria-hidden />}
          Lancer une sauvegarde maintenant
        </button>
      </div>

      {isLoading ? (
        <p className="text-sm text-slate-400 dark:text-slate-500">Chargement…</p>
      ) : !data || data.length === 0 ? (
        <p className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-8 text-center text-sm text-slate-400 dark:text-slate-500">Aucune sauvegarde pour le moment.</p>
      ) : (
        <div className="overflow-hidden rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900">
          <table className="w-full text-left text-sm">
            <thead className="border-b border-slate-100 dark:border-slate-800 text-[11px] font-bold uppercase tracking-wide text-slate-400 dark:text-slate-500">
              <tr><th className="px-5 py-3">Fichier</th><th className="px-5 py-3">Créée le</th><th className="px-5 py-3">Taille</th><th className="px-5 py-3" /></tr>
            </thead>
            <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
              {data.map((b) => (
                <tr key={b.filename}>
                  <td className="px-5 py-3 font-mono text-xs text-slate-700 dark:text-slate-300">{b.filename}</td>
                  <td className="px-5 py-3 text-slate-600 dark:text-slate-400">{new Date(b.createdAt).toLocaleString('fr-FR')}</td>
                  <td className="px-5 py-3 text-slate-600 dark:text-slate-400">{formatSize(b.sizeBytes)}</td>
                  <td className="px-5 py-3 text-right">
                    <button type="button" disabled={downloading === b.filename} onClick={() => handleDownload(b.filename)} className="inline-flex items-center gap-1.5 text-xs font-semibold text-violet-600 hover:text-violet-700 disabled:cursor-not-allowed disabled:opacity-60">
                      {downloading === b.filename ? <Loader2 size={13} className="animate-spin" aria-hidden /> : <Download size={13} aria-hidden />}
                      Télécharger
                    </button>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </div>
  );
}
