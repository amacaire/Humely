"use client";

import { useQuery } from '@tanstack/react-query';
import { apiFetch } from '../../lib/api';
import type { CourseQuestionStats } from '../../lib/course-learning';

const KIND_LABEL: Record<string, string> = { SINGLE: 'Choix unique', MULTIPLE: 'Choix multiple', TRUE_FALSE: 'Vrai / Faux' };

function barColor(percent: number) {
  if (percent < 50) return 'bg-rose-500';
  if (percent < 80) return 'bg-amber-500';
  return 'bg-emerald-500';
}
function textColor(percent: number) {
  if (percent < 50) return 'text-rose-600';
  if (percent < 80) return 'text-amber-600';
  return 'text-emerald-600';
}

/**
 * What a completion/score report can never show: WHICH question actually trips people up. The `answers` recorded on every
 * attempt already carry a per-question correct/incorrect flag (see api/src/training/course-report.ts questionStats) — this
 * was being collected and thrown away until now. Hardest question first: this is a "what to fix in the course" list, not a
 * leaderboard, so the reader should land on the thing most worth reinforcing without having to scan for it.
 */
export function QuestionDifficultyReport({ trainingId }: { trainingId: string }) {
  const { data, isLoading } = useQuery<CourseQuestionStats>({ queryKey: ['training-reports', 'detail', 'course', trainingId, 'questions'], queryFn: () => apiFetch(`/training-reports/courses/${trainingId}/questions`) });

  if (isLoading) return <div role="status" aria-label="Chargement" className="h-40 animate-pulse rounded-2xl bg-slate-100 dark:bg-slate-800 motion-reduce:animate-none" />;
  const questions = data?.questions ?? [];
  if (questions.length === 0) return null; // Nothing answered yet, or the course has no question — no point showing an empty chart.

  return (
    <section aria-labelledby="question-stats-title" className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-6">
      <h3 id="question-stats-title" className="text-sm font-semibold text-slate-800 dark:text-slate-200">Questions les plus ratées</h3>
      <p className="mt-1 text-xs text-slate-500 dark:text-slate-400">Taux de bonne réponse, toutes tentatives terminées confondues. Les questions en tête sont celles à renforcer en priorité dans le contenu du cours.</p>
      <ul className="mt-4 space-y-3">
        {questions.map((q) => (
          <li key={q.questionId} className="space-y-1.5">
            <div className="flex flex-wrap items-start justify-between gap-x-4 gap-y-0.5">
              <p className="min-w-0 flex-1 text-sm font-medium text-slate-800 dark:text-slate-200">{q.prompt || <span className="italic text-slate-400 dark:text-slate-500">(Question sans intitulé)</span>}</p>
              <span className={`shrink-0 text-sm font-bold tabular-nums ${textColor(q.correctPercent)}`}>{q.correctPercent}%</span>
            </div>
            <div className="flex items-center gap-2.5">
              <div className="h-1.5 flex-1 overflow-hidden rounded-full bg-slate-100 dark:bg-slate-800"><div className={`h-full rounded-full ${barColor(q.correctPercent)}`} style={{ width: `${q.correctPercent}%` }} /></div>
              <span className="shrink-0 text-[11px] text-slate-400 dark:text-slate-500">{KIND_LABEL[q.kind] ?? q.kind} · {q.correct}/{q.answered} bonnes réponses</span>
            </div>
          </li>
        ))}
      </ul>
    </section>
  );
}
