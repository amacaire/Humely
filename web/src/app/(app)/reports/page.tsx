"use client";

import { useMemo, useState } from 'react';
import { useMutation, useQuery } from '@tanstack/react-query';
import { Download, Hourglass, RotateCcw } from 'lucide-react';
import { apiFetch } from '../../../lib/api';
import { downloadReportPdf } from '../../../lib/report-pdf';
import { useAuth } from '../../../lib/auth-context';
import { useToast } from '../../../lib/toast-context';
import { ReportOverviewView } from '../../../components/analytics/ReportOverviewView';
import { STATUS_LABELS, type ReportOverview } from '../../../lib/report-overview';
import { pendingSummary } from '../../../components/dashboard/dashboard-utils';

type Period = '7d' | '30d' | '90d';
type CampaignOption = { id: string; name: string; status: string };
type GroupOption = { id: string; name: string };

export default function ReportsPage() {
  const { hasPermission } = useAuth();
  const toast = useToast();
  const canExport = hasPermission('reports.export');

  const [period, setPeriod] = useState<Period>('30d');
  const [status, setStatus] = useState('');
  const [groupId, setGroupId] = useState('');
  const [campaignId, setCampaignId] = useState('');

  const { data: campaignOptions = [] } = useQuery<CampaignOption[]>({ queryKey: ['campaigns'], queryFn: () => apiFetch('/campaigns') });
  const { data: groupOptions = [] } = useQuery<GroupOption[]>({ queryKey: ['groups'], queryFn: () => apiFetch('/groups') });

  const query = useMemo(() => {
    const params = new URLSearchParams({ period });
    if (status) params.set('status', status);
    if (groupId) params.set('groupId', groupId);
    if (campaignId) params.set('campaignIds', campaignId);
    return params.toString();
  }, [period, status, groupId, campaignId]);

  const { data: overview, isLoading, isError } = useQuery<ReportOverview>({
    queryKey: ['reports-overview', query],
    queryFn: () => apiFetch(`/reports/overview?${query}`),
  });

  const hasFilters = status !== '' || groupId !== '' || campaignId !== '' || period !== '30d';
  const resetFilters = () => { setPeriod('30d'); setStatus(''); setGroupId(''); setCampaignId(''); };

  const downloadPdf = useMutation({
    mutationFn: () => downloadReportPdf(query),
    onSuccess: () => toast.success('Rapport PDF téléchargé.'),
    onError: (cause) => toast.error(cause instanceof Error ? cause.message : 'Génération du PDF impossible'),
  });

  const select = 'h-10 min-w-0 rounded-xl border border-slate-200 bg-white px-3 text-sm text-slate-700 outline-none focus:border-violet-300 focus:ring-2 focus:ring-violet-400/20 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-300';
  const PERIODS: Array<[Period, string, string]> = [['7d', '7 j', '7 derniers jours'], ['30d', '30 j', '30 derniers jours'], ['90d', '90 j', '90 derniers jours']];

  return (
    <div className="space-y-5">
      <header className="flex flex-wrap items-end justify-between gap-4">
        <div className="min-w-0">
          <h2 className="text-3xl font-bold tracking-tight text-slate-950 dark:text-slate-100">Résultats de simulation</h2>
          <p className="mt-1.5 max-w-2xl text-sm leading-6 text-slate-500 dark:text-slate-400">Ce que vos campagnes de phishing simulé ont mesuré : ouvertures, clics, saisies d’identifiants et signalements, sur la période et le périmètre choisis.</p>
        </div>
        {canExport && (
          <button type="button" onClick={() => downloadPdf.mutate()} disabled={downloadPdf.isPending || !overview?.hasData} title={!overview?.hasData ? 'Aucune donnée à exporter pour ces filtres' : 'Le PDF reprend exactement la période et les filtres affichés'} className="inline-flex min-h-11 items-center gap-2 rounded-xl bg-slate-950 px-4 text-sm font-semibold text-white shadow-lg shadow-slate-900/10 hover:bg-slate-800 disabled:cursor-not-allowed disabled:opacity-50 dark:bg-violet-600 dark:shadow-violet-950/40 dark:hover:bg-violet-500">
            <Download size={16} aria-hidden />{downloadPdf.isPending ? 'Génération du PDF…' : 'Télécharger en PDF'}
          </button>
        )}
      </header>

      <div role="search" aria-label="Filtrer les résultats" className="flex flex-col gap-2 rounded-2xl border border-slate-200/80 bg-white p-4 shadow-[0_2px_10px_rgba(15,23,42,0.025)] lg:flex-row lg:items-center dark:border-slate-800 dark:bg-slate-900">
        <div role="group" aria-label="Période" className="flex w-fit gap-0.5 rounded-xl border border-slate-200 p-0.5 dark:border-slate-700">
          {PERIODS.map(([p, label, full]) => (
            <button key={p} type="button" aria-pressed={period === p} aria-label={full} title={full} onClick={() => setPeriod(p)} className={`min-h-9 rounded-lg px-3 text-xs font-semibold outline-none focus-visible:ring-2 focus-visible:ring-violet-400 ${period === p ? 'bg-slate-900 text-white dark:bg-violet-600' : 'text-slate-600 hover:bg-slate-50 dark:text-slate-400 dark:hover:bg-slate-800'}`}>{label}</button>
          ))}
        </div>
        <div className="grid min-w-0 flex-1 grid-cols-2 gap-2 lg:flex">
          <label className="sr-only" htmlFor="report-status">Statut des campagnes</label>
          <select id="report-status" value={status} onChange={(e) => setStatus(e.target.value)} className={select}>
            <option value="">Tous les statuts</option>
            {Object.entries(STATUS_LABELS).map(([value, label]) => <option key={value} value={value}>{label}</option>)}
          </select>
          <label className="sr-only" htmlFor="report-group">Groupe</label>
          <select id="report-group" value={groupId} onChange={(e) => setGroupId(e.target.value)} className={select}>
            <option value="">Tous les groupes</option>
            {groupOptions.map((g) => <option key={g.id} value={g.id}>{g.name}</option>)}
          </select>
          <label className="sr-only" htmlFor="report-campaign">Campagne</label>
          <select id="report-campaign" value={campaignId} onChange={(e) => setCampaignId(e.target.value)} className={`${select} col-span-2 lg:min-w-0 lg:flex-1`}>
            <option value="">Toutes les campagnes de la période</option>
            {campaignOptions.map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}
          </select>
        </div>
        {hasFilters && (
          <button type="button" onClick={resetFilters} className="inline-flex min-h-10 shrink-0 items-center justify-center gap-1.5 rounded-xl px-3 text-sm font-semibold text-violet-700 hover:bg-violet-50 dark:text-violet-300 dark:hover:bg-violet-500/10"><RotateCcw size={13} aria-hidden />Réinitialiser</button>
        )}
      </div>

      {isLoading && <div role="status" aria-label="Chargement des résultats" className="space-y-4"><div className="h-28 animate-pulse rounded-2xl bg-slate-100 motion-reduce:animate-none dark:bg-slate-800" /><div className="h-72 animate-pulse rounded-2xl bg-slate-100 motion-reduce:animate-none dark:bg-slate-800" /></div>}
      {isError && <div role="alert" className="rounded-2xl border border-rose-200 bg-rose-50 p-6 text-sm text-rose-700 dark:border-rose-500/30 dark:bg-rose-500/10 dark:text-rose-300">Impossible de charger les résultats. Rechargez la page ; si le problème persiste, contactez le support.</div>}
      {/* Without a filter, figures cover the campaigns with final results only (same rule as the dashboard): the others are named. */}
      {overview?.measurement?.mode === 'final' && overview.measurement.pending.length > 0 && (
        <div role="note" className="flex items-start gap-2.5 rounded-2xl border border-slate-200 bg-white px-5 py-4 text-sm text-slate-600 dark:border-slate-800 dark:bg-slate-900 dark:text-slate-300">
          <Hourglass size={16} aria-hidden className="mt-0.5 shrink-0 text-slate-400" />
          <p>
            {pendingSummary(overview.measurement.pending)} Leurs chiffres rejoignent ce rapport {overview.measurement.observationDays} jours après leur dernier envoi.{' '}
            <span className="text-slate-500 dark:text-slate-400">Pour voir leurs résultats provisoires, choisissez la campagne dans le filtre.</span>
          </p>
        </div>
      )}
      {overview && <ReportOverviewView overview={overview} />}
    </div>
  );
}
