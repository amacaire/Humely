"use client";

import { useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import { HelpCircle } from 'lucide-react';
import { apiFetch } from '../../../../lib/api';
import { useAuth } from '../../../../lib/auth-context';
import type { Overview } from '../../../../lib/risk';
import { ActionsView } from '../../../../components/risk/actions/ActionsView';
import { PriorityExplanation } from '../../../../components/risk/actions/PriorityExplanation';
import { PrivacyNote } from '../../../../components/risk/PrivacyNote';

/** What to do: the active actions in order of priority (each with what was observed, why it matters, the expected effect and how to check it worked), the good news to consolidate, what became of past findings and interventions, and how far the figures can be leaned on. */
export default function RiskActionsPage() {
  const { hasPermission } = useAuth();
  const [explain, setExplain] = useState(false);
  // Same key and query as the overview: one request, shared by both pages (it also carries the learning indicators and the confidentiality threshold).
  const { data } = useQuery<Overview>({ queryKey: ['risk', 'overview', '90d', null], queryFn: () => apiFetch('/risk/overview?period=90d') });

  return (
    <div className="space-y-8">
      <header className="flex flex-wrap items-end justify-between gap-x-6 gap-y-3">
        <div className="min-w-0">
          <h2 className="text-3xl font-bold tracking-tight text-slate-950 dark:text-slate-100">Actions prioritaires</h2>
          <p className="mt-1.5 max-w-xl text-sm leading-6 text-slate-600 dark:text-slate-400">Transformer ce qui a été observé en actions concrètes : quoi faire, pour combien de personnes, dans quel ordre, et comment vérifier que cela a fonctionné.</p>
        </div>
        <button type="button" onClick={() => setExplain(true)} className="inline-flex min-h-9 items-center gap-1.5 rounded-lg px-2.5 text-sm font-semibold text-violet-700 outline-none hover:bg-violet-50 focus-visible:ring-2 focus-visible:ring-violet-400 dark:text-violet-300 dark:hover:bg-violet-500/10"><HelpCircle size={15} aria-hidden />Comment est calculée la priorité ?</button>
      </header>
      <ActionsView canManage={hasPermission('risk.manage')} learning={data?.learning} />
      <PrivacyNote minGroupSize={data?.minGroupSize} />
      <PriorityExplanation open={explain} onClose={() => setExplain(false)} />
    </div>
  );
}
