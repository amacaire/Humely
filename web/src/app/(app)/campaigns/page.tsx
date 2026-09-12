"use client";

import Link from 'next/link';
import { Mail, MoreHorizontal, Pause, Play, Plus, Search, ShieldCheck, Target, Users, X } from 'lucide-react';
import { useMemo, useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { apiFetch } from '../../../lib/api';
import { useAuth } from '../../../lib/auth-context';

type Campaign = {
  id: string;
  name: string;
  objective: string;
  status: 'DRAFT' | 'SCHEDULED' | 'QUEUED' | 'RUNNING' | 'PAUSED' | 'COMPLETED' | 'CANCELLED' | 'FAILED';
  recipientCount: number;
  metrics: { sent: number; delivered: number; opened: number; clicked: number; reported: number };
};

const statusLabels: Record<string, string> = {
  DRAFT: 'Brouillon',
  SCHEDULED: 'Planifiée',
  QUEUED: 'En file',
  RUNNING: 'En cours',
  PAUSED: 'En pause',
  COMPLETED: 'Terminée',
  CANCELLED: 'Annulée',
  FAILED: 'Échec',
};

function StatusBadge({ status }: { status: string }) {
  const style =
    status === 'RUNNING' || status === 'QUEUED' ? 'bg-blue-50 text-blue-700 border-blue-200'
    : status === 'COMPLETED' ? 'bg-emerald-50 text-emerald-700 border-emerald-200'
    : status === 'SCHEDULED' ? 'bg-amber-50 text-amber-700 border-amber-200'
    : status === 'PAUSED' ? 'bg-orange-50 text-orange-700 border-orange-200'
    : status === 'CANCELLED' || status === 'FAILED' ? 'bg-rose-50 text-rose-700 border-rose-200'
    : 'bg-violet-50 text-violet-700 border-violet-200';
  return <span className={`inline-flex items-center gap-1.5 rounded-full border px-2.5 py-1 text-[11px] font-semibold ${style}`}><span className="h-1.5 w-1.5 rounded-full bg-current" />{statusLabels[status] ?? status}</span>;
}

export default function CampaignsPage() {
  const { user } = useAuth();
  const canManage = user?.role === 'OWNER' || user?.role === 'ADMIN';
  const queryClient = useQueryClient();
  const [search, setSearch] = useState('');
  const [filter, setFilter] = useState('Toutes');
  const [error, setError] = useState('');

  const { data: campaigns = [], isLoading } = useQuery<Campaign[]>({
    queryKey: ['campaigns'],
    queryFn: () => apiFetch<Campaign[]>('/campaigns'),
  });

  const invalidate = () => queryClient.invalidateQueries({ queryKey: ['campaigns'] });

  const launchMutation = useMutation({
    mutationFn: (id: string) => apiFetch(`/campaigns/${id}/launch`, { method: 'POST' }),
    onSuccess: invalidate,
    onError: (cause) => setError(cause instanceof Error ? cause.message : 'Lancement impossible'),
  });
  const pauseMutation = useMutation({
    mutationFn: (id: string) => apiFetch(`/campaigns/${id}/pause`, { method: 'POST' }),
    onSuccess: invalidate,
    onError: (cause) => setError(cause instanceof Error ? cause.message : 'Action impossible'),
  });
  const resumeMutation = useMutation({
    mutationFn: (id: string) => apiFetch(`/campaigns/${id}/resume`, { method: 'POST' }),
    onSuccess: invalidate,
    onError: (cause) => setError(cause instanceof Error ? cause.message : 'Action impossible'),
  });
  const cancelMutation = useMutation({
    mutationFn: (id: string) => apiFetch(`/campaigns/${id}/cancel`, { method: 'POST' }),
    onSuccess: invalidate,
    onError: (cause) => setError(cause instanceof Error ? cause.message : 'Action impossible'),
  });

  const filtered = useMemo(
    () => campaigns.filter((campaign) => campaign.name.toLowerCase().includes(search.toLowerCase()) && (filter === 'Toutes' || campaign.status === filter)),
    [campaigns, search, filter],
  );

  const totals = useMemo(() => campaigns.reduce(
    (acc, c) => ({ delivered: acc.delivered + c.metrics.delivered, clicked: acc.clicked + c.metrics.clicked, reported: acc.reported + c.metrics.reported, recipients: acc.recipients + c.recipientCount }),
    { delivered: 0, clicked: 0, reported: 0, recipients: 0 },
  ), [campaigns]);

  return (
    <div className="space-y-7">
      <header className="flex flex-col justify-between gap-5 xl:flex-row xl:items-end">
        <div>
          <div className="mb-2 flex items-center gap-2"><span className="h-1.5 w-1.5 rounded-full bg-violet-500" /><span className="text-[11px] font-bold uppercase tracking-[0.14em] text-violet-600">Programme de sensibilisation</span></div>
          <h2 className="text-3xl font-bold tracking-tight text-slate-950">Campagnes</h2>
          <p className="mt-2 max-w-xl text-sm leading-6 text-slate-500">Créez des simulations contrôlées, mesurez les comportements et accompagnez vos équipes.</p>
        </div>
        {canManage && (
          <Link href="/campaigns/new" className="flex w-fit items-center gap-2 rounded-xl bg-slate-950 px-4 py-2.5 text-sm font-semibold text-white shadow-lg shadow-slate-900/10 hover:bg-slate-800">
            <Plus size={17} />Nouvelle campagne
          </Link>
        )}
      </header>

      <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
        {([
          { label: 'Campagnes', value: campaigns.length, Icon: Target },
          { label: 'Emails délivrés', value: totals.delivered, Icon: Mail },
          { label: 'Signalements', value: totals.reported, Icon: ShieldCheck },
          { label: 'Employés testés', value: totals.recipients, Icon: Users },
        ]).map(({ label, value, Icon }) => (
          <div key={label} className="rounded-2xl border border-slate-200/80 bg-white p-5 shadow-[0_2px_10px_rgba(15,23,42,0.025)]">
            <span className="flex h-9 w-9 items-center justify-center rounded-xl bg-violet-50 text-violet-600"><Icon size={17} /></span>
            <div className="mt-5 text-2xl font-bold text-slate-950">{value}</div>
            <div className="mt-1 text-xs font-medium text-slate-400">{label}</div>
          </div>
        ))}
      </div>

      <section className="overflow-hidden rounded-2xl border border-slate-200/80 bg-white shadow-[0_2px_10px_rgba(15,23,42,0.025)]">
        <div className="flex flex-col justify-between gap-4 border-b border-slate-100 px-5 py-4 lg:flex-row lg:items-center md:px-6">
          <div><h3 className="text-sm font-bold text-slate-900">Toutes les campagnes</h3><p className="mt-1 text-xs text-slate-400">Suivez les résultats de vos simulations.</p></div>
          <div className="relative">
            <Search size={15} className="absolute left-3 top-1/2 -translate-y-1/2 text-slate-400" />
            <input value={search} onChange={(event) => setSearch(event.target.value)} placeholder="Rechercher..." className="h-9 w-[220px] rounded-lg border border-slate-200 bg-slate-50/50 pl-9 pr-3 text-xs outline-none focus:border-violet-300 focus:bg-white" />
          </div>
        </div>
        <div className="flex flex-wrap gap-2 border-b border-slate-100 px-5 py-3 md:px-6">
          {['Toutes', 'DRAFT', 'SCHEDULED', 'QUEUED', 'RUNNING', 'PAUSED', 'COMPLETED', 'CANCELLED'].map((item) => (
            <button key={item} onClick={() => setFilter(item)} className={`rounded-lg px-3 py-1.5 text-[11px] font-semibold ${filter === item ? 'bg-slate-900 text-white' : 'text-slate-500 hover:bg-slate-50'}`}>{item === 'Toutes' ? item : statusLabels[item]}</button>
          ))}
        </div>
        {error && <p className="px-6 py-3 text-sm text-rose-600">{error}</p>}
        {isLoading && <div className="px-6 py-16 text-center text-sm text-slate-400">Chargement…</div>}
        {!isLoading && filtered.length === 0 && (
          <div className="px-6 py-16 text-center">
            <p className="text-sm font-semibold text-slate-700">Aucune campagne</p>
            <p className="mt-1 text-sm text-slate-400">Lancez votre première simulation pour mesurer les comportements de vos employés.</p>
            {canManage && <Link href="/campaigns/new" className="mt-4 inline-flex items-center gap-2 rounded-xl bg-slate-950 px-4 py-2 text-xs font-semibold text-white">Créer une campagne</Link>}
          </div>
        )}
        {!isLoading && filtered.length > 0 && (
          <div className="overflow-x-auto">
            <table className="w-full min-w-[900px]">
              <thead>
                <tr className="border-b border-slate-100 bg-slate-50/40">
                  <th className="px-6 py-3 text-left text-[10px] font-bold uppercase tracking-wider text-slate-400">Campagne</th>
                  <th className="px-4 py-3 text-left text-[10px] font-bold uppercase tracking-wider text-slate-400">Statut</th>
                  <th className="px-4 py-3 text-left text-[10px] font-bold uppercase tracking-wider text-slate-400">Destinataires</th>
                  <th className="px-4 py-3 text-left text-[10px] font-bold uppercase tracking-wider text-slate-400">Clics</th>
                  <th className="px-4 py-3 text-left text-[10px] font-bold uppercase tracking-wider text-slate-400">Signalements</th>
                  <th className="px-6 py-3 text-right text-[10px] font-bold uppercase tracking-wider text-slate-400">Actions</th>
                </tr>
              </thead>
              <tbody>
                {filtered.map((campaign) => (
                  <tr key={campaign.id} className="group border-b border-slate-100 transition hover:bg-slate-50/60">
                    <td className="px-6 py-4">
                      <Link href={`/campaigns/${campaign.id}`} className="flex items-center gap-3">
                        <span className="flex h-9 w-9 items-center justify-center rounded-xl bg-violet-50 text-violet-600"><Mail size={16} /></span>
                        <span><span className="block max-w-[300px] truncate text-xs font-semibold text-slate-800">{campaign.name}</span><span className="mt-1 block text-[10px] text-slate-400">{campaign.objective}</span></span>
                      </Link>
                    </td>
                    <td className="px-4 py-4"><StatusBadge status={campaign.status} /></td>
                    <td className="px-4 py-4 text-xs text-slate-600">{campaign.recipientCount}</td>
                    <td className="px-4 py-4 text-xs font-semibold text-slate-700">{campaign.metrics.clicked}</td>
                    <td className="px-4 py-4 text-xs font-semibold text-emerald-700">{campaign.metrics.reported}</td>
                    <td className="px-6 py-4 text-right">
                      {!canManage ? (
                        <MoreHorizontal size={17} className="ml-auto text-slate-300" />
                      ) : (
                        <div className="flex justify-end gap-1.5">
                          {['DRAFT', 'SCHEDULED'].includes(campaign.status) && (
                            <button onClick={() => launchMutation.mutate(campaign.id)} disabled={launchMutation.isPending} title="Lancer" className="rounded-lg bg-emerald-600 px-2.5 py-1.5 text-white hover:bg-emerald-500"><Play size={13} /></button>
                          )}
                          {campaign.status === 'RUNNING' && (
                            <button onClick={() => pauseMutation.mutate(campaign.id)} disabled={pauseMutation.isPending} title="Mettre en pause" className="rounded-lg bg-orange-100 px-2.5 py-1.5 text-orange-700 hover:bg-orange-200"><Pause size={13} /></button>
                          )}
                          {campaign.status === 'PAUSED' && (
                            <button onClick={() => resumeMutation.mutate(campaign.id)} disabled={resumeMutation.isPending} title="Reprendre" className="rounded-lg bg-emerald-600 px-2.5 py-1.5 text-white hover:bg-emerald-500"><Play size={13} /></button>
                          )}
                          {!['COMPLETED', 'CANCELLED'].includes(campaign.status) && (
                            <button onClick={() => cancelMutation.mutate(campaign.id)} disabled={cancelMutation.isPending} title="Annuler" className="rounded-lg bg-rose-50 px-2.5 py-1.5 text-rose-600 hover:bg-rose-100"><X size={13} /></button>
                          )}
                        </div>
                      )}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </section>
    </div>
  );
}
