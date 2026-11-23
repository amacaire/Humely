"use client";

import { Send } from 'lucide-react';
import { useRef, useState, type KeyboardEvent } from 'react';
import { useQuery } from '@tanstack/react-query';
import { apiFetch } from '../../../../lib/api';
import { useAuth } from '../../../../lib/auth-context';
import type { OverviewReport, ReportLine } from '../../../../lib/course-learning';
import { staleCounts } from '../../../../lib/training-report-model';
import { AccessDenied } from '../../../../components/training/AccessDenied';
import { AssignCourseModal } from '../../../../components/training/AssignCourseModal';
import { FollowUpList } from '../../../../components/training-report/FollowUpList';
import { ReportOverview } from '../../../../components/training-report/ReportOverview';
import { ReportTable, type ReportTab } from '../../../../components/training-report/ReportTable';
import { ScoreHistogram } from '../../../../components/training-report/ScoreHistogram';
import { ThemeBreakdown } from '../../../../components/training-report/ThemeBreakdown';
import { TrendPanel } from '../../../../components/training-report/TrendPanel';
import { TrainingImpactPanel } from '../../../../components/training-report/TrainingImpactPanel';
import { SectionHead, surface } from '../../../../components/training-report/report-parts';
import { useFollowUps } from '../../../../components/training-report/use-follow-ups';

const TABS: Array<{ value: ReportTab; label: string }> = [{ value: 'users', label: 'Par personne' }, { value: 'courses', label: 'Par cours' }];

/**
 * The training report, read in three passes: where the organisation stands and who to follow up (what to do now), the results by person or by course (to look something up),
 * then the analysis — themes, how the scores spread, whether training changes behaviour (to understand). Every figure is the API's own aggregation; the page only lays it out.
 */
export default function TrainingReportsPage() {
  const { hasPermission } = useAuth();
  const [tab, setTab] = useState<ReportTab>('users');
  const [assignOpen, setAssignOpen] = useState(false);
  const tabRefs = useRef<Array<HTMLButtonElement | null>>([]);
  const canAssign = hasPermission('training.edit');
  const allowed = hasPermission('training.view');
  const { data: lines, isLoading, error, refetch } = useQuery<ReportLine[]>({ queryKey: ['training-reports', tab], queryFn: () => apiFetch(`/training-reports/${tab}`), enabled: allowed });
  const overviewQuery = useQuery<OverviewReport>({ queryKey: ['training-reports', 'overview'], queryFn: () => apiFetch('/training-reports/overview'), enabled: allowed });
  const followUps = useFollowUps(allowed);
  const overview = overviewQuery.data;

  if (!allowed) return <AccessDenied />;

  const nothingAssigned = overview?.totals.assigned === 0;
  const moveTab = (event: KeyboardEvent, index: number) => {
    const next = event.key === 'ArrowRight' ? (index + 1) % TABS.length : event.key === 'ArrowLeft' ? (index + TABS.length - 1) % TABS.length : null;
    if (next === null) return;
    event.preventDefault();
    setTab(TABS[next].value);
    tabRefs.current[next]?.focus();
  };

  return (
    <div className="space-y-10">
      <header className="flex flex-wrap items-end justify-between gap-x-6 gap-y-4">
        <div className="min-w-0">
          <h2 className="text-3xl font-semibold tracking-tight text-slate-950 dark:text-slate-50">Rapport de formation</h2>
          <p className="mt-2 max-w-2xl text-[15px] leading-6 text-slate-600 dark:text-slate-400">Où en sont vos équipes sur les cours qui leur sont assignés : qui a terminé, qui n’a pas commencé, avec quelle note.</p>
        </div>
        {canAssign && <button type="button" onClick={() => setAssignOpen(true)} className="inline-flex min-h-11 items-center gap-2 rounded-xl bg-violet-600 px-5 text-sm font-semibold text-white outline-none transition-colors hover:bg-violet-700 focus-visible:ring-2 focus-visible:ring-violet-400 focus-visible:ring-offset-2 motion-reduce:transition-none dark:focus-visible:ring-offset-slate-950"><Send size={15} aria-hidden />Assigner un cours</button>}
      </header>

      <div className="space-y-6">
        {overviewQuery.isLoading && <div role="status" aria-label="Chargement de la vue d’ensemble" className="h-44 animate-pulse rounded-2xl bg-slate-100 motion-reduce:animate-none dark:bg-slate-800" />}
        {overviewQuery.isError && <p role="alert" className="rounded-2xl border border-rose-200 bg-rose-50 px-4 py-3 text-sm text-rose-800 dark:border-rose-500/30 dark:bg-rose-500/10 dark:text-rose-300">La vue d’ensemble n’a pas pu se charger. <button type="button" onClick={() => void overviewQuery.refetch()} className="font-semibold underline">Réessayer</button></p>}
        {overview && !nothingAssigned && <ReportOverview overview={overview} followUps={followUps.overview} />}
        {nothingAssigned && (
          <div className={`${surface} flex flex-wrap items-center justify-between gap-4 p-6`}>
            <div className="min-w-0">
              <p className="text-[15px] font-semibold text-slate-950 dark:text-slate-50">Aucun cours assigné pour l’instant</p>
              <p className="mt-1 text-[13px] leading-5 text-slate-600 dark:text-slate-400">Les résultats, les relances et l’analyse apparaîtront ici dès qu’un cours publié aura été assigné à vos équipes.</p>
            </div>
            {canAssign && <button type="button" onClick={() => setAssignOpen(true)} className="inline-flex min-h-11 items-center gap-2 rounded-xl bg-violet-600 px-5 text-sm font-semibold text-white hover:bg-violet-700"><Send size={15} aria-hidden />Assigner un cours</button>}
          </div>
        )}
        {!nothingAssigned && <FollowUpList followUps={followUps} canResend={canAssign} />}
      </div>

      <section aria-labelledby="results-title" className="space-y-4">
        <SectionHead
          id="results-title"
          title="Résultats"
          hint="Cherchez une personne ou un cours, filtrez par statut, ouvrez le détail ou exportez."
          aside={
            <div role="tablist" aria-label="Afficher les résultats" className="flex rounded-xl bg-slate-100 p-1 dark:bg-slate-800">
              {TABS.map((t, i) => (
                <button key={t.value} ref={(el) => { tabRefs.current[i] = el; }} type="button" role="tab" id={`results-tab-${t.value}`} aria-selected={tab === t.value} aria-controls="results-panel" tabIndex={tab === t.value ? 0 : -1} onClick={() => setTab(t.value)} onKeyDown={(e) => moveTab(e, i)} className={`min-h-9 rounded-lg px-4 text-[13px] font-semibold outline-none transition-colors focus-visible:ring-2 focus-visible:ring-violet-400 motion-reduce:transition-none ${tab === t.value ? 'bg-white text-violet-800 shadow-sm ring-1 ring-violet-500 dark:bg-slate-900 dark:text-violet-200 dark:ring-violet-400' : 'text-slate-700 hover:text-slate-950 dark:text-slate-300 dark:hover:text-slate-50'}`}>{t.label}</button>
              ))}
            </div>
          }
        />
        <div role="tabpanel" id="results-panel" aria-labelledby={`results-tab-${tab}`}>
          {isLoading ? (
            <div role="status" aria-label="Chargement du rapport" className="h-72 animate-pulse rounded-2xl bg-slate-100 motion-reduce:animate-none dark:bg-slate-800" />
          ) : error ? (
            <div role="alert" className={`${surface} p-10 text-center`}>
              <p className="text-sm font-semibold text-slate-800 dark:text-slate-200">Impossible de charger le rapport.</p>
              <button type="button" onClick={() => void refetch()} className="mt-3 inline-flex min-h-10 items-center rounded-xl border border-slate-300 px-4 text-sm font-semibold text-slate-800 hover:bg-slate-50 dark:border-slate-600 dark:text-slate-200 dark:hover:bg-slate-800">Réessayer</button>
            </div>
          ) : (
            <ReportTable key={tab} tab={tab} lines={lines ?? []} canDownload={Boolean(lines)} follow={{ counts: staleCounts(followUps.rows, tab === 'users' ? 'employeeId' : 'trainingId'), days: followUps.days }} />
          )}
        </div>
      </section>

      {overview && !nothingAssigned && (
        <section aria-labelledby="analysis-title" className="space-y-4">
          <SectionHead id="analysis-title" title="Analyse" hint="Les thèmes qui avancent, la façon dont les notes se répartissent, et ce que la formation change face au phishing." />
          <TrendPanel points={overview.trend} />
          <div className="grid gap-5 lg:grid-cols-2">
            <ThemeBreakdown overview={overview} />
            <section aria-labelledby="scores-title" className={`${surface} min-w-0 p-5 sm:p-6`}>
              <h4 id="scores-title" className="text-base font-semibold text-slate-950 dark:text-slate-50">Répartition des notes</h4>
              <p className="mt-1 text-[13px] leading-5 text-slate-600 dark:text-slate-400">Meilleure note de chaque cours terminé ({overview.completedScores.length}) — terminé ne veut pas toujours dire compris.</p>
              <div className="mt-5"><ScoreHistogram scores={overview.completedScores} yTitle="Cours terminés" unit={{ one: 'cours terminé', many: 'cours terminés' }} /></div>
            </section>
          </div>
          <TrainingImpactPanel />
        </section>
      )}

      {canAssign && <AssignCourseModal open={assignOpen} onClose={() => setAssignOpen(false)} />}
    </div>
  );
}
