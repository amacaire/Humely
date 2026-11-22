"use client";

import { useState } from 'react';
import Link from 'next/link';
import { ChevronLeft, ChevronRight, Download, History, Loader2, Lock } from 'lucide-react';
import { useQuery } from '@tanstack/react-query';
import { apiFetch, bearerHeaders, getAccessToken, getApiOrigin } from '../../../../../lib/api';
import { useEntitlements } from '../../../../../lib/entitlements';
import { useToast } from '../../../../../lib/toast-context';
import { currentLocale, useT } from '../../../../../lib/i18n';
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

const formatDateTime = (iso: string) => new Date(iso).toLocaleString(currentLocale(), { day: '2-digit', month: 'short', year: 'numeric', hour: '2-digit', minute: '2-digit' });

function targetDisplay(entry: AuditEntry): string {
  if (entry.targetLabel) return entry.targetLabel;
  if (!entry.resourceType) return '—';
  if (!entry.resourceId) return entry.resourceType;
  return `${entry.resourceType} · ${entry.resourceId.slice(0, 8)}…`;
}

/** The CSV export is a function of the Entreprise offer: the button is there when the offer has it, an explanation (not an error) when it does not. The API refuses the call regardless. */
function ExportControl() {
  const t = useT();
  const { hasFeature, data: entitlements } = useEntitlements();
  const toast = useToast();
  const [busy, setBusy] = useState(false);
  if (entitlements && !hasFeature('audit.export')) {
    return (
      <p className="flex items-start gap-2 text-xs text-slate-500 dark:text-slate-400"><Lock size={13} aria-hidden className="mt-0.5 shrink-0" /><span>{t('L’export du journal en CSV est inclus dans l’offre Entreprise.')} <Link href="/settings/organization/subscription#offres" className="font-semibold text-violet-700 hover:underline dark:text-violet-300">{t('Comparer les offres')}</Link></span></p>
    );
  }
  const download = async () => {
    setBusy(true);
    try {
      const response = await fetch(`${getApiOrigin()}/api/v1/audit-log/export.csv`, { headers: bearerHeaders(getAccessToken()) });
      if (!response.ok) throw new Error(response.status === 403 ? t('Votre rôle ne permet pas d’exporter le journal.') : t('L’export a échoué.'));
      const url = URL.createObjectURL(await response.blob());
      const a = document.createElement('a');
      a.href = url;
      a.download = `journal-audit-${new Date().toISOString().slice(0, 10)}.csv`;
      document.body.appendChild(a);
      a.click();
      a.remove();
      URL.revokeObjectURL(url);
    } catch (cause) {
      toast.error(cause instanceof Error ? cause.message : t('L’export a échoué.'));
    } finally {
      setBusy(false);
    }
  };
  return (
    <button type="button" onClick={download} disabled={busy} className="inline-flex min-h-10 shrink-0 items-center gap-2 rounded-full border border-slate-300 px-4 text-sm font-semibold text-slate-700 hover:border-violet-300 hover:text-violet-700 disabled:opacity-60 dark:border-slate-700 dark:text-slate-300">
      {busy ? <Loader2 size={15} className="animate-spin" aria-hidden /> : <Download size={15} aria-hidden />}{t('Exporter en CSV')}
    </button>
  );
}

export default function AuditLogPage() {
  const t = useT();
  const [page, setPage] = useState(1);
  const { data, isLoading, isError, refetch } = useQuery<AuditLogPage>({
    queryKey: ['audit-log', page],
    queryFn: () => apiFetch(`/audit-log?page=${page}&limit=${LIMIT}`),
  });

  const totalPages = data ? Math.max(1, Math.ceil(data.total / data.limit)) : 1;

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-start justify-between gap-4">
        <div className="min-w-0 flex-1">
        <h2 className="text-2xl font-bold tracking-tight text-slate-950 dark:text-slate-100">{t('Journal d’audit')}</h2>
        <p className="mt-1 text-sm text-slate-500 dark:text-slate-400">{t('Qui a fait quoi, et quand : réglages de l’organisation, rôles et permissions, exports et effacements de données, campagnes, formations et autres actions sensibles. Les changements de réglages indiquent l’ancienne et la nouvelle valeur.')}</p>
        </div>
        <ExportControl />
      </div>

      {data?.retentionDays && (
        <p className="text-xs text-slate-500 dark:text-slate-400">{t('Le journal est conservé {duration} : les entrées plus anciennes sont effacées automatiquement. Exportez ce dont vous avez besoin plus longtemps.', { duration: data.retentionDays >= 365 && data.retentionDays % 365 === 0 ? t('{count, plural, one {# an} other {# ans}}', { count: data.retentionDays / 365 }) : t('{count, plural, one {# jour} other {# jours}}', { count: data.retentionDays }) })}</p>
      )}

      {isLoading ? (
        <div role="status" aria-label={t('Chargement du journal')} className="animate-pulse rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-8">
          <div className="h-4 w-1/3 rounded bg-slate-100 dark:bg-slate-800" />
          <div className="mt-4 space-y-3">{[0, 1, 2, 3, 4].map((i) => <div key={i} className="h-10 rounded bg-slate-50 dark:bg-slate-800" />)}</div>
        </div>
      ) : isError ? (
        <div role="alert" className="rounded-2xl border border-rose-200 bg-rose-50 p-6 text-center text-sm text-rose-700">
          {t('Impossible de charger le journal d’audit.')} <button onClick={() => refetch()} className="font-semibold underline">{t('Réessayer')}</button>
        </div>
      ) : !data || data.items.length === 0 ? (
        <EmptyState icon={History} title={t('Aucune action enregistrée')} description={t('Les changements de réglages, de rôles et de permissions, les exports et les autres actions sensibles apparaîtront ici dès qu’il y en aura.')} />
      ) : (
        <>
          <div className="overflow-hidden rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900">
            <div className="overflow-x-auto">
              <table className="w-full min-w-[700px] text-sm">
                <thead><tr className="bg-slate-50/60 dark:bg-slate-800">
                  <th className="px-6 py-3 text-left text-[10px] font-bold uppercase tracking-wider text-slate-400 dark:text-slate-500">{t('Date')}</th>
                  <th className="px-4 py-3 text-left text-[10px] font-bold uppercase tracking-wider text-slate-400 dark:text-slate-500">{t('Acteur')}</th>
                  <th className="px-4 py-3 text-left text-[10px] font-bold uppercase tracking-wider text-slate-400 dark:text-slate-500">{t('Action')}</th>
                  <th className="px-4 py-3 text-left text-[10px] font-bold uppercase tracking-wider text-slate-400 dark:text-slate-500">{t('Cible')}</th>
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
            <span>{t('Page {page} sur {total}', { page: data.page, total: totalPages })} · {t('{count, plural, one {# action} other {# actions}}', { count: data.total })}</span>
            <div className="flex gap-2">
              <button onClick={() => setPage((p) => Math.max(1, p - 1))} disabled={page <= 1} className="flex items-center gap-1 rounded-lg border border-slate-200 dark:border-slate-800 px-3 py-1.5 font-semibold disabled:opacity-40"><ChevronLeft size={12} />{t('Précédent')}</button>
              <button onClick={() => setPage((p) => Math.min(totalPages, p + 1))} disabled={page >= totalPages} className="flex items-center gap-1 rounded-lg border border-slate-200 dark:border-slate-800 px-3 py-1.5 font-semibold disabled:opacity-40">{t('Suivant')}<ChevronRight size={12} /></button>
            </div>
          </div>
        </>
      )}
    </div>
  );
}
