"use client";

import Link from 'next/link';
import { useState } from 'react';
import { AlertTriangle, ArrowLeft, Loader2, Trash2 } from 'lucide-react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { apiFetch } from '../../../../lib/api';
import { useAuth } from '../../../../lib/auth-context';
import { useToast } from '../../../../lib/toast-context';
import { ConfirmDialog } from '../../../../components/ui/ConfirmDialog';

type DeletionRequest = { id: string; name: string; requestedAt: string; requestedBy: string | null; scheduledDeletionAt: string };

export default function AdminDeletionRequestsPage() {
  const { user } = useAuth();
  const toast = useToast();
  const queryClient = useQueryClient();
  const [executing, setExecuting] = useState<string | null>(null);
  const [pending, setPending] = useState<DeletionRequest | null>(null);

  const { data, isLoading } = useQuery<DeletionRequest[]>({
    queryKey: ['admin-deletion-requests'],
    queryFn: () => apiFetch('/admin/organizations/deletion-requests'),
    enabled: Boolean(user?.isPlatformAdmin),
  });

  const execute = useMutation({
    mutationFn: (id: string) => apiFetch(`/admin/organizations/deletion-requests/${id}/execute`, { method: 'POST' }),
    onSuccess: () => {
      toast.success('Organisation supprimée.');
      queryClient.invalidateQueries({ queryKey: ['admin-deletion-requests'] });
    },
    onError: (cause) => toast.error(cause instanceof Error ? cause.message : 'La suppression a échoué.'),
    onSettled: () => setExecuting(null),
  });

  function handleExecute(req: DeletionRequest) {
    setPending(null);
    setExecuting(req.id);
    execute.mutate(req.id);
  }

  if (!user?.isPlatformAdmin) {
    return <div className="rounded-2xl border border-rose-200 bg-rose-50 p-8 text-sm text-rose-700">Réservé à l’équipe Humely.</div>;
  }

  return (
    <div className="space-y-6 pb-16">
      <Link href="/admin" className="inline-flex items-center gap-2 text-xs font-semibold text-slate-500 dark:text-slate-400 hover:text-slate-800 dark:hover:text-slate-200"><ArrowLeft size={14} />Administration</Link>
      <div>
        <h2 className="flex items-center gap-2 text-2xl font-bold tracking-tight text-slate-950 dark:text-slate-100"><AlertTriangle size={22} className="text-rose-600" />Demandes de suppression d’organisation</h2>
        <p className="mt-2 max-w-2xl text-sm text-slate-500 dark:text-slate-400">Chaque organisation ci-dessous a été explicitement demandée en suppression par son propriétaire. Une fois les 30 jours écoulés, la suppression est exécutée automatiquement chaque nuit, sans intervention : vous pouvez ici exécuter une demande en avance. L’exécution est définitive et irréversible.</p>
      </div>

      {isLoading ? (
        <p className="text-sm text-slate-400 dark:text-slate-500">Chargement…</p>
      ) : !data || data.length === 0 ? (
        <p className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-8 text-center text-sm text-slate-400 dark:text-slate-500">Aucune demande en attente.</p>
      ) : (
        <div className="space-y-3">
          {data.map((req) => (
            <div key={req.id} className="flex flex-wrap items-center justify-between gap-4 rounded-2xl border border-rose-200 bg-rose-50/30 p-5">
              <div>
                <p className="font-semibold text-slate-900 dark:text-slate-100">{req.name}</p>
                <p className="mt-1 text-xs text-slate-500 dark:text-slate-400">Demandée le {new Date(req.requestedAt).toLocaleString('fr-FR')} — prévue le {new Date(req.scheduledDeletionAt).toLocaleDateString('fr-FR')}</p>
              </div>
              <button
                type="button"
                disabled={executing === req.id}
                onClick={() => setPending(req)}
                className="inline-flex items-center gap-2 rounded-full bg-rose-600 px-4 py-2.5 text-sm font-semibold text-white outline-none hover:bg-rose-500 disabled:cursor-not-allowed disabled:opacity-60"
              >
                {executing === req.id ? <Loader2 size={15} className="animate-spin" aria-hidden /> : <Trash2 size={15} aria-hidden />}
                Supprimer définitivement
              </button>
            </div>
          ))}
        </div>
      )}
      <ConfirmDialog
        open={pending !== null}
        onClose={() => setPending(null)}
        onConfirm={() => pending && handleExecute(pending)}
        title={`Supprimer définitivement « ${pending?.name ?? ''} » ?`}
        description="Action irréversible, exécutée maintenant."
        consequences={['Employés, campagnes, résultats, formations, réglages et membres de cette organisation sont supprimés.', 'Les comptes qui n’appartiennent à aucune autre organisation sont supprimés aussi.', 'Aucune sauvegarde ne permet de les restaurer depuis l’application.']}
        requireText={pending?.name}
        confirmLabel="Supprimer définitivement"
        pending={execute.isPending}
      />
    </div>
  );
}
