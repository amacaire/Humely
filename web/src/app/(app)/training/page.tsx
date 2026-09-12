"use client";

import Link from 'next/link';
import { Clock, Sparkles } from 'lucide-react';
import { useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { apiFetch } from '../../../lib/api';
import { useAuth } from '../../../lib/auth-context';

type Training = {
  id: string;
  title: string;
  category: string;
  durationMinutes: number;
  isSystem: boolean;
  stats: { assigned: number; completed: number };
};

export default function TrainingPage() {
  const { user } = useAuth();
  const canManage = user?.role === 'OWNER' || user?.role === 'ADMIN';
  const queryClient = useQueryClient();
  const [showForm, setShowForm] = useState(false);
  const [title, setTitle] = useState('');
  const [category, setCategory] = useState('Fondamentaux');
  const [error, setError] = useState('');

  const { data: trainings = [], isLoading } = useQuery<Training[]>({ queryKey: ['training'], queryFn: () => apiFetch('/training') });

  const createMutation = useMutation({
    mutationFn: () => apiFetch('/training', { method: 'POST', body: JSON.stringify({ title, category }) }),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['training'] });
      setTitle(''); setShowForm(false); setError('');
    },
    onError: (cause) => setError(cause instanceof Error ? cause.message : 'Création impossible'),
  });

  return (
    <div className="rounded-2xl border border-slate-200 bg-white p-6 shadow-sm">
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <h2 className="text-2xl font-semibold text-slate-900">Formation</h2>
          <p className="mt-1 text-sm text-slate-500">Modules pédagogiques proposés après une simulation.</p>
        </div>
        {canManage && (
          <button onClick={() => setShowForm(!showForm)} className="flex items-center gap-2 rounded-xl bg-slate-950 px-4 py-2 text-sm font-semibold text-white">
            <Sparkles size={15} />Nouvelle formation
          </button>
        )}
      </div>

      {showForm && (
        <div className="mt-4 flex flex-wrap gap-3 rounded-xl border border-slate-200 bg-slate-50 p-4">
          <input value={title} onChange={(e) => setTitle(e.target.value)} placeholder="Titre" className="flex-1 rounded-lg border border-slate-200 px-3 py-2 text-sm" />
          <input value={category} onChange={(e) => setCategory(e.target.value)} placeholder="Catégorie" className="w-48 rounded-lg border border-slate-200 px-3 py-2 text-sm" />
          <button onClick={() => title.trim() && createMutation.mutate()} className="rounded-lg bg-violet-600 px-4 py-2 text-sm font-semibold text-white">Créer</button>
        </div>
      )}
      {error && <p className="mt-3 text-sm text-rose-600">{error}</p>}

      <div className="mt-6 space-y-4">
        {isLoading && <p className="text-sm text-slate-400">Chargement…</p>}
        {!isLoading && trainings.length === 0 && <p className="text-sm text-slate-400">Aucune formation disponible pour le moment.</p>}
        {trainings.map((training) => {
          const completionRate = training.stats.assigned > 0 ? Math.round((training.stats.completed / training.stats.assigned) * 100) : null;
          return (
            <div key={training.id} className="flex items-center justify-between gap-4 rounded-2xl border border-slate-200 p-4">
              <div>
                <Link href={`/training/${training.id}`} className="text-lg font-semibold text-slate-900 hover:text-violet-600 hover:underline">{training.title}</Link>
                <p className="mt-1 flex items-center gap-3 text-sm text-slate-500">
                  <span className="flex items-center gap-1"><Clock size={13} />{training.durationMinutes} min</span>
                  <span>{training.category}</span>
                  {training.isSystem && <span className="rounded-full bg-slate-100 px-2 py-0.5 text-[10px] font-semibold uppercase text-slate-500">Système</span>}
                </p>
              </div>
              <div className="text-right">
                <span className="rounded-full bg-slate-100 px-2 py-1 text-xs font-medium text-slate-700">
                  {completionRate !== null ? `${completionRate}% complété` : 'Aucune assignation'}
                </span>
                {training.stats.assigned > 0 && <p className="mt-1 text-[11px] text-slate-400">{training.stats.completed}/{training.stats.assigned} employés</p>}
              </div>
            </div>
          );
        })}
      </div>
    </div>
  );
}
