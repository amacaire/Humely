"use client";

import { useState } from 'react';
import { ChevronLeft, ChevronRight, History } from 'lucide-react';
import { useQuery } from '@tanstack/react-query';
import { apiFetch } from '../../../../../lib/api';
import { EmptyState } from '../../../../../components/analytics/EmptyState';
import { auditActionLabel, auditChangeLines } from '../../../../../lib/audit-labels';

type AuditEntry = {
  id: string;
  actorEmail: string;
  action: string;
  resourceType: string | null;
  resourceId: string | null;
  targetLabel: string | null;
  metadata: Record<string, unknown>;
  createdAt: string;
};
type AuditLogPage = { items: AuditEntry[]; total: number; page: number; limit: number; retentionDays?: number };

const LIMIT = 50;

const formatDateTime = (iso: string) => new Date(iso).toLocaleString('fr-FR', { day: '2-digit', month: 'short', year: 'numeric', hour: '2-digit', minute: '2-digit' });

function targetDisplay(entry: AuditEntry): string {
  if (entry.targetLabel) return entry.targetLabel;
  if (!entry.resourceType) return '—';
  if (!entry.resourceId) return entry.resourceType;
  return `${entry.resourceType} · ${entry.resourceId.slice(0, 8)}…`;
}

export default function AuditLogPage() {
  const [page, setPage] = useState(1);
  const { data, isLoading, isError, refetch } = useQuery<AuditLogPage>({
    queryKey: ['audit-log', page],
    queryFn: () => apiFetch(`/audit-log?page=${page}&limit=${LIMIT}`),
  });

  const totalPages = data ? Math.max(1, Math.ceil(data.total / data.limit)) : 1;

  return (
    <div className="space-y-6">
      <div>
        <h2 className="text-2xl font-bold tracking-tight text-slate-950 dark:text-slate-100">Journal d’audit</h2>
        <p className="mt-1 text-sm text-slate-500 dark:text-slate-400">Qui a fait quoi, et quand : réglages de l’organisation, rôles et permissions, exports et effacements de données, campagnes, formations et autres actions sensibles. Les changements de réglages indiquent l’ancienne et la nouvelle valeur.</p>
      </div>

      {data?.retentionDays && (
        <p className="text-xs text-slate-500 dark:text-slate-400">Le journal est conservé {data.retentionDays >= 365 && data.retentionDays % 365 === 0 ? `${data.retentionDays / 365} an${data.retentionDays >= 730 ? 's' : ''}` : `${data.retentionDays} jours`} : les entrées plus anciennes sont effacées automatiquement. Exportez ce dont vous avez besoin plus longtemps.</p>
      )}

      {isLoading ? (
        <div role="status" aria-label="Chargement du journal" className="animate-pulse rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-8">
          <div className="h-4 w-1/3 rounded bg-slate-100 dark:bg-slate-800" />
          <div className="mt-4 space-y-3">{[0, 1, 2, 3, 4].map((i) => <div key={i} className="h-10 rounded bg-slate-50 dark:bg-slate-800" />)}</div>
        </div>
      ) : isError ? (
        <div role="alert" className="rounded-2xl border border-rose-200 bg-rose-50 p-6 text-center text-sm text-rose-700">
          Impossible de charger le journal d’audit. <button onClick={() => refetch()} className="font-semibold underline">Réessayer</button>
        </div>
      ) : !data || data.items.length === 0 ? (
        <EmptyState icon={History} title="Aucune action enregistrée" description="Les changements de réglages, de rôles et de permissions, les exports et les autres actions sensibles apparaîtront ici dès qu’il y en aura." />
      ) : (
        <>
          <div className="overflow-hidden rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900">
            <div className="overflow-x-auto">
              <table className="w-full min-w-[700px] text-sm">
                <thead><tr className="bg-slate-50/60 dark:bg-slate-800">
                  <th className="px-6 py-3 text-left text-[10px] font-bold uppercase tracking-wider text-slate-400 dark:text-slate-500">Date</th>
                  <th className="px-4 py-3 text-left text-[10px] font-bold uppercase tracking-wider text-slate-400 dark:text-slate-500">Acteur</th>
                  <th className="px-4 py-3 text-left text-[10px] font-bold uppercase tracking-wider text-slate-400 dark:text-slate-500">Action</th>
                  <th className="px-4 py-3 text-left text-[10px] font-bold uppercase tracking-wider text-slate-400 dark:text-slate-500">Cible</th>
                </tr></thead>
                <tbody>
                  {data.items.map((entry) => (
                    <tr key={entry.id} className="border-t border-slate-100 dark:border-slate-800">
                      <td className="whitespace-nowrap px-6 py-3 text-xs text-slate-500 dark:text-slate-400">{formatDateTime(entry.createdAt)}</td>
                      <td className="px-4 py-3 text-xs text-slate-700 dark:text-slate-300">{entry.actorEmail}</td>
                      <td className="px-4 py-3 text-xs font-medium text-slate-800 dark:text-slate-200">
                        {auditActionLabel(entry.action)}
                        {auditChangeLines(entry.action, entry.metadata).map((line) => <span key={line} className="mt-0.5 block font-normal text-slate-500 dark:text-slate-400">{line}</span>)}
                      </td>
                      <td className="px-4 py-3 text-xs text-slate-500 dark:text-slate-400">{targetDisplay(entry)}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>

          <div className="flex items-center justify-between text-xs text-slate-500 dark:text-slate-400">
            <span>Page {data.page} sur {totalPages} · {data.total} action{data.total > 1 ? 's' : ''}</span>
            <div className="flex gap-2">
              <button onClick={() => setPage((p) => Math.max(1, p - 1))} disabled={page <= 1} className="flex items-center gap-1 rounded-lg border border-slate-200 dark:border-slate-800 px-3 py-1.5 font-semibold disabled:opacity-40"><ChevronLeft size={12} />Précédent</button>
              <button onClick={() => setPage((p) => Math.min(totalPages, p + 1))} disabled={page >= totalPages} className="flex items-center gap-1 rounded-lg border border-slate-200 dark:border-slate-800 px-3 py-1.5 font-semibold disabled:opacity-40">Suivant<ChevronRight size={12} /></button>
            </div>
          </div>
        </>
      )}
    </div>
  );
}
