"use client";

import { useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import { apiFetch } from '../../../lib/api';

type Dashboard = {
  kpis: {
    clickRate: { value: number; delta: number };
    reportRate: { value: number; delta: number };
    trainingCompletionRate: { value: number; delta: number };
    campaignCount: { value: number; delta: number };
  };
};

type Campaign = {
  id: string;
  name: string;
  status: string;
  recipientCount: number;
  metrics: { sent: number; clicked: number; reported: number };
};

const percent = (value: number) => `${(value * 100).toFixed(1).replace('.', ',')} %`;

export default function ReportsPage() {
  const [period, setPeriod] = useState<'7d' | '30d' | '90d'>('30d');
  const { data: dashboard } = useQuery<Dashboard>({ queryKey: ['dashboard-report', period], queryFn: () => apiFetch(`/dashboard?period=${period}`) });
  const { data: campaigns = [] } = useQuery<Campaign[]>({ queryKey: ['campaigns'], queryFn: () => apiFetch('/campaigns') });

  return (
    <div className="space-y-6">
      <div className="rounded-2xl border border-slate-200 bg-white p-6 shadow-sm">
        <div className="flex flex-wrap items-end justify-between gap-4">
          <div>
            <h2 className="text-2xl font-semibold text-slate-900">Rapports</h2>
            <p className="mt-2 text-sm text-slate-500">Résultats à présenter à votre direction ou vos clients.</p>
          </div>
          <div className="flex gap-2">
            {(['7d', '30d', '90d'] as const).map((p) => (
              <button key={p} onClick={() => setPeriod(p)} className={`rounded-lg px-3 py-1.5 text-xs font-semibold ${period === p ? 'bg-slate-900 text-white' : 'text-slate-500 hover:bg-slate-50'}`}>{p}</button>
            ))}
          </div>
        </div>

        {dashboard && (
          <div className="mt-6 grid gap-4 md:grid-cols-4">
            <div className="rounded-2xl border border-slate-200 p-4"><p className="text-sm text-slate-500">Taux de clic</p><p className="mt-2 text-3xl font-semibold text-slate-900">{percent(dashboard.kpis.clickRate.value)}</p></div>
            <div className="rounded-2xl border border-slate-200 p-4"><p className="text-sm text-slate-500">Taux de signalement</p><p className="mt-2 text-3xl font-semibold text-slate-900">{percent(dashboard.kpis.reportRate.value)}</p></div>
            <div className="rounded-2xl border border-slate-200 p-4"><p className="text-sm text-slate-500">Formation complétée</p><p className="mt-2 text-3xl font-semibold text-slate-900">{percent(dashboard.kpis.trainingCompletionRate.value)}</p></div>
            <div className="rounded-2xl border border-slate-200 p-4"><p className="text-sm text-slate-500">Campagnes terminées</p><p className="mt-2 text-3xl font-semibold text-slate-900">{dashboard.kpis.campaignCount.value}</p></div>
          </div>
        )}
      </div>

      <div className="overflow-hidden rounded-2xl border border-slate-200 bg-white">
        <div className="border-b border-slate-100 px-6 py-4"><h3 className="text-sm font-bold text-slate-900">Détail par campagne</h3></div>
        <div className="overflow-x-auto">
          <table className="w-full min-w-[600px] text-sm">
            <thead><tr className="bg-slate-50/60"><th className="px-6 py-3 text-left text-[10px] font-bold uppercase tracking-wider text-slate-400">Campagne</th><th className="px-4 py-3 text-left text-[10px] font-bold uppercase tracking-wider text-slate-400">Destinataires</th><th className="px-4 py-3 text-left text-[10px] font-bold uppercase tracking-wider text-slate-400">Clics</th><th className="px-4 py-3 text-left text-[10px] font-bold uppercase tracking-wider text-slate-400">Signalements</th><th className="px-4 py-3 text-left text-[10px] font-bold uppercase tracking-wider text-slate-400">Statut</th></tr></thead>
            <tbody>
              {campaigns.map((campaign) => (
                <tr key={campaign.id} className="border-t border-slate-100">
                  <td className="px-6 py-3 font-medium text-slate-800">{campaign.name}</td>
                  <td className="px-4 py-3 text-slate-500">{campaign.recipientCount}</td>
                  <td className="px-4 py-3 text-slate-600">{campaign.metrics.clicked}</td>
                  <td className="px-4 py-3 text-emerald-700">{campaign.metrics.reported}</td>
                  <td className="px-4 py-3 text-slate-500">{campaign.status}</td>
                </tr>
              ))}
              {campaigns.length === 0 && <tr><td colSpan={5} className="px-6 py-10 text-center text-slate-400">Aucune campagne pour le moment.</td></tr>}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
}
