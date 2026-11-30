"use client";

import { useT } from '../../lib/i18n';
import { dueWords, progressPercent, type LearningState, type LearningSummary } from '../../lib/employee-learning';

export const TONE: Record<LearningState, { text: string; fill: string }> = {
  OVERDUE: { text: 'text-rose-700 dark:text-rose-300', fill: 'bg-rose-500' },
  INVITE_FAILED: { text: 'text-amber-800 dark:text-amber-300', fill: 'bg-amber-500' },
  NEVER_STARTED: { text: 'text-amber-800 dark:text-amber-300', fill: 'bg-amber-500' },
  IN_PROGRESS: { text: 'text-sky-700 dark:text-sky-300', fill: 'bg-sky-500' },
  UP_TO_DATE: { text: 'text-emerald-700 dark:text-emerald-300', fill: 'bg-emerald-500' },
  NONE: { text: 'text-slate-500 dark:text-slate-400', fill: 'bg-slate-300' },
};

/**
 * A person's training situation in the list: the state in words (colour only carries urgency), then the real progress — completed out of assigned, as a
 * bar and as « 5/7 terminées ». « Aucune formation assignée » (nothing to do) is never confused with « À démarrer » (assigned, nothing started):
 * the first has no bar because there is nothing to measure, the second shows an empty one. The figures are the server's (learning-summary.ts), none is made up.
 */
export function EmployeeLearning({ learning }: { learning?: LearningSummary }) {
  const t = useT();
  if (!learning) return <span className="text-slate-300 dark:text-slate-600" aria-hidden>–</span>;
  if (learning.state === 'NONE' || learning.assigned === 0) return <span className="whitespace-nowrap text-xs text-slate-500 dark:text-slate-400">{t('Aucune formation assignée')}</span>;

  const label = {
    OVERDUE: t('{count} en retard', { count: learning.overdue > 1 ? learning.overdue : 1 }),
    INVITE_FAILED: learning.inviteFailed > 1 ? t('{count} invitations échouées', { count: learning.inviteFailed }) : t('Invitation échouée'),
    NEVER_STARTED: t('À démarrer'),
    IN_PROGRESS: t('En cours'),
    UP_TO_DATE: t('À jour'),
    NONE: '',
  }[learning.state];
  const percent = progressPercent(learning) ?? 0;
  const due = learning.nextDueAt && learning.state !== 'OVERDUE' ? t('échéance {due}', { due: dueWords(learning.nextDueAt, new Date(), t) }) : null;
  const words = t('{completed}/{assigned} {completed, plural, one {terminée} other {terminées}}', { completed: learning.completed, assigned: learning.assigned });
  const tone = TONE[learning.state];
  return (
    <div className="min-w-0" title={due ? `${words} · ${due}` : words}>
      <p className={`truncate text-[13px] font-semibold leading-tight ${tone.text}`}>{label}</p>
      <div className="mt-1.5 flex items-center gap-2">
        <span aria-hidden className="h-1.5 w-16 shrink-0 overflow-hidden rounded-full bg-slate-100 dark:bg-slate-800"><span className={`block h-full rounded-full ${tone.fill}`} style={{ width: `${percent}%` }} /></span>
        <span className="truncate text-xs tabular-nums text-slate-500 dark:text-slate-400">{words}{due ? ` · ${due}` : ''}</span>
      </div>
    </div>
  );
}
