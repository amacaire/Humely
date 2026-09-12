"use client";

import Link from 'next/link';
import { useParams } from 'next/navigation';
import { ArrowLeft, Mail, Sparkles, Target } from 'lucide-react';
import { useQuery } from '@tanstack/react-query';
import { apiFetch } from '../../../../lib/api';

type Employee = {
  id: string;
  email: string;
  firstName: string;
  lastName: string;
  status: string;
  groups: Array<{ id: string; name: string }>;
};

type History = {
  campaigns: Array<{ campaignId: string; campaignName: string; status: string; sentAt: string | null }>;
  trainings: Array<{ trainingId: string; title: string; status: string; score: number | null; completedAt: string | null }>;
};

const recipientStatusLabels: Record<string, string> = {
  PENDING: 'En attente', SENT: 'Envoyé', DELIVERED: 'Délivré', OPENED: 'Ouvert', CLICKED: 'A cliqué', REPORTED: 'A signalé', FAILED: 'Échec',
};
const trainingStatusLabels: Record<string, string> = { ASSIGNED: 'Assignée', IN_PROGRESS: 'En cours', COMPLETED: 'Complétée' };

export default function EmployeeDetailPage() {
  const params = useParams<{ employeeId: string }>();

  const { data: employee, isLoading } = useQuery<Employee>({
    queryKey: ['employee', params.employeeId],
    queryFn: () => apiFetch(`/employees/${params.employeeId}`),
  });
  const { data: history } = useQuery<History>({
    queryKey: ['employee-history', params.employeeId],
    queryFn: () => apiFetch(`/employees/${params.employeeId}/history`),
  });

  if (isLoading) return <div className="rounded-2xl border border-slate-200 bg-white p-8 text-sm text-slate-500">Chargement…</div>;
  if (!employee) return <div className="rounded-2xl border border-rose-200 bg-rose-50 p-8 text-sm text-rose-700">Employé introuvable.</div>;

  return (
    <div className="space-y-6">
      <Link href="/employees" className="inline-flex items-center gap-2 text-xs font-semibold text-slate-500 hover:text-slate-800"><ArrowLeft size={14} />Retour aux employés</Link>

      <div className="rounded-2xl border border-slate-200 bg-white p-6">
        <div className="flex flex-wrap items-center justify-between gap-4">
          <div>
            <h2 className="text-2xl font-semibold text-slate-900">{employee.firstName} {employee.lastName}</h2>
            <p className="mt-1 flex items-center gap-1.5 text-sm text-slate-500"><Mail size={14} />{employee.email}</p>
          </div>
          <span className="rounded-full bg-emerald-100 px-3 py-1 text-xs font-medium text-emerald-700">{employee.status}</span>
        </div>
        {employee.groups.length > 0 && (
          <div className="mt-4 flex flex-wrap gap-2">
            {employee.groups.map((g) => <span key={g.id} className="rounded-full border border-slate-200 px-2.5 py-1 text-xs text-slate-600">{g.name}</span>)}
          </div>
        )}
      </div>

      <div className="rounded-2xl border border-slate-200 bg-white p-6">
        <h3 className="flex items-center gap-2 text-sm font-bold text-slate-900"><Target size={15} />Campagnes reçues</h3>
        <div className="mt-4 space-y-2">
          {history?.campaigns.map((c) => (
            <div key={c.campaignId} className="flex items-center justify-between rounded-lg border border-slate-100 px-4 py-2.5 text-sm">
              <span className="font-medium text-slate-800">{c.campaignName}</span>
              <span className="text-xs text-slate-500">{recipientStatusLabels[c.status] ?? c.status}</span>
            </div>
          ))}
          {(!history || history.campaigns.length === 0) && <p className="text-sm text-slate-400">Aucune campagne reçue pour le moment.</p>}
        </div>
      </div>

      <div className="rounded-2xl border border-slate-200 bg-white p-6">
        <h3 className="flex items-center gap-2 text-sm font-bold text-slate-900"><Sparkles size={15} />Formations</h3>
        <div className="mt-4 space-y-2">
          {history?.trainings.map((t, index) => (
            <div key={index} className="flex items-center justify-between rounded-lg border border-slate-100 px-4 py-2.5 text-sm">
              <span className="font-medium text-slate-800">{t.title}</span>
              <span className="flex items-center gap-3 text-xs text-slate-500">
                {t.score !== null && <span className="font-semibold text-emerald-700">{t.score}%</span>}
                {trainingStatusLabels[t.status] ?? t.status}
              </span>
            </div>
          ))}
          {(!history || history.trainings.length === 0) && <p className="text-sm text-slate-400">Aucune formation assignée pour le moment.</p>}
        </div>
      </div>
    </div>
  );
}
