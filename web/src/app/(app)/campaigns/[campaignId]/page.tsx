"use client";

import Link from 'next/link';
import { useParams } from 'next/navigation';
import { ArrowLeft, Pause, Play, X } from 'lucide-react';
import { useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { apiFetch } from '../../../../lib/api';
import { useAuth } from '../../../../lib/auth-context';

type Campaign = {
  id: string;
  name: string;
  objective: string;
  status: string;
  recipientCount: number;
  metrics: { sent: number; delivered: number; opened: number; clicked: number; reported: number };
};

type Report = {
  recipientCount: number;
  statusCounts: Record<string, number>;
  recipients: Array<{
    id: string;
    status: string;
    sentAt: string | null;
    employeeEmail: string;
    employeeFirstName: string;
    employeeLastName: string;
  }>;
};

const statusLabels: Record<string, string> = {
  PENDING: 'En attente', SENT: 'Envoyé', DELIVERED: 'Délivré', OPENED: 'Ouvert', CLICKED: 'A cliqué', REPORTED: 'A signalé', FAILED: 'Échec',
};

export default function CampaignDetailPage() {
  const params = useParams<{ campaignId: string }>();
  const { user } = useAuth();
  const canManage = user?.role === 'OWNER' || user?.role === 'ADMIN';
  const queryClient = useQueryClient();
  const [error, setError] = useState('');

  const { data: campaign, isLoading } = useQuery<Campaign>({
    queryKey: ['campaign', params.campaignId],
    queryFn: () => apiFetch<Campaign>(`/campaigns/${params.campaignId}`),
  });
  const { data: report } = useQuery<Report>({
    queryKey: ['campaign-report', params.campaignId],
    queryFn: () => apiFetch<Report>(`/campaigns/${params.campaignId}/report`),
  });

  const invalidate = () => {
    queryClient.invalidateQueries({ queryKey: ['campaign', params.campaignId] });
    queryClient.invalidateQueries({ queryKey: ['campaigns'] });
  };
  const onError = (cause: unknown) => setError(cause instanceof Error ? cause.message : 'Action impossible');
  const launchMutation = useMutation({ mutationFn: () => apiFetch(`/campaigns/${params.campaignId}/launch`, { method: 'POST' }), onSuccess: invalidate, onError });
  const pauseMutation = useMutation({ mutationFn: () => apiFetch(`/campaigns/${params.campaignId}/pause`, { method: 'POST' }), onSuccess: invalidate, onError });
  const resumeMutation = useMutation({ mutationFn: () => apiFetch(`/campaigns/${params.campaignId}/resume`, { method: 'POST' }), onSuccess: invalidate, onError });
  const cancelMutation = useMutation({ mutationFn: () => apiFetch(`/campaigns/${params.campaignId}/cancel`, { method: 'POST' }), onSuccess: invalidate, onError });

  if (isLoading) return <div className="rounded-2xl border border-slate-200 bg-white p-8 text-sm text-slate-500">Chargement…</div>;
  if (!campaign) return <div className="rounded-2xl border border-rose-200 bg-rose-50 p-8 text-sm text-rose-700">Campagne introuvable.</div>;

  return (
    <div className="space-y-6">
      <Link href="/campaigns" className="inline-flex items-center gap-2 text-xs font-semibold text-slate-500 hover:text-slate-800"><ArrowLeft size={14} />Retour aux campagnes</Link>

      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h2 className="text-2xl font-bold tracking-tight text-slate-950">{campaign.name}</h2>
          <p className="mt-1 text-sm text-slate-500">{campaign.objective} · {campaign.recipientCount} destinataires · statut {campaign.status}</p>
        </div>
        {canManage && (
          <div className="flex gap-2">
            {['DRAFT', 'SCHEDULED'].includes(campaign.status) && <button onClick={() => launchMutation.mutate()} className="flex items-center gap-1.5 rounded-lg bg-emerald-600 px-3 py-2 text-xs font-semibold text-white"><Play size={13} />Lancer</button>}
            {campaign.status === 'RUNNING' && <button onClick={() => pauseMutation.mutate()} className="flex items-center gap-1.5 rounded-lg bg-orange-100 px-3 py-2 text-xs font-semibold text-orange-700"><Pause size={13} />Pause</button>}
            {campaign.status === 'PAUSED' && <button onClick={() => resumeMutation.mutate()} className="flex items-center gap-1.5 rounded-lg bg-emerald-600 px-3 py-2 text-xs font-semibold text-white"><Play size={13} />Reprendre</button>}
            {!['COMPLETED', 'CANCELLED'].includes(campaign.status) && <button onClick={() => cancelMutation.mutate()} className="flex items-center gap-1.5 rounded-lg bg-rose-50 px-3 py-2 text-xs font-semibold text-rose-600"><X size={13} />Annuler</button>}
          </div>
        )}
      </div>
      {error && <p className="text-sm text-rose-600">{error}</p>}

      <div className="grid gap-3 sm:grid-cols-3 lg:grid-cols-5">
        {(['sent', 'delivered', 'opened', 'clicked', 'reported'] as const).map((key) => (
          <div key={key} className="rounded-2xl border border-slate-200/80 bg-white p-4">
            <div className="text-2xl font-bold text-slate-950">{campaign.metrics[key]}</div>
            <div className="mt-1 text-xs capitalize text-slate-400">{key}</div>
          </div>
        ))}
      </div>

      <section className="overflow-hidden rounded-2xl border border-slate-200/80 bg-white">
        <div className="border-b border-slate-100 px-6 py-4"><h3 className="text-sm font-bold text-slate-900">Destinataires</h3></div>
        <div className="overflow-x-auto">
          <table className="w-full min-w-[600px] text-sm">
            <thead><tr className="bg-slate-50/60"><th className="px-6 py-3 text-left text-[10px] font-bold uppercase tracking-wider text-slate-400">Employé</th><th className="px-4 py-3 text-left text-[10px] font-bold uppercase tracking-wider text-slate-400">Email</th><th className="px-4 py-3 text-left text-[10px] font-bold uppercase tracking-wider text-slate-400">Statut</th></tr></thead>
            <tbody>
              {report?.recipients.map((r) => (
                <tr key={r.id} className="border-t border-slate-100">
                  <td className="px-6 py-3 font-medium text-slate-800">{r.employeeFirstName} {r.employeeLastName}</td>
                  <td className="px-4 py-3 text-slate-500">{r.employeeEmail}</td>
                  <td className="px-4 py-3 text-slate-600">{statusLabels[r.status] ?? r.status}</td>
                </tr>
              ))}
              {(!report || report.recipients.length === 0) && <tr><td colSpan={3} className="px-6 py-10 text-center text-slate-400">Aucun destinataire pour le moment.</td></tr>}
            </tbody>
          </table>
        </div>
      </section>
    </div>
  );
}
