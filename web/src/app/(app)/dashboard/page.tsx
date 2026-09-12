"use client";

import Link from 'next/link';
import { ArrowDown, ArrowRight, ArrowUp, BarChart3, Mail, ShieldCheck, Sparkles, Target, Users } from 'lucide-react';
import { useQuery } from '@tanstack/react-query';
import { apiFetch } from '../../../lib/api';
import { useAuth } from '../../../lib/auth-context';

type Dashboard = {
  overview: { label: string };
  kpis: { clickRate: { value: number; delta: number }; reportRate: { value: number; delta: number }; trainingCompletionRate: { value: number; delta: number }; campaignCount: { value: number; delta: number } };
  trend: Array<{ date: string; reportRate: number }>;
  recommendations: string[];
  recentCampaigns: Array<{ id: string; name: string; recipientCount: number; status: string; metrics: { clicked: number; reported: number } }>;
  onboarding: { completed: boolean };
};

const percent = (value: number) => `${(value * 100).toFixed(1).replace('.', ',')} %`;

export default function DashboardPage() {
  const { user } = useAuth();
  const { data, isLoading, isError } = useQuery<Dashboard>({ queryKey: ['dashboard'], queryFn: () => apiFetch<Dashboard>('/dashboard?period=30d') });
  if (isLoading) return <div className="rounded-2xl border border-slate-200 bg-white p-8 text-sm text-slate-500">Chargement du tableau de bord...</div>;
  if (isError || !data) return <div className="rounded-2xl border border-rose-200 bg-rose-50 p-8 text-sm text-rose-700">Impossible de charger le dashboard. Connectez-vous puis rechargez la page.</div>;

  const cards = [
    ['Taux de clic', percent(data.kpis.clickRate.value), data.kpis.clickRate.delta, Mail, 'violet'],
    ['Taux de signalement', percent(data.kpis.reportRate.value), data.kpis.reportRate.delta, ShieldCheck, 'emerald'],
    ['Formation', percent(data.kpis.trainingCompletionRate.value), data.kpis.trainingCompletionRate.delta, Users, 'blue'],
    ['Campagnes', String(data.kpis.campaignCount.value), data.kpis.campaignCount.delta, Target, 'amber'],
  ] as const;

  return <div className="space-y-7">
    {!data.onboarding.completed && (
      <Link href="/onboarding" className="flex items-center justify-between gap-4 rounded-2xl border border-violet-200 bg-violet-50 px-5 py-4 text-violet-800 hover:bg-violet-100">
        <span className="text-sm font-semibold">Votre configuration n&apos;est pas terminée. Continuez l&apos;onboarding pour lancer votre première campagne.</span>
        <span className="flex shrink-0 items-center gap-1 text-xs font-bold">Continuer <ArrowRight size={14} /></span>
      </Link>
    )}
    <div><div className="mb-2 flex items-center gap-2"><span className="h-1.5 w-1.5 rounded-full bg-violet-500" /><span className="text-[11px] font-bold uppercase tracking-[0.14em] text-violet-600">Vue d&apos;ensemble</span></div><h2 className="text-3xl font-bold tracking-tight text-slate-950">Bonjour{user?.name ? `, ${user.name.split(' ')[0]}` : ''}</h2><p className="mt-2 text-sm text-slate-500">{data.overview.label}. Voici l&apos;état de votre programme.</p></div>
    <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-4">{cards.map(([label, value, delta, Icon, color]) => <div key={label} className="rounded-2xl border border-slate-200/80 bg-white p-5 shadow-[0_2px_10px_rgba(15,23,42,0.025)]"><div className="flex items-start justify-between"><span className={`flex h-9 w-9 items-center justify-center rounded-xl ${color === 'violet' ? 'bg-violet-50 text-violet-600' : color === 'emerald' ? 'bg-emerald-50 text-emerald-600' : color === 'blue' ? 'bg-blue-50 text-blue-600' : 'bg-amber-50 text-amber-600'}`}><Icon size={17} /></span><span className="flex items-center gap-1 text-[11px] font-semibold text-emerald-600">{delta < 0 ? <ArrowDown size={12} /> : <ArrowUp size={12} />}{Math.abs(delta * 100).toFixed(1).replace('.', ',')} pts</span></div><div className="mt-5 text-2xl font-bold text-slate-950">{value}</div><div className="mt-1 text-xs font-medium text-slate-400">{label}</div></div>)}</div>
    <div className="grid gap-4 xl:grid-cols-[1.5fr_0.8fr]"><section className="rounded-2xl border border-slate-200/80 bg-white p-6 shadow-[0_2px_10px_rgba(15,23,42,0.025)]"><div className="flex items-center justify-between"><div><h3 className="text-sm font-bold text-slate-900">Évolution du comportement</h3><p className="mt-1 text-xs text-slate-400">Tendance du signalement sur la période</p></div><BarChart3 size={18} className="text-violet-500" /></div><div className="mt-6 flex h-52 items-end gap-3 rounded-xl bg-slate-50/80 p-5">{data.trend.map((point) => <div key={point.date} className="flex-1 rounded-t-lg bg-gradient-to-t from-violet-600 to-indigo-400" style={{ height: `${Math.max(18, point.reportRate * 150)}%` }} />)}</div></section><aside className="rounded-2xl border border-violet-100 bg-gradient-to-br from-violet-600 to-indigo-600 p-6 text-white"><Sparkles size={18} /><h3 className="mt-4 text-sm font-bold">Recommandation</h3><p className="mt-2 text-xs leading-5 text-violet-100">{data.recommendations[0]}</p></aside></div>
    <section className="overflow-hidden rounded-2xl border border-slate-200/80 bg-white shadow-[0_2px_10px_rgba(15,23,42,0.025)]"><div className="border-b border-slate-100 px-6 py-4"><h3 className="text-sm font-bold text-slate-900">Campagnes récentes</h3></div><div className="overflow-x-auto"><table className="w-full min-w-[700px]"><thead><tr className="bg-slate-50/60"><th className="px-6 py-3 text-left text-[10px] font-bold uppercase tracking-wider text-slate-400">Campagne</th><th className="px-4 py-3 text-left text-[10px] font-bold uppercase tracking-wider text-slate-400">Destinataires</th><th className="px-4 py-3 text-left text-[10px] font-bold uppercase tracking-wider text-slate-400">Clics</th><th className="px-4 py-3 text-left text-[10px] font-bold uppercase tracking-wider text-slate-400">Signalements</th><th className="px-6 py-3 text-left text-[10px] font-bold uppercase tracking-wider text-slate-400">Statut</th></tr></thead><tbody>{data.recentCampaigns.map((campaign) => <tr key={campaign.id} className="border-t border-slate-100"><td className="px-6 py-4 text-xs font-semibold text-slate-800">{campaign.name}</td><td className="px-4 py-4 text-xs text-slate-500">{campaign.recipientCount}</td><td className="px-4 py-4 text-xs font-semibold text-slate-700">{campaign.metrics.clicked}</td><td className="px-4 py-4 text-xs font-semibold text-emerald-700">{campaign.metrics.reported}</td><td className="px-6 py-4 text-xs text-slate-600">{campaign.status}</td></tr>)}</tbody></table></div>{data.recentCampaigns.length === 0 && <div className="px-6 py-10 text-center text-xs text-slate-400">Aucune campagne pour le moment.</div>}</section>
  </div>;
}
