"use client";

import Link from 'next/link';
import { useParams } from 'next/navigation';
import { ArrowLeft } from 'lucide-react';
import { RiskDashboard } from '../../../../../components/risk/RiskDashboard';

export default function RiskGroupPage() {
  const params = useParams<{ groupId: string }>();
  return (
    <div className="space-y-2">
      <Link href="/risk/groups" className="inline-flex items-center gap-2 text-xs font-semibold text-slate-500 dark:text-slate-400 hover:text-slate-800 dark:hover:text-slate-200"><ArrowLeft size={14} />Retour aux groupes</Link>
      <h2 className="text-2xl font-bold tracking-tight text-slate-950 dark:text-slate-100">Maturité du groupe</h2>
      <RiskDashboard groupId={params.groupId} />
    </div>
  );
}
