"use client";

import { useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import { apiFetch } from '../../../../lib/api';
import { useAuth } from '../../../../lib/auth-context';
import type { Overview } from '../../../../lib/risk';
import { LearningSummaryCard } from '../../../../components/learning/LearningKpis';
import { ActionCenter } from '../../../../components/risk/ActionCenter';
import { PrivacyNote } from '../../../../components/risk/PrivacyNote';
import { ScoreExplanationModal } from '../../../../components/risk/ScoreExplanationModal';

/** What to do: the prioritised actions (each with its data, its reason and how to check it worked), the measure's quality, the effects observed so far, and the follow-up of post-simulation learning. */
export default function RiskActionsPage() {
  const { hasPermission } = useAuth();
  const [explain, setExplain] = useState(false);
  // Same key and query as the overview: one request, shared by both pages.
  const { data } = useQuery<Overview>({ queryKey: ['risk', 'overview', '90d', null], queryFn: () => apiFetch('/risk/overview?period=90d') });

  return (
    <div className="space-y-6">
      <header className="flex flex-wrap items-end justify-between gap-4">
        <div className="min-w-0">
          <h2 className="text-3xl font-bold tracking-tight text-slate-950 dark:text-slate-100">Actions prioritaires</h2>
          <p className="mt-1.5 max-w-2xl text-sm leading-6 text-slate-500 dark:text-slate-400">Quoi faire pour renforcer les quatre comportements, dans quel ordre et pour combien de personnes. Chaque action dit ce qui a été observé, pourquoi c’est important et comment vérifier qu’elle a fonctionné.</p>
        </div>
        <button type="button" onClick={() => setExplain(true)} className="text-sm font-semibold text-violet-700 hover:underline dark:text-violet-300">Comment est calculée la priorité ?</button>
      </header>
      <ActionCenter canManage={hasPermission('risk.manage')} />
      {data?.learning && <LearningSummaryCard summary={data.learning} title="Apprentissage après les simulations" />}
      <PrivacyNote minGroupSize={data?.minGroupSize} />
      <ScoreExplanationModal open={explain} onClose={() => setExplain(false)} />
    </div>
  );
}
