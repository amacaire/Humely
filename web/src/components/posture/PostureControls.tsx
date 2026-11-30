"use client";

import { FileDown, Loader2, RefreshCw, RotateCcw } from 'lucide-react';
import { ReportButton } from '../risk/ReportButton';
import { downloadReportPdf } from '../../lib/report-pdf';
import { useMutation } from '@tanstack/react-query';
import { useAuth } from '../../lib/auth-context';
import { useToast } from '../../lib/toast-context';
import { useT } from '../../lib/i18n';
import { POSTURE_PERIODS, type PostureKey } from '../../lib/posture';
import { formatDateIn } from '../../lib/format-locale';

const SELECT = 'h-10 min-w-0 rounded-xl border border-slate-200 bg-white px-3 text-sm text-slate-700 outline-none focus:border-violet-300 focus:ring-2 focus:ring-violet-400/20 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-300';

/**
 * The page's one period and one group: they drive every module that supports them, and the exports carry the same period and group. Exports are the product's
 * existing reports — the executive report (Human Risk, aggregate, no individual data) and the simulation results PDF — not a second report engine.
 */
export function PostureControls({ period, onPeriod, groupId, onGroup, groups, busy, updatedAt, onRefresh, hasRisk, hasSimulation, canReset, onReset }: {
  period: PostureKey; onPeriod: (p: PostureKey) => void; groupId: string | null; onGroup: (id: string | null) => void; groups: Array<{ id: string; name: string }>;
  busy: boolean; updatedAt?: number; onRefresh: () => void; hasRisk: boolean; hasSimulation: boolean; canReset: boolean; onReset: () => void;
}) {
  const t = useT();
  const toast = useToast();
  const { hasPermission } = useAuth();
  const label = (key: PostureKey) => ({ '30d': t('30 j'), '90d': t('90 j'), '180d': t('180 j'), '1y': t('1 an') })[key];
  const pdf = useMutation({
    mutationFn: () => downloadReportPdf(`period=${period}${groupId ? `&groupId=${groupId}` : ''}`),
    onSuccess: () => toast.success(t('Rapport PDF téléchargé.')),
    onError: (cause) => toast.error(cause instanceof Error ? cause.message : t('Génération du PDF impossible')),
  });
  const groupName = groups.find((g) => g.id === groupId)?.name;

  return (
    <div role="search" aria-label={t('Période et périmètre du rapport')} className="rounded-2xl border border-slate-200/80 bg-white p-4 shadow-[0_2px_10px_rgba(15,23,42,0.025)] dark:border-slate-800 dark:bg-slate-900">
      <div className="flex flex-col gap-3 lg:flex-row lg:items-center">
        <div role="group" aria-label={t('Période')} className="flex w-fit gap-0.5 rounded-xl border border-slate-200 p-0.5 dark:border-slate-700">
          {POSTURE_PERIODS.map((p) => (
            <button key={p.key} type="button" aria-pressed={period === p.key} onClick={() => onPeriod(p.key)} className={`min-h-9 rounded-lg px-3 text-xs font-semibold outline-none focus-visible:ring-2 focus-visible:ring-violet-400 ${period === p.key ? 'bg-slate-900 text-white dark:bg-violet-600' : 'text-slate-600 hover:bg-slate-50 dark:text-slate-400 dark:hover:bg-slate-800'}`}>{label(p.key)}</button>
          ))}
        </div>
        <label className="sr-only" htmlFor="posture-group">{t('Groupe')}</label>
        <select id="posture-group" value={groupId ?? ''} onChange={(e) => onGroup(e.target.value || null)} className={`${SELECT} lg:w-64`}>
          <option value="">{t('Toute l’organisation')}</option>
          {groups.map((g) => <option key={g.id} value={g.id}>{g.name}</option>)}
        </select>
        <button type="button" onClick={onRefresh} disabled={busy} title={updatedAt ? t('Données chargées à {time}', { time: formatDateIn(updatedAt, { hour: '2-digit', minute: '2-digit' }) }) : undefined} className="inline-flex min-h-10 items-center gap-1.5 rounded-xl px-3 text-sm font-semibold text-slate-600 outline-none hover:bg-slate-50 focus-visible:ring-2 focus-visible:ring-violet-400 disabled:cursor-wait dark:text-slate-300 dark:hover:bg-slate-800">
          {busy ? <Loader2 size={14} aria-hidden className="animate-spin motion-reduce:animate-none" /> : <RefreshCw size={14} aria-hidden />}{busy ? t('Actualisation…') : t('Actualiser')}
        </button>
        <span role="status" aria-live="polite" className="sr-only">{busy ? t('Actualisation des résultats…') : ''}</span>
        <div className="flex flex-wrap items-center gap-2 lg:ml-auto">
          {hasRisk && hasPermission('risk.view') && <ReportButton period={period} groupId={groupId} />}
          {hasSimulation && hasPermission('reports.export') && (
            <button type="button" onClick={() => pdf.mutate()} disabled={pdf.isPending} title={t('Les résultats détaillés des simulations de phishing, sur la même période')} className="inline-flex min-h-9 items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-3 text-xs font-semibold text-slate-700 outline-none hover:bg-slate-50 focus-visible:ring-2 focus-visible:ring-violet-400 disabled:opacity-60 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-200 dark:hover:bg-slate-800">
              {pdf.isPending ? <Loader2 size={14} aria-hidden className="animate-spin motion-reduce:animate-none" /> : <FileDown size={14} aria-hidden />}{pdf.isPending ? t('Génération…') : t('PDF des simulations')}
            </button>
          )}
        </div>
      </div>
      {(groupId || period !== '90d') && (
        <p className="mt-3 flex flex-wrap items-center gap-x-3 gap-y-1 border-t border-slate-100 pt-3 text-xs text-slate-500 dark:border-slate-800 dark:text-slate-400">
          <span>{t('Affichage :')} <span className="font-semibold text-slate-700 dark:text-slate-200">{label(period)}{groupName ? ` · ${t('groupe « {name} »', { name: groupName })}` : ''}</span></span>
          {canReset && <button type="button" onClick={onReset} className="inline-flex min-h-8 items-center gap-1.5 rounded-full px-2.5 font-semibold text-violet-700 outline-none hover:bg-violet-50 focus-visible:ring-2 focus-visible:ring-violet-500 dark:text-violet-300 dark:hover:bg-violet-500/10"><RotateCcw size={12} aria-hidden />{t('Réinitialiser')}</button>}
        </p>
      )}
    </div>
  );
}
