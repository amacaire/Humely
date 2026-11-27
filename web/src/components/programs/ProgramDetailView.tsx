"use client";

import Link from 'next/link';
import { ArrowLeft } from 'lucide-react';
import { useParams, usePathname } from 'next/navigation';
import { useQuery } from '@tanstack/react-query';
import { apiFetch } from '../../lib/api';
import { SimulationAutomationView } from '../automation-detail/SimulationAutomationView';
import { TrainingProgramView } from '../training-detail/TrainingProgramView';

/**
 * The route's entry point. A simulation automation has its own follow-up page (automation-detail/); a training programme keeps the page above. Which one is decided by the programme's
 * own `kind`, fetched from the API — not by the URL it was reached through.
 */
export function ProgramDetailView() {
  const params = useParams<{ programId: string }>();
  // Reached through /programs it is a training programme, through /automatisation a simulation: the wording of the not-found page follows the section.
  const training = usePathname().startsWith('/programs');
  const { data: program, isLoading, isError } = useQuery<{ kind: 'TRAINING' | 'SIMULATION' }>({ queryKey: ['awareness-program', params.programId], queryFn: () => apiFetch(`/awareness-programs/${params.programId}`), retry: false });
  if (isError) {
    return (
      <div role="alert" className="rounded-2xl border border-slate-200 bg-white p-8 dark:border-slate-800 dark:bg-slate-900">
        <p className="text-base font-semibold text-slate-950 dark:text-slate-100">{training ? 'Ce programme est introuvable.' : 'Cette automatisation est introuvable.'}</p>
        <p className="mt-1 text-sm text-slate-500 dark:text-slate-400">{training ? 'Il a peut-être été supprimé, ou le lien est incorrect.' : 'Elle a peut-être été supprimée, ou le lien est incorrect.'}</p>
        <Link href={training ? '/programs' : '/automatisation'} className="mt-4 inline-flex min-h-10 items-center gap-2 rounded-xl border border-slate-200 px-3.5 text-sm font-semibold text-slate-700 hover:bg-slate-50 dark:border-slate-700 dark:text-slate-300 dark:hover:bg-slate-800"><ArrowLeft size={15} aria-hidden />{training ? 'Retour aux programmes de formation' : 'Retour à l’automatisation'}</Link>
      </div>
    );
  }
  if (isLoading || !program) return <div role="status" className="h-56 animate-pulse rounded-2xl bg-slate-100 motion-reduce:animate-none dark:bg-slate-800"><span className="sr-only">Chargement…</span></div>;
  return program.kind === 'TRAINING' ? <TrainingProgramView /> : <SimulationAutomationView programId={params.programId} />;
}
