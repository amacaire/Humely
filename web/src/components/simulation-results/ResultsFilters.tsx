"use client";

import { Loader2, RefreshCw, RotateCcw, X } from 'lucide-react';
import { formatDateIn } from '../../lib/format-locale';
import { STATUS_LABELS } from '../../lib/report-overview';
import { useT } from '../../lib/i18n';
import { activeFilters } from '../../lib/simulation-results';

export type Period = '7d' | '30d' | '90d';
export type FilterState = { period: Period; status: string; groupId: string; campaignId: string };
type Option = { id: string; name: string };

const SELECT = 'h-10 min-w-0 rounded-xl border border-slate-200 bg-white px-3 text-sm text-slate-700 outline-none focus:border-violet-300 focus:ring-2 focus:ring-violet-400/20 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-300';

/**
 * Period, status, group and campaign. Every filter in force is repeated as a removable chip, so the scope of the figures is never implicit; the period is
 * named in full. `busy` is the quiet « refreshing » state while new figures load — the previous ones stay on screen, dimmed by the page.
 */
export function ResultsFilters({ value, onChange, onReset, groups, campaigns, busy, updatedAt, onRefresh }: { value: FilterState; onChange: (next: Partial<FilterState>) => void; onReset: () => void; groups: Option[]; campaigns: Option[]; busy: boolean; updatedAt?: number; onRefresh: () => void }) {
  const t = useT();
  const PERIODS: Array<[Period, string, string]> = [['7d', t('7 j'), t('7 derniers jours')], ['30d', t('30 j'), t('30 derniers jours')], ['90d', t('90 j'), t('90 derniers jours')]];
  const chips = activeFilters(value);
  const nameOf = (id: 'status' | 'group' | 'campaign', v: string) => id === 'status' ? (STATUS_LABELS[v] ? t(STATUS_LABELS[v]) : v) : id === 'group' ? (groups.find((g) => g.id === v)?.name ?? v) : (campaigns.find((c) => c.id === v)?.name ?? v);
  const LABEL = { status: t('Statut'), group: t('Groupe'), campaign: t('Campagne') };
  const clear = (id: 'status' | 'group' | 'campaign') => onChange(id === 'status' ? { status: '' } : id === 'group' ? { groupId: '' } : { campaignId: '' });
  const hasFilters = chips.length > 0 || value.period !== '30d';

  return (
    <div role="search" aria-label={t('Filtrer les résultats')} className="rounded-2xl border border-slate-200/80 bg-white p-4 shadow-[0_2px_10px_rgba(15,23,42,0.025)] dark:border-slate-800 dark:bg-slate-900">
      <div className="flex flex-col gap-2 lg:flex-row lg:items-center">
        <div role="group" aria-label={t('Période')} className="flex w-fit gap-0.5 rounded-xl border border-slate-200 p-0.5 dark:border-slate-700">
          {PERIODS.map(([p, label, full]) => (
            <button key={p} type="button" aria-pressed={value.period === p} aria-label={full} title={full} onClick={() => onChange({ period: p })} className={`min-h-9 rounded-lg px-3 text-xs font-semibold outline-none focus-visible:ring-2 focus-visible:ring-violet-400 ${value.period === p ? 'bg-slate-900 text-white dark:bg-violet-600' : 'text-slate-600 hover:bg-slate-50 dark:text-slate-400 dark:hover:bg-slate-800'}`}>{label}</button>
          ))}
        </div>
        <div className="grid min-w-0 flex-1 grid-cols-2 gap-2 lg:flex">
          <label className="sr-only" htmlFor="results-status">{t('Statut des campagnes')}</label>
          <select id="results-status" value={value.status} onChange={(e) => onChange({ status: e.target.value })} className={SELECT}>
            <option value="">{t('Tous les statuts')}</option>
            {Object.entries(STATUS_LABELS).map(([v, label]) => <option key={v} value={v}>{t(label)}</option>)}
          </select>
          <label className="sr-only" htmlFor="results-group">{t('Groupe')}</label>
          <select id="results-group" value={value.groupId} onChange={(e) => onChange({ groupId: e.target.value })} className={SELECT}>
            <option value="">{t('Tous les groupes')}</option>
            {groups.map((g) => <option key={g.id} value={g.id}>{g.name}</option>)}
          </select>
          <label className="sr-only" htmlFor="results-campaign">{t('Campagne')}</label>
          <select id="results-campaign" value={value.campaignId} onChange={(e) => onChange({ campaignId: e.target.value })} className={`${SELECT} col-span-2 lg:min-w-0 lg:flex-1`}>
            <option value="">{t('Toutes les campagnes de la période')}</option>
            {campaigns.map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}
          </select>
        </div>
        <div className="flex h-10 shrink-0 items-center">
          <span role="status" aria-live="polite" className="sr-only">{busy ? t('Actualisation des résultats…') : ''}</span>
          <button type="button" onClick={onRefresh} disabled={busy} title={updatedAt ? t('Données chargées à {time}', { time: formatDateIn(updatedAt, { hour: '2-digit', minute: '2-digit' }) }) : undefined} className="inline-flex min-h-10 items-center gap-1.5 rounded-xl px-3 text-sm font-semibold text-slate-600 outline-none hover:bg-slate-50 focus-visible:ring-2 focus-visible:ring-violet-400 disabled:cursor-wait dark:text-slate-300 dark:hover:bg-slate-800">
            {busy ? <Loader2 size={14} aria-hidden className="animate-spin motion-reduce:animate-none" /> : <RefreshCw size={14} aria-hidden />}{busy ? t('Actualisation…') : t('Actualiser')}
          </button>
        </div>
      </div>
      {(chips.length > 0 || hasFilters) && (
        <ul aria-label={t('Filtres actifs')} className="mt-3 flex flex-wrap items-center gap-2 border-t border-slate-100 pt-3 dark:border-slate-800">
          <li className="text-xs text-slate-500 dark:text-slate-400">{t('Affichage :')} <span className="font-semibold text-slate-700 dark:text-slate-200">{PERIODS.find(([p]) => p === value.period)?.[2]}</span></li>
          {chips.map((c) => (
            <li key={c.id}>
              <button type="button" onClick={() => clear(c.id)} aria-label={t('Retirer le filtre {filter} : {value}', { filter: LABEL[c.id].toLowerCase(), value: nameOf(c.id, c.value) })} className="inline-flex min-h-8 max-w-full items-center gap-1.5 rounded-full bg-violet-50 pl-3 pr-2 text-xs font-semibold text-violet-800 outline-none hover:bg-violet-100 focus-visible:ring-2 focus-visible:ring-violet-500 dark:bg-violet-500/15 dark:text-violet-200 dark:hover:bg-violet-500/25">
                <span className="truncate">{LABEL[c.id]} : {nameOf(c.id, c.value)}</span><X size={13} aria-hidden className="shrink-0" />
              </button>
            </li>
          ))}
          {hasFilters && <li><button type="button" onClick={onReset} className="inline-flex min-h-8 items-center gap-1.5 rounded-full px-2.5 text-xs font-semibold text-violet-700 outline-none hover:bg-violet-50 focus-visible:ring-2 focus-visible:ring-violet-500 dark:text-violet-300 dark:hover:bg-violet-500/10"><RotateCcw size={12} aria-hidden />{t('Réinitialiser')}</button></li>}
        </ul>
      )}
    </div>
  );
}
