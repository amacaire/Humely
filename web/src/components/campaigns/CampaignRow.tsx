"use client";

import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { BarChart3, Copy, Eye, MoreHorizontal, Pause, Pencil, Play, Trash2, XCircle } from 'lucide-react';
import { useLocale, useT } from '../../lib/i18n';
import { DropdownMenu } from '../ui/DropdownMenu';
import { STATUS_LABEL, clickRate, contextDate, reportRate, type Campaign } from './campaign-utils';

// Light pastel chips, and their dark-mode counterpart (a light chip on a dark row reads as a highlight, not a status).
const TONE: Record<string, string> = {
  RUNNING: 'bg-blue-50 text-blue-700 border-blue-200 dark:bg-blue-500/15 dark:text-blue-300 dark:border-blue-500/30',
  QUEUED: 'bg-blue-50 text-blue-700 border-blue-200 dark:bg-blue-500/15 dark:text-blue-300 dark:border-blue-500/30',
  COMPLETED: 'bg-emerald-50 text-emerald-700 border-emerald-200 dark:bg-emerald-500/15 dark:text-emerald-300 dark:border-emerald-500/30',
  SCHEDULED: 'bg-amber-50 text-amber-700 border-amber-200 dark:bg-amber-500/15 dark:text-amber-300 dark:border-amber-500/30',
  PAUSED: 'bg-orange-50 text-orange-700 border-orange-200 dark:bg-orange-500/15 dark:text-orange-300 dark:border-orange-500/30',
  CANCELLED: 'bg-slate-100 text-slate-600 border-slate-200 dark:bg-slate-800 dark:text-slate-400 dark:border-slate-700',
  FAILED: 'bg-rose-50 text-rose-700 border-rose-200 dark:bg-rose-500/15 dark:text-rose-300 dark:border-rose-500/30',
  DRAFT: 'bg-violet-50 text-violet-700 border-violet-200 dark:bg-violet-500/15 dark:text-violet-300 dark:border-violet-500/30',
};

export function StatusBadge({ status }: { status: string }) {
  const t = useT();
  return <span className={`inline-flex items-center gap-1.5 rounded-full border px-2.5 py-1 text-[11px] font-semibold ${TONE[status] ?? TONE.DRAFT}`}><span aria-hidden className="h-1.5 w-1.5 rounded-full bg-current" />{status in STATUS_LABEL ? t(STATUS_LABEL[status as keyof typeof STATUS_LABEL]) : status}</span>;
}

function Stat({ label, count, pct, tone, withheld }: { label: string; count: number; pct: number | null; tone?: string; withheld?: boolean }) {
  const t = useT();
  if (pct === null) return <div><p className="text-[10px] font-semibold uppercase tracking-wide text-slate-500 dark:text-slate-400 lg:hidden">{label}</p><p className="text-sm text-slate-400 dark:text-slate-500" aria-label={withheld ? t('Trop peu de personnes de votre périmètre pour afficher un chiffre') : t('Pas encore d’envoi')} title={withheld ? t('Trop peu de personnes de votre périmètre pour afficher un chiffre') : undefined}>—</p></div>;
  return (
    <div>
      <p className="text-[10px] font-semibold uppercase tracking-wide text-slate-500 dark:text-slate-400 lg:hidden">{label}</p>
      <p className={`text-sm font-bold tabular-nums ${tone ?? 'text-slate-800 dark:text-slate-200'}`}>{pct} %</p>
      <p className="text-[11px] text-slate-500 dark:text-slate-400">{t('{count, plural, one {{count} personne} other {{count} personnes}}', { count })}</p>
    </div>
  );
}

export const ROW_GRID = 'lg:grid-cols-[minmax(0,2.4fr)_minmax(0,1.3fr)_0.8fr_0.9fr_0.9fr_minmax(0,1.5fr)]';

type Props = {
  campaign: Campaign;
  can: { launch: boolean; edit: boolean; delete: boolean; create: boolean };
  busy: boolean;
  onLaunch: () => void;
  onPause: () => void;
  onResume: () => void;
  onCancel: () => void;
  onDelete: () => void;
  onDuplicate: () => void;
  onEdit: () => void;
  compareMode?: boolean;
  compareSelected?: boolean;
  onToggleCompare?: () => void;
};

export function CampaignRow({ campaign: c, can, busy, onLaunch, onPause, onResume, onCancel, onDelete, onDuplicate, onEdit, compareMode = false, compareSelected = false, onToggleCompare }: Props) {
  const t = useT();
  const locale = useLocale();
  const router = useRouter();
  const started = c.metrics.sent > 0;
  const sending = c.status === 'QUEUED' || c.status === 'RUNNING';
  const progress = c.recipientCount > 0 ? Math.min(100, Math.round((c.metrics.sent / c.recipientCount) * 100)) : 0;
  const cancellable = can.edit && !['COMPLETED', 'CANCELLED', 'FAILED'].includes(c.status);

  // ONE primary action per state; everything else is in the menu.
  const primary =
    can.launch && (c.status === 'DRAFT' || c.status === 'SCHEDULED') ? { label: t('Lancer'), icon: <Play size={14} aria-hidden />, run: onLaunch, cls: 'bg-emerald-600 text-white hover:bg-emerald-500' }
    : can.edit && sending ? { label: t('Pause'), icon: <Pause size={14} aria-hidden />, run: onPause, cls: 'bg-orange-100 text-orange-800 hover:bg-orange-200' }
    : can.edit && c.status === 'PAUSED' ? { label: t('Reprendre'), icon: <Play size={14} aria-hidden />, run: onResume, cls: 'bg-emerald-600 text-white hover:bg-emerald-500' }
    : null;

  return (
    <li className={`grid gap-x-4 gap-y-3 border-b border-slate-100 dark:border-slate-800 px-5 py-4 transition last:border-b-0 hover:bg-slate-50/60 dark:hover:bg-slate-800 md:px-6 lg:items-center ${ROW_GRID}`}>
      <div className="flex min-w-0 items-start gap-3">
        {compareMode && (
          <label className="mt-0.5 flex shrink-0 items-center" title={started ? undefined : t('Lancez la campagne pour pouvoir la comparer')}>
            <span className="sr-only">{t('Sélectionner « {name} » pour la comparaison', { name: c.name })}</span>
            <input type="checkbox" disabled={!started} checked={compareSelected} onChange={onToggleCompare} className="h-4 w-4 rounded border-slate-300 dark:border-slate-700 text-violet-600 focus:ring-violet-500 disabled:cursor-not-allowed disabled:opacity-40" />
          </label>
        )}
        <div className="min-w-0">
          <Link href={`/campaigns/${c.id}`} className="block truncate text-sm font-semibold text-slate-900 dark:text-slate-100 outline-offset-2 hover:text-violet-700 focus-visible:outline-2 focus-visible:outline-violet-500">{c.name}</Link>
          <p className="mt-0.5 truncate text-[11px] text-slate-500 dark:text-slate-400">{contextDate(c, t, locale)}</p>
        </div>
      </div>

      <div className="min-w-0">
        <StatusBadge status={c.status} />
        {sending && (
          <div className="mt-2" title={t('{sent} sur {total} envoyés', { sent: c.metrics.sent, total: c.recipientCount })}>
            <div role="progressbar" aria-valuemin={0} aria-valuemax={100} aria-valuenow={progress} aria-label={t('Avancement de l’envoi')} className="h-1.5 overflow-hidden rounded-full bg-slate-100 dark:bg-slate-800"><div className="h-full rounded-full bg-blue-500 transition-all" style={{ width: `${progress}%` }} /></div>
            <p className="mt-1 text-[10px] text-slate-500 dark:text-slate-400">{t('Envoi {sent}/{total}', { sent: c.metrics.sent, total: c.recipientCount })}</p>
          </div>
        )}
      </div>

      {/* On a phone the three figures share one line; from lg they are three columns of the table (display: contents). */}
      <div className="grid grid-cols-3 gap-3 lg:contents">
        <div><p className="text-[10px] font-semibold uppercase tracking-wide text-slate-500 dark:text-slate-400 lg:hidden">{t('Destinataires')}</p><p className="text-sm font-semibold tabular-nums text-slate-800 dark:text-slate-200">{c.recipientCount}</p></div>
        <Stat label={t('Ont cliqué')} count={c.metrics.clicked} pct={c.metricsWithheld ? null : clickRate(c)} withheld={c.metricsWithheld} />
        <Stat label={t('Ont signalé')} count={c.metrics.reported} pct={c.metricsWithheld ? null : reportRate(c)} withheld={c.metricsWithheld} tone="text-emerald-700 dark:text-emerald-400" />
      </div>

      <div className="flex items-center justify-start gap-2 lg:justify-end">
        {primary ? (
          <button type="button" onClick={primary.run} disabled={busy} className={`inline-flex min-h-9 items-center gap-1.5 rounded-lg px-3 text-xs font-semibold outline-offset-2 focus-visible:outline-2 focus-visible:outline-violet-500 disabled:opacity-50 ${primary.cls}`}>{primary.icon}{primary.label}</button>
        ) : started ? (
          <Link href={`/campaigns/${c.id}/report`} className="inline-flex min-h-9 items-center gap-1.5 rounded-lg border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 px-3 text-xs font-semibold text-slate-700 dark:text-slate-300 outline-offset-2 hover:bg-slate-50 dark:hover:bg-slate-800 focus-visible:outline-2 focus-visible:outline-violet-500"><BarChart3 size={14} aria-hidden />{t('Rapport')}</Link>
        ) : null}
        <DropdownMenu
          ariaLabel={t('Actions pour {name}', { name: c.name })}
          trigger={<MoreHorizontal size={17} aria-hidden />}
          items={[
            { label: t('Voir la campagne'), icon: <Eye size={14} />, onClick: () => router.push(`/campaigns/${c.id}`) },
            ...(started ? [{ label: t('Voir le rapport'), icon: <BarChart3 size={14} />, onClick: () => router.push(`/campaigns/${c.id}/report`) }] : []),
            ...(can.edit && c.status === 'DRAFT' ? [{ label: t('Modifier'), icon: <Pencil size={14} />, onClick: onEdit, disabled: busy }] : []),
            ...(can.create ? [{ label: t('Dupliquer'), icon: <Copy size={14} />, onClick: onDuplicate, disabled: busy }] : []),
            ...(cancellable || can.delete ? (['separator'] as const) : []),
            ...(cancellable ? [{ label: t('Annuler la campagne'), icon: <XCircle size={14} />, onClick: onCancel, disabled: busy }] : []),
            ...(can.delete ? [{ label: t('Supprimer'), icon: <Trash2 size={14} />, onClick: onDelete, danger: true }] : []),
          ]}
        />
      </div>
    </li>
  );
}
