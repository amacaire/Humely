"use client";

import { useState } from 'react';
import { RiskDashboard } from '../../../components/risk/RiskDashboard';
import { HelpLink } from '../../../components/help/HelpLink';

export default function RiskPage() {
  const [groupId, setGroupId] = useState<string | null>(null);
  return (
    <div className="space-y-5">
      <header className="min-w-0">
        <h2 className="text-3xl font-bold tracking-tight text-slate-950 dark:text-slate-100">Risque humain</h2>
        <p className="mt-1.5 max-w-2xl text-sm leading-6 text-slate-500 dark:text-slate-400">La maturité cyber humaine de votre organisation, les quatre comportements qui la composent, l’évolution et ce qu’il faut faire en priorité. Mesurée collectivement, comprise individuellement, pour accompagner et mesurer les progrès.</p>
        <p className="mt-2"><HelpLink slug="lire-risque-humain" label="Guide : lire le risque humain" /></p>
      </header>
      <RiskDashboard groupId={groupId} onGroupChange={setGroupId} />
    </div>
  );
}
