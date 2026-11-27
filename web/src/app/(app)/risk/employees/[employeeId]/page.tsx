"use client";

import Link from 'next/link';
import { useParams } from 'next/navigation';
import { ArrowLeft } from 'lucide-react';
import { useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import { apiFetch } from '../../../../../lib/api';
import { useAuth } from '../../../../../lib/auth-context';
import { SUPPORT_META, type EmployeeProfile } from '../../../../../lib/risk';
import { initialsOf } from '../../../../../lib/risk-people';
import { EmptyState } from '../../../../../components/analytics/EmptyState';
import { PrivacyNote } from '../../../../../components/risk/PrivacyNote';
import { SectionHeader } from '../../../../../components/risk/risk-ui';
import { NeedLabel } from '../../../../../components/risk/people/need-style';
import { PersonProfile } from '../../../../../components/risk/people/PersonProfile';
import { AfterTraining } from '../../../../../components/risk/person/AfterTraining';
import { ReportBilan } from '../../../../../components/risk/person/ReportBilan';
import { ReportExplain } from '../../../../../components/risk/person/ReportExplain';
import { ReportPlan } from '../../../../../components/risk/person/ReportPlan';
import { ReportSummary } from '../../../../../components/risk/person/ReportSummary';
import { ReportTimeline } from '../../../../../components/risk/person/ReportTimeline';
import { ReportTrend } from '../../../../../components/risk/person/ReportTrend';
import { trainingSteps } from '../../../../../lib/risk-report';
import { AssignCourseModal } from '../../../../../components/training/AssignCourseModal';

/**
 * The individual report (« bilan comportemental »), in the order a manager reads it: who, where the person stands (the whole situation in a few seconds), what works and what
 * to strengthen, how the index has moved and what changed after the trainings, what to do about it, how the numbers are made, and the history as it happened. The side sheet of the
 * list gives the short version of the same understanding. Reading this page is a nominative consultation, recorded in the audit log.
 */
export default function EmployeeRiskProfile() {
  const params = useParams<{ employeeId: string }>();
  const { hasPermission } = useAuth();
  const allowed = hasPermission('risk.individual.view');
  const [assigning, setAssigning] = useState(false);
  const { data, isLoading, isError } = useQuery<EmployeeProfile>({ queryKey: ['risk', 'employee', params.employeeId], queryFn: () => apiFetch(`/risk/employees/${params.employeeId}`), enabled: allowed, refetchOnWindowFocus: false, retry: false });

  if (!allowed) return <EmptyState title="Accès restreint" description="Vous n’avez pas la permission de consulter les évaluations individuelles." />;
  if (isLoading) return <div role="status" aria-label="Chargement de la fiche" className="space-y-5">{[90, 300, 360].map((h, i) => <div key={i} className="animate-pulse rounded-2xl bg-slate-100 motion-reduce:animate-none dark:bg-slate-800" style={{ height: h }} />)}</div>;
  if (isError || !data) return <div role="alert" className="rounded-2xl border border-rose-200 bg-rose-50 p-8 text-sm text-rose-700 dark:border-rose-500/30 dark:bg-rose-500/10 dark:text-rose-300">Fiche introuvable.</div>;

  const c = data.current;
  const measured = Boolean(c && c.score !== null);
  const [firstName, ...rest] = data.employee.name.split(' ');
  const person = { id: data.employee.id, firstName, lastName: rest.join(' '), email: data.employee.email };
  const need = data.support?.need ?? 'NOT_MEASURED';
  const hasTraining = trainingSteps(data.interventions).steps.length > 0 || data.interventions.some((i) => i.outcome);

  return (
    <div className="space-y-10">
      <div className="space-y-4">
        <Link href="/risk/employees" className="inline-flex min-h-9 items-center gap-2 rounded-md text-xs font-semibold text-slate-600 outline-none hover:text-slate-900 focus-visible:ring-2 focus-visible:ring-violet-400 dark:text-slate-400 dark:hover:text-slate-200"><ArrowLeft size={14} aria-hidden />Retour à l’accompagnement individuel</Link>
        <header className="flex flex-wrap items-center gap-x-4 gap-y-2">
          <span aria-hidden className="flex h-12 w-12 shrink-0 items-center justify-center rounded-full bg-slate-100 text-sm font-bold text-slate-700 dark:bg-slate-800 dark:text-slate-200">{initialsOf(data.employee.name)}</span>
          <div className="min-w-0 flex-1">
            <h2 className="truncate text-2xl font-bold tracking-tight text-slate-950 dark:text-slate-100">{data.employee.name}</h2>
            <p className="truncate text-sm text-slate-600 dark:text-slate-400">{data.employee.email}{data.employee.groups.length > 0 && <> · {data.employee.groups.map((g) => g.name).join(', ')}</>}</p>
          </div>
          <p><span className="sr-only">{SUPPORT_META[need].label}</span><NeedLabel need={need} /></p>
        </header>
      </div>

      {!measured ? (
        <section className="rounded-2xl border border-slate-200/80 bg-white p-5 shadow-[0_2px_10px_rgba(15,23,42,0.025)] dark:border-slate-800 dark:bg-slate-900" aria-label="Évaluation individuelle"><PersonProfile data={data} onAssign={() => setAssigning(true)} /></section>
      ) : (
        <>
          <ReportSummary data={data} />

          <section aria-labelledby="report-bilan"><SectionHeader id="report-bilan" title="Le bilan comportemental" lead="Ce qui fonctionne, ce qui peut être renforcé, et par quoi commencer." /><ReportBilan data={data} /></section>

          <section aria-labelledby="report-trend"><SectionHeader id="report-trend" title="Évolution dans le temps" lead="Comment l’indice a évolué, et ce qui a changé après les formations." />
            <div className="space-y-5">
              <ReportTrend history={data.history} />
              {hasTraining && <div><h4 className="mb-2 text-sm font-bold text-slate-950 dark:text-slate-100">Progrès mesurés après une formation</h4><AfterTraining interventions={data.interventions} /></div>}
            </div>
          </section>

          <section aria-labelledby="report-plan"><SectionHeader id="report-plan" title="Plan d’accompagnement" lead="Passer du constat à l’action, et préparer un échange constructif." /><ReportPlan data={data} onAssign={() => setAssigning(true)} /></section>

          <section aria-labelledby="report-explain"><SectionHeader id="report-explain" title="Comprendre les calculs" lead="Ce qui compte dans l’indice, le contexte, et la façon dont il évolue." /><ReportExplain data={data} /></section>
        </>
      )}

      <section aria-labelledby="report-timeline"><SectionHeader id="report-timeline" title="Historique des simulations et des formations" lead="Les événements relevés, tels qu’ils se sont produits : à lire dans leur contexte d’entraînement." /><ReportTimeline timeline={data.timeline} /></section>

      <div className="space-y-2">
        <PrivacyNote individual />
        <p className="text-[11px] text-slate-600 dark:text-slate-400">{data.model.name}</p>
      </div>
      {assigning && <AssignCourseModal open onClose={() => setAssigning(false)} initialPeople={[person]} />}
    </div>
  );
}
