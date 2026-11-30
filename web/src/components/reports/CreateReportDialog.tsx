"use client";

import { Loader2 } from 'lucide-react';
import { useState } from 'react';
import { useMutation, useQueryClient } from '@tanstack/react-query';
import { apiFetch, HttpError } from '../../lib/api';
import { useT } from '../../lib/i18n';
import { useToast } from '../../lib/toast-context';
import { periodLabel, recentMonths, recentQuarters, type ReportPeriodType } from '../../lib/report-overview';
import { Modal } from '../ui/Modal';

// Finished periods only — the current month/quarter is left out (index 0): an archive is frozen, and freezing a period still under way would keep partial figures under its
// name. The server refuses it as well (report-snapshots.service.ts).
const MONTH_OPTIONS = recentMonths(13).slice(1);
const QUARTER_OPTIONS = recentQuarters(9).slice(1);

/** Generates one named, frozen report for a FINISHED calendar month or quarter. The name is automatic (report-period.ts): nothing to type. */
export function CreateReportDialog({ open, onClose }: { open: boolean; onClose: () => void }) {
  const t = useT();
  const toast = useToast();
  const queryClient = useQueryClient();
  const [periodType, setPeriodType] = useState<ReportPeriodType>('MONTH');
  const [selected, setSelected] = useState(0);
  const options = periodType === 'MONTH' ? MONTH_OPTIONS : QUARTER_OPTIONS;

  const create = useMutation({
    mutationFn: () => {
      const date = options[selected];
      return apiFetch('/reports/snapshots', { method: 'POST', body: JSON.stringify(periodType === 'MONTH' ? { periodType, year: date.getFullYear(), month: date.getMonth() + 1 } : { periodType, year: date.getFullYear(), quarter: Math.floor(date.getMonth() / 3) + 1 }) });
    },
    onSuccess: () => {
      void queryClient.invalidateQueries({ queryKey: ['report-snapshots'] });
      void queryClient.invalidateQueries({ queryKey: ['report-schedule'] });
      toast.success(t('Rapport créé.'));
      onClose();
    },
    onError: (cause) => toast.error(cause instanceof HttpError && cause.status === 409 ? t('Un rapport existe déjà pour cette période.') : cause instanceof HttpError && cause.status === 400 ? cause.message : t('Le rapport n’a pas pu être créé.')),
  });

  return (
    <Modal
      open={open}
      onClose={onClose}
      title={t('Créer un rapport')}
      description={t('Un rapport figé pour un mois ou un trimestre terminé : ses chiffres ne changeront plus, même si vous le consultez plus tard.')}
      footer={
        <>
          <button type="button" onClick={onClose} className="inline-flex min-h-11 items-center rounded-xl px-4 text-sm font-semibold text-slate-600 outline-none hover:bg-slate-100 focus-visible:ring-2 focus-visible:ring-violet-400 dark:text-slate-300 dark:hover:bg-slate-800">{t('Annuler')}</button>
          <button type="button" onClick={() => create.mutate()} disabled={create.isPending} className="inline-flex min-h-11 items-center gap-2 rounded-xl bg-slate-950 px-5 text-sm font-semibold text-white outline-none hover:bg-slate-800 focus-visible:ring-2 focus-visible:ring-violet-400 focus-visible:ring-offset-2 disabled:opacity-60 dark:bg-violet-600 dark:hover:bg-violet-500 dark:focus-visible:ring-offset-slate-900">
            {create.isPending && <Loader2 size={15} aria-hidden className="animate-spin motion-reduce:animate-none" />}{create.isPending ? t('Création…') : t('Créer le rapport')}
          </button>
        </>
      }
    >
      <div className="space-y-4">
        <div role="group" aria-label={t('Type de période')} className="flex rounded-xl border border-slate-200 p-1 dark:border-slate-700">
          {(['MONTH', 'QUARTER'] as const).map((type) => (
            <button key={type} type="button" aria-pressed={periodType === type} onClick={() => { setPeriodType(type); setSelected(0); }} className={`min-h-10 flex-1 rounded-lg text-sm font-semibold outline-none focus-visible:ring-2 focus-visible:ring-violet-400 ${periodType === type ? 'bg-slate-950 text-white dark:bg-violet-600' : 'text-slate-600 hover:bg-slate-50 dark:text-slate-300 dark:hover:bg-slate-800'}`}>{type === 'MONTH' ? t('Mois') : t('Trimestre')}</button>
          ))}
        </div>
        <div>
          <label htmlFor="report-period" className="block text-sm font-semibold text-slate-950 dark:text-slate-100">{t('Période')}</label>
          <select id="report-period" value={selected} onChange={(e) => setSelected(Number(e.target.value))} className="mt-2 h-11 w-full rounded-xl border border-slate-200 bg-white px-3 text-sm text-slate-900 outline-none focus:border-violet-400 focus:ring-4 focus:ring-violet-500/10 dark:border-slate-700 dark:bg-slate-950 dark:text-slate-100">
            {options.map((date, i) => <option key={date.toISOString()} value={i}>{periodLabel(periodType, date)}</option>)}
          </select>
          <p className="mt-2 text-[13px] leading-5 text-slate-600 dark:text-slate-400">{periodType === 'MONTH' ? t('Seuls les mois terminés sont proposés : le mois en cours pourra être archivé dès le premier jour du suivant.') : t('Seuls les trimestres terminés sont proposés : le trimestre en cours pourra être archivé dès le premier jour du suivant.')}</p>
        </div>
      </div>
    </Modal>
  );
}
