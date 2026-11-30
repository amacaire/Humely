"use client";

import { useMemo, useState } from 'react';
import { keepPreviousData, useMutation, useQuery } from '@tanstack/react-query';
import { Download, Loader2, RefreshCw } from 'lucide-react';
import { apiFetch } from '../../../../lib/api';
import { downloadReportPdf } from '../../../../lib/report-pdf';
import { useAuth } from '../../../../lib/auth-context';
import { useToast } from '../../../../lib/toast-context';
import { useT } from '../../../../lib/i18n';
import type { ReportOverview } from '../../../../lib/report-overview';
import { ResultsFilters, type FilterState } from '../../../../components/simulation-results/ResultsFilters';
import { ResultsSkeleton, SimulationResultsView } from '../../../../components/simulation-results/SimulationResultsView';

type Option = { id: string; name: string };
const DEFAULTS: FilterState = { period: '30d', status: '', groupId: '', campaignId: '' };

/**
 * « Résultats de simulation » — the steering view of the phishing simulations: where vigilance stands, what to retain, how it moved, and what to do.
 * The data and the rules are the report overview's (GET /reports/overview, same figures as the PDF): this page only reads them. Period, status, group and
 * campaign are sent as before; the PDF export carries exactly the same query.
 */
export default function SimulationResultsPage() {
  const t = useT();
  const { hasPermission } = useAuth();
  const toast = useToast();
  const canExport = hasPermission('reports.export');
  const [filters, setFilters] = useState<FilterState>(DEFAULTS);

  const { data: campaignOptions = [] } = useQuery<Option[]>({ queryKey: ['campaigns'], queryFn: () => apiFetch('/campaigns') });
  const { data: groupOptions = [] } = useQuery<Option[]>({ queryKey: ['groups'], queryFn: () => apiFetch('/groups') });

  const query = useMemo(() => {
    const params = new URLSearchParams({ period: filters.period });
    if (filters.status) params.set('status', filters.status);
    if (filters.groupId) params.set('groupId', filters.groupId);
    if (filters.campaignId) params.set('campaignIds', filters.campaignId);
    return params.toString();
  }, [filters]);

  // The previous figures stay on screen (dimmed) while a filter change loads: the page does not collapse to a skeleton at every click.
  const { data: overview, isLoading, isError, isFetching, isPlaceholderData, refetch, dataUpdatedAt } = useQuery<ReportOverview>({
    queryKey: ['reports-overview', query],
    queryFn: () => apiFetch(`/reports/overview?${query}`),
    placeholderData: keepPreviousData,
  });

  const hasFilters = filters.status !== '' || filters.groupId !== '' || filters.campaignId !== '' || filters.period !== DEFAULTS.period;
  const change = (next: Partial<FilterState>) => setFilters((current) => ({ ...current, ...next }));
  const reset = () => setFilters(DEFAULTS);

  const downloadPdf = useMutation({
    mutationFn: () => downloadReportPdf(query),
    onSuccess: () => toast.success(t('Rapport PDF téléchargé.')),
    onError: (cause) => toast.error(cause instanceof Error ? cause.message : t('Génération du PDF impossible')),
  });
  const exportable = Boolean(overview?.hasData) && !isPlaceholderData;

  return (
    <div className="space-y-6">
      <header className="flex flex-wrap items-end justify-between gap-4">
        <div className="min-w-0">
          <h2 className="text-3xl font-bold tracking-tight text-slate-950 dark:text-slate-100">{t('Résultats de simulation')}</h2>
          <p className="mt-1.5 max-w-2xl text-sm leading-6 text-slate-500 dark:text-slate-400">{t('Où en est la vigilance de vos équipes face au phishing simulé, ce qui évolue et ce qu’il serait utile de faire, sur la période et le périmètre choisis.')}</p>
        </div>
        {canExport && (
          <div className="flex flex-col items-start gap-1 sm:items-end">
            <button type="button" onClick={() => { if (exportable && !downloadPdf.isPending) downloadPdf.mutate(); }} aria-disabled={!exportable || downloadPdf.isPending} title={exportable ? t('Le PDF reprend exactement la période et les filtres affichés') : t('Aucune donnée à exporter pour ces filtres')}
              className={`inline-flex min-h-11 items-center gap-2 rounded-xl px-4 text-sm font-semibold outline-none transition-colors focus-visible:ring-2 focus-visible:ring-violet-400 focus-visible:ring-offset-2 dark:focus-visible:ring-offset-slate-950 ${exportable ? 'bg-slate-950 text-white shadow-lg shadow-slate-900/10 hover:bg-slate-800 dark:bg-violet-600 dark:shadow-violet-950/40 dark:hover:bg-violet-500' : 'cursor-not-allowed bg-slate-200 text-slate-500 dark:bg-slate-800 dark:text-slate-500'} ${downloadPdf.isPending ? 'cursor-wait' : ''}`}>
              {downloadPdf.isPending ? <Loader2 size={16} aria-hidden className="animate-spin motion-reduce:animate-none" /> : <Download size={16} aria-hidden />}{downloadPdf.isPending ? t('Génération du PDF…') : t('Télécharger en PDF')}
            </button>
            {!exportable && !isLoading && !isError && <span className="text-xs text-slate-500 dark:text-slate-400">{t('Aucune donnée à exporter pour ces filtres')}</span>}
          </div>
        )}
      </header>

      <ResultsFilters value={filters} onChange={change} onReset={reset} groups={groupOptions} campaigns={campaignOptions} busy={isFetching} updatedAt={dataUpdatedAt || undefined} onRefresh={() => void refetch()} />

      {isLoading && <ResultsSkeleton />}
      {isError && !overview && (
        <div role="alert" className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-rose-200 bg-rose-50 p-6 text-sm text-rose-800 dark:border-rose-500/30 dark:bg-rose-500/10 dark:text-rose-200">
          <p>{t('Impossible de charger les résultats. Réessayez ; si le problème persiste, contactez le support.')}</p>
          <button type="button" onClick={() => void refetch()} className="inline-flex min-h-10 items-center gap-1.5 rounded-xl border border-rose-300 bg-white px-3.5 text-sm font-semibold text-rose-800 outline-none hover:bg-rose-50 focus-visible:ring-2 focus-visible:ring-rose-400 dark:border-rose-500/40 dark:bg-transparent dark:text-rose-200"><RefreshCw size={14} aria-hidden />{t('Réessayer')}</button>
        </div>
      )}
      {isError && overview && <p role="alert" className="rounded-xl bg-amber-50 px-4 py-3 text-sm text-amber-900 dark:bg-amber-500/10 dark:text-amber-200">{t('L’actualisation a échoué : les résultats affichés datent du dernier chargement réussi.')}</p>}
      {overview && (
        <div aria-busy={isPlaceholderData} className={`transition-opacity duration-200 motion-reduce:transition-none ${isPlaceholderData ? 'pointer-events-none opacity-60' : ''}`}>
          <SimulationResultsView overview={overview} hasFilters={hasFilters} onShowCampaign={(campaignId) => { change({ campaignId, status: '' }); window.scrollTo({ top: 0, behavior: window.matchMedia('(prefers-reduced-motion: reduce)').matches ? 'auto' : 'smooth' }); }} onShowFinal={() => change({ campaignId: '', status: '' })} onResetFilters={reset} />
        </div>
      )}
    </div>
  );
}
