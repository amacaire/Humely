"use client";

import { useLocale, useT } from '../../lib/i18n';
import { dueWords, learningLabel, progressWords, relativeDay, type LearningSummary, type Tone } from '../../lib/employee-learning';

/** The same tones everywhere a training situation is shown. The words always say it; the colour only carries urgency. */
export const TONE_CLASSES: Record<Tone, string> = {
  danger: 'border-rose-200 bg-rose-50 text-rose-700 dark:border-rose-500/30 dark:bg-rose-500/15 dark:text-rose-300',
  warning: 'border-amber-200 bg-amber-50 text-amber-800 dark:border-amber-500/30 dark:bg-amber-500/15 dark:text-amber-300',
  info: 'border-sky-200 bg-sky-50 text-sky-700 dark:border-sky-500/30 dark:bg-sky-500/15 dark:text-sky-300',
  success: 'border-emerald-200 bg-emerald-50 text-emerald-700 dark:border-emerald-500/30 dark:bg-emerald-500/15 dark:text-emerald-300',
  muted: 'border-slate-200 bg-slate-50 text-slate-500 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-400',
};

export function ToneChip({ tone, children, className = '' }: { tone: Tone; children: React.ReactNode; className?: string }) {
  return <span className={`inline-flex items-center whitespace-nowrap rounded-full border px-2.5 py-1 text-[11px] font-semibold ${TONE_CLASSES[tone]} ${className}`}>{children}</span>;
}

/** The "Formation" cell of the list: the situation in a few words, and one quiet line that explains it. */
export function LearningCell({ learning }: { learning?: LearningSummary }) {
  const t = useT();
  if (!learning) return <span className="text-slate-300 dark:text-slate-600">—</span>;
  const { label, tone } = learningLabel(learning, t);
  const detail = learning.state === 'NONE' ? null : learning.nextDueAt && learning.state !== 'OVERDUE' ? t('{progress} · échéance {due}', { progress: progressWords(learning, t), due: dueWords(learning.nextDueAt, new Date(), t) }) : progressWords(learning, t);
  return (
    <div className="min-w-0">
      <ToneChip tone={tone}>{label}</ToneChip>
      {detail && <p className="mt-1 truncate text-[11px] text-slate-500 dark:text-slate-400">{detail}</p>}
    </div>
  );
}

export function LastActivity({ iso }: { iso?: string | null }) {
  const t = useT();
  const locale = useLocale();
  if (!iso) return <span className="text-xs text-slate-300 dark:text-slate-600" title={t('Aucune activité de formation')}>—</span>;
  return <span className="whitespace-nowrap text-xs text-slate-600 dark:text-slate-300" title={new Date(iso).toLocaleString(locale, { dateStyle: 'long', timeStyle: 'short' })}>{relativeDay(iso, new Date(), t)}</span>;
}
