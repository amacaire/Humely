"use client";

import { ASSIGNMENT_STATUS_LABEL, formatPercent, type AssignmentDetail } from '../../lib/course-learning';
import { Drawer } from '../ui/Drawer';

/** The attempt-by-attempt history behind one row: what each try scored and when. */
export function AttemptsDrawer({ row, title, subtitle, onClose }: { row: AssignmentDetail | null; title: string; subtitle: string; onClose: () => void }) {
  return (
    <Drawer open={Boolean(row)} onClose={onClose} title={title} subtitle={subtitle}>
      {row && (
        <div className="space-y-4">
          <div className="flex items-end justify-between rounded-xl border border-slate-200 dark:border-slate-800 p-4">
            <div><p className="text-xs text-slate-500 dark:text-slate-400">Statut</p><p className="text-sm font-semibold text-slate-900 dark:text-slate-100">{ASSIGNMENT_STATUS_LABEL[row.status]}</p></div>
            <div className="text-right"><p className="text-xs text-slate-500 dark:text-slate-400">Meilleure note</p><p className="text-2xl font-semibold tabular-nums text-slate-900 dark:text-slate-100">{formatPercent(row.bestScore)}</p></div>
          </div>
          {row.attempts.length === 0 ? <p className="text-sm text-slate-400 dark:text-slate-500">Aucune tentative pour le moment.</p> : (
            <ul className="divide-y divide-slate-100 dark:divide-slate-800 rounded-xl border border-slate-200 dark:border-slate-800">
              {row.attempts.map((t) => (
                <li key={t.attemptNumber} className="flex items-center justify-between gap-3 px-4 py-3">
                  <div>
                    <p className="text-sm font-medium text-slate-800 dark:text-slate-200">Tentative {t.attemptNumber}{t.completedAt ? '' : ' (en cours)'}</p>
                    <p className="text-xs text-slate-400 dark:text-slate-500">{new Date(t.completedAt ?? t.startedAt).toLocaleString('fr-FR', { dateStyle: 'short', timeStyle: 'short' })}</p>
                  </div>
                  <p className="text-sm font-semibold tabular-nums text-slate-800 dark:text-slate-200">{t.completedAt ? `${formatPercent(t.score)}${t.correctCount !== null && t.questionCount > 0 ? ` · ${t.correctCount}/${t.questionCount}` : ''}` : '—'}</p>
                </li>
              ))}
            </ul>
          )}
        </div>
      )}
    </Drawer>
  );
}
