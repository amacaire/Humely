"use client";

import { useState } from 'react';
import { useMutation, useQueryClient } from '@tanstack/react-query';
import { apiFetch, HttpError } from '../../lib/api';
import { useToast } from '../../lib/toast-context';
import { periodLabel, recentMonths, recentQuarters, type ReportPeriodType } from '../../lib/report-overview';
import { Modal } from '../ui/Modal';

// Finished periods only — the current month/quarter is left out (index 0): an archive is frozen, and freezing a period still
// under way would keep partial figures under its name. The server refuses it as well (report-snapshots.service.ts).
const MONTH_OPTIONS = recentMonths(13).slice(1);
const QUARTER_OPTIONS = recentQuarters(9).slice(1);

/** Generates one named, frozen report for a FINISHED calendar month or quarter the person picks. The name is entirely
 * automatic (see report-period.ts): nothing to type. */
export function CreateReportModal({ open, onClose }: { open: boolean; onClose: () => void }) {
  const toast = useToast();
  const queryClient = useQueryClient();
  const [periodType, setPeriodType] = useState<ReportPeriodType>('MONTH');
  const options = periodType === 'MONTH' ? MONTH_OPTIONS : QUARTER_OPTIONS;
  const [selected, setSelected] = useState(0);

  const create = useMutation({
    mutationFn: () => {
      const date = options[selected];
      const body = periodType === 'MONTH'
        ? { periodType, year: date.getFullYear(), month: date.getMonth() + 1 }
        : { periodType, year: date.getFullYear(), quarter: Math.floor(date.getMonth() / 3) + 1 };
      return apiFetch('/reports/snapshots', { method: 'POST', body: JSON.stringify(body) });
    },
    onSuccess: () => {
      void queryClient.invalidateQueries({ queryKey: ['report-snapshots'] });
      toast.success('Rapport créé.');
      onClose();
    },
    onError: (cause) => toast.error(cause instanceof HttpError && cause.status === 409 ? 'Un rapport existe déjà pour cette période.' : cause instanceof HttpError && cause.status === 400 ? cause.message : 'Le rapport n’a pas pu être créé.'),
  });

  return (
    <Modal
      open={open}
      onClose={onClose}
      title="Créer un rapport"
      description="Un rapport figé pour un mois ou un trimestre passé — les chiffres ne changeront plus, même si vous le regardez plus tard."
      footer={
        <>
          <button type="button" onClick={onClose} className="min-h-10 rounded-xl border border-slate-200 dark:border-slate-800 px-4 text-sm font-semibold text-slate-700 dark:text-slate-300 hover:bg-slate-50 dark:hover:bg-slate-800">Annuler</button>
          <button type="button" onClick={() => create.mutate()} disabled={create.isPending} className="min-h-10 rounded-xl bg-slate-950 px-4 text-sm font-semibold text-white hover:bg-slate-800 disabled:opacity-50">{create.isPending ? 'Création…' : 'Créer le rapport'}</button>
        </>
      }
    >
      <div className="space-y-4">
        <div role="group" aria-label="Type de période" className="flex rounded-lg border border-slate-200 dark:border-slate-800 p-1">
          {(['MONTH', 'QUARTER'] as const).map((t) => (
            <button key={t} type="button" aria-pressed={periodType === t} onClick={() => { setPeriodType(t); setSelected(0); }} className={`min-h-9 flex-1 rounded-md text-sm font-semibold ${periodType === t ? 'bg-slate-950 text-white' : 'text-slate-600 dark:text-slate-400 hover:bg-slate-50 dark:hover:bg-slate-800'}`}>
              {t === 'MONTH' ? 'Mois' : 'Trimestre'}
            </button>
          ))}
        </div>
        <label className="block">
          <span className="mb-1.5 block text-xs font-semibold text-slate-600 dark:text-slate-400">Période</span>
          <select value={selected} onChange={(e) => setSelected(Number(e.target.value))} className="h-11 w-full rounded-lg border border-slate-200 dark:border-slate-800 px-3 text-sm">
            {options.map((date, i) => <option key={date.toISOString()} value={i}>{periodLabel(periodType, date)}</option>)}
          </select>
          <span className="mt-1.5 block text-xs text-slate-400 dark:text-slate-500">Seules les périodes terminées sont proposées : le {periodType === 'MONTH' ? 'mois' : 'trimestre'} en cours pourra être archivé dès le premier jour du suivant.</span>
        </label>
      </div>
    </Modal>
  );
}
