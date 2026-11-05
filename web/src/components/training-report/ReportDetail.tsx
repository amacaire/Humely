"use client";

import { ArrowLeft, Download, Send } from 'lucide-react';
import Link from 'next/link';
import { useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import { apiFetch, HttpError } from '../../lib/api';
import { useAuth } from '../../lib/auth-context';
import { downloadCsv, formatPercent, participation, type CourseDetail, type UserDetail } from '../../lib/course-learning';
import { friendlyError, relativeDate } from '../../lib/training';
import { useToast } from '../../lib/toast-context';
import { AccessDenied } from '../training/AccessDenied';
import { AssignCourseModal } from '../training/AssignCourseModal';
import { AttemptsDrawer } from './AttemptsDrawer';
import { ParticipationDonut } from './ParticipationDonut';
import { QuestionDifficultyReport } from './QuestionDifficultyReport';
import { ResultsTable } from './ResultsTable';
import { ScoreHistogram } from './ScoreHistogram';
import type { AssignmentDetail } from '../../lib/course-learning';

const card = 'rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-6';

/** One page for both drill-downs of the report: a person (their courses) or a course (its people). Two charts, then the table. */
export function ReportDetail({ kind, id }: { kind: 'user' | 'course'; id: string }) {
  const { hasPermission } = useAuth();
  const toast = useToast();
  const allowed = hasPermission('training.view');
  const path = `/training-reports/${kind === 'user' ? 'users' : 'courses'}/${id}`;
  const { data, isLoading, error, refetch } = useQuery<UserDetail | CourseDetail>({ queryKey: ['training-reports', 'detail', kind, id], queryFn: () => apiFetch(path), enabled: allowed, retry: (count, cause) => !(cause instanceof HttpError && cause.status < 500) && count < 1 });
  const [opened, setOpened] = useState<AssignmentDetail | null>(null);
  const [downloading, setDownloading] = useState(false);
  const [assignOpen, setAssignOpen] = useState(false);

  const back = <Link href="/formations/reports" className="inline-flex items-center gap-2 text-xs font-semibold text-slate-500 dark:text-slate-400 hover:text-slate-800 dark:hover:text-slate-200"><ArrowLeft size={14} aria-hidden />Retour au rapport de formation</Link>;
  if (!allowed) return <AccessDenied />;
  if (isLoading) return <div role="status" aria-label="Chargement" className="space-y-4">{back}<div className="h-8 w-64 animate-pulse rounded bg-slate-100 dark:bg-slate-800 motion-reduce:animate-none" /><div className="grid gap-4 lg:grid-cols-3"><div className="h-80 animate-pulse rounded-2xl bg-slate-100 dark:bg-slate-800 motion-reduce:animate-none lg:col-span-2" /><div className="h-80 animate-pulse rounded-2xl bg-slate-100 dark:bg-slate-800 motion-reduce:animate-none" /></div></div>;
  if (error || !data) {
    const notFound = error instanceof HttpError && (error.status === 404 || error.status === 400);
    return (
      <div className="space-y-4">{back}
        <div role="alert" className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-10 text-center">
          <h2 className="text-base font-bold text-slate-900 dark:text-slate-100">{notFound ? (kind === 'user' ? 'Personne introuvable' : 'Cours introuvable') : 'Impossible d’afficher ce rapport'}</h2>
          <p className="mt-1 text-sm text-slate-500 dark:text-slate-400">{friendlyError(error)}</p>
          {!notFound && <button type="button" onClick={() => void refetch()} className="mt-3 text-xs font-semibold text-violet-600 hover:underline">Réessayer</button>}
        </div>
      </div>
    );
  }

  const isUser = kind === 'user';
  const rows = isUser ? (data as UserDetail).courses : (data as CourseDetail).people;
  const title = isUser ? (data as UserDetail).name : (data as CourseDetail).title;
  const summary = data.summary;
  const scores = rows.filter((r) => r.status === 'COMPLETED' && r.bestScore !== null).map((r) => r.bestScore as number);
  const unit = isUser ? { one: 'cours', many: 'cours' } : { one: 'personne', many: 'personnes' };
  const sentence = [
    `${summary.assigned} ${isUser ? `cours assigné${summary.assigned > 1 ? 's' : ''}` : `personne${summary.assigned > 1 ? 's' : ''} assignée${summary.assigned > 1 ? 's' : ''}`}`,
    `${summary.completedCount} terminé${summary.completedCount > 1 ? 's' : ''}`,
    `note moyenne ${formatPercent(summary.avgScore)}`,
    summary.lastActivityAt ? `dernière activité ${relativeDate(summary.lastActivityAt)}` : 'aucune activité',
  ].join(' · ');

  const download = async () => {
    setDownloading(true);
    try { await downloadCsv(`${path}/export.csv`, `rapport-formation-${isUser ? 'utilisateur' : 'cours'}.csv`); } catch (cause) { toast.error(cause instanceof Error ? cause.message : 'Le fichier n’a pas pu être généré.'); } finally { setDownloading(false); }
  };

  return (
    <div className="space-y-6">
      <header className="space-y-2">
        {back}
        <div className="flex flex-wrap items-center justify-between gap-3">
          <h2 className="text-2xl font-bold tracking-tight text-slate-950 dark:text-slate-100">{title}</h2>
          {hasPermission('training.edit') && <button type="button" onClick={() => setAssignOpen(true)} className="inline-flex min-h-10 items-center gap-2 rounded-lg border border-violet-200 bg-white dark:bg-slate-900 px-4 text-[13px] font-semibold text-violet-700 hover:bg-violet-50"><Send size={15} aria-hidden />{isUser ? 'Assigner un cours à cette personne' : 'Assigner ce cours'}</button>}
        </div>
        <p className="text-sm text-slate-500 dark:text-slate-400">{isUser && (data as UserDetail).email ? `${(data as UserDetail).email} · ` : ''}{sentence}</p>
      </header>

      <div className="grid gap-4 lg:grid-cols-[minmax(0,2fr)_minmax(0,1fr)]">
        <section className={card} aria-labelledby="chart-scores">
          <h3 id="chart-scores" className="mb-3 text-sm font-semibold text-slate-800 dark:text-slate-200">{isUser ? 'Nombre de cours terminés vs Score' : 'Nombre de personnes ayant terminé vs Score'}</h3>
          <ScoreHistogram scores={scores} yTitle={isUser ? 'Nombre de cours terminés' : 'Nombre de personnes'} unit={unit} />
        </section>
        <section className={card} aria-labelledby="chart-participation">
          <h3 id="chart-participation" className="mb-3 text-sm font-semibold text-slate-800 dark:text-slate-200">{isUser ? 'Participation aux cours' : 'Participation au cours'}</h3>
          <ParticipationDonut data={participation(rows)} unit={unit} />
        </section>
      </div>

      {!isUser && <QuestionDifficultyReport trainingId={id} />}

      <section aria-labelledby="table-title" className="space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <h3 id="table-title" className="text-sm font-semibold text-slate-800 dark:text-slate-200">{isUser ? 'Cours' : 'Personnes'}</h3>
          <button type="button" onClick={() => void download()} disabled={downloading || rows.length === 0} className="inline-flex min-h-10 items-center gap-2 rounded-lg bg-violet-600 px-4 text-[13px] font-semibold text-white outline-none hover:bg-violet-700 focus-visible:ring-2 focus-visible:ring-violet-400 focus-visible:ring-offset-2 disabled:opacity-50"><Download size={15} aria-hidden />{downloading ? 'Préparation…' : 'Télécharger la feuille de calcul'}</button>
        </div>
        <ResultsTable mode={kind} rows={rows} onView={setOpened} />
      </section>

      {hasPermission('training.edit') && (isUser
        ? <AssignCourseModal open={assignOpen} onClose={() => setAssignOpen(false)} initialPeople={[{ id, firstName: title, lastName: '', email: (data as UserDetail).email }]} />
        : <AssignCourseModal open={assignOpen} onClose={() => setAssignOpen(false)} trainingId={id} title={title} />)}
      <AttemptsDrawer row={opened} title={opened ? (isUser ? opened.trainingTitle : opened.employeeName) : ''} subtitle={isUser ? title : `Résultats de ${title}`} onClose={() => setOpened(null)} />
    </div>
  );
}
