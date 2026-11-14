"use client";

import { Award, Check, Copy, Link2, Mail, Send, UserMinus } from 'lucide-react';
import { useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { apiFetch } from '../../lib/api';
import { downloadCsv, formatPercent, type CourseDetail } from '../../lib/course-learning';
import { friendlyError } from '../../lib/training';
import { useToast } from '../../lib/toast-context';
import { STATUS_STYLE } from '../training-report/ResultsTable';
import { InviteBadge } from './InviteBadge';

/** Who has this course, and what can still be done about it: a new personal link (the old one stops working) or taking the course
 * back from someone who has not started. Anyone with an attempt keeps their results — the server refuses to remove them. */
export function CourseAssignmentsPanel({ trainingId, onAssign }: { trainingId: string; onAssign: () => void }) {
  const toast = useToast();
  const queryClient = useQueryClient();
  const [link, setLink] = useState<{ assignmentId: string; url: string } | null>(null);
  const [copied, setCopied] = useState(false);
  const { data, isLoading } = useQuery<CourseDetail>({ queryKey: ['training-reports', 'detail', 'course', trainingId], queryFn: () => apiFetch(`/training-reports/courses/${trainingId}`), refetchInterval: (query) => (query.state.data?.people.some((p) => p.inviteStatus === 'PENDING') ? 1500 : false) });

  const regenerate = useMutation({
    mutationFn: (assignmentId: string) => apiFetch<{ assignmentId: string; path: string }>(`/training-assignments/${assignmentId}/link`, { method: 'POST' }),
    onSuccess: (r) => { setLink({ assignmentId: r.assignmentId, url: `${window.location.origin}${r.path}` }); setCopied(false); },
    onError: (cause) => toast.error(friendlyError(cause, 'update')),
  });
  const resend = useMutation({
    mutationFn: (assignmentId: string) => apiFetch(`/training-assignments/${assignmentId}/resend`, { method: 'POST' }),
    onSuccess: () => { toast.success('E-mail en cours d’envoi (nouveau lien).'); void queryClient.invalidateQueries({ queryKey: ['training-reports'] }); },
    onError: (cause) => toast.error(friendlyError(cause, 'update')),
  });
  const unassign = useMutation({
    mutationFn: (assignmentId: string) => apiFetch(`/training-assignments/${assignmentId}`, { method: 'DELETE' }),
    onSuccess: () => { toast.success('Assignation retirée.'); void queryClient.invalidateQueries({ queryKey: ['training-reports'] }); },
    onError: (cause) => toast.error(friendlyError(cause, 'update')),
  });
  // The same certificate the person already sees from their own course player / « Mon espace » — just
  // reachable here too now, so showing or re-sending one never requires going to find the employee's
  // own link first.
  const downloadCertificate = useMutation({
    mutationFn: ({ assignmentId, employeeName }: { assignmentId: string; employeeName: string }) => downloadCsv(`/training-assignments/${assignmentId}/certificate.pdf`, `certificat-${employeeName.toLowerCase().replace(/[^a-z0-9]+/g, '-')}.pdf`),
    onError: (cause) => toast.error(cause instanceof Error ? cause.message : 'Le certificat n’a pas pu être téléchargé.'),
  });
  const copy = async (url: string) => {
    try { await navigator.clipboard.writeText(url); setCopied(true); setTimeout(() => setCopied(false), 1500); } catch { toast.error('Copie impossible : sélectionnez le lien manuellement.'); }
  };

  const people = data?.people ?? [];
  return (
    <section aria-labelledby="assignments-title" className="overflow-hidden rounded-2xl border border-slate-200/80 dark:border-slate-800 bg-white dark:bg-slate-900 shadow-[0_2px_10px_rgba(15,23,42,0.025)]">
      <header className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-100 dark:border-slate-800 px-6 py-4">
        <div><h3 id="assignments-title" className="text-sm font-bold text-slate-900 dark:text-slate-100">Personnes assignées</h3><p className="text-xs text-slate-400 dark:text-slate-500">{isLoading ? '…' : people.length === 0 ? 'Personne pour le moment' : `${people.length} personne${people.length > 1 ? 's' : ''}`}</p></div>
        <button type="button" onClick={onAssign} className="inline-flex min-h-9 items-center gap-1.5 rounded-lg bg-violet-600 px-3.5 text-xs font-semibold text-white hover:bg-violet-700"><Send size={13} aria-hidden />Assigner</button>
      </header>
      {people.length === 0 ? (
        <p className="px-6 py-10 text-center text-sm text-slate-400 dark:text-slate-500">{isLoading ? 'Chargement…' : 'Cette formation n’est assignée à personne. Assignez-le à des personnes ou à des groupes.'}</p>
      ) : (
        <ul className="divide-y divide-slate-100 dark:divide-slate-800">
          {people.map((p) => (
            <li key={p.assignmentId} className="px-6 py-3">
              <div className="flex flex-wrap items-center gap-x-4 gap-y-2">
                <span className="min-w-0 flex-1 truncate text-sm font-medium text-slate-800 dark:text-slate-200">{p.employeeName}</span>
                <span className="inline-flex items-center gap-2 text-xs font-medium text-slate-600 dark:text-slate-400"><span aria-hidden className="h-2 w-2 rounded-full" style={{ backgroundColor: STATUS_STYLE[p.status].dot }} />{STATUS_STYLE[p.status].label}</span>
                <InviteBadge status={p.inviteStatus} error={p.inviteError} />
                <span className="w-12 text-right text-sm font-semibold tabular-nums text-slate-700 dark:text-slate-300">{formatPercent(p.bestScore)}</span>
                <span className="flex items-center gap-1">
                  {p.status === 'COMPLETED' && <button type="button" onClick={() => downloadCertificate.mutate({ assignmentId: p.assignmentId, employeeName: p.employeeName })} disabled={downloadCertificate.isPending} title="Télécharger le certificat de réussite" className="inline-flex items-center gap-1.5 rounded-md px-2 py-1.5 text-xs font-semibold text-violet-600 hover:bg-violet-50 disabled:opacity-50"><Award size={13} aria-hidden />Certificat</button>}
                  {p.status !== 'COMPLETED' && <button type="button" onClick={() => resend.mutate(p.assignmentId)} disabled={resend.isPending || p.inviteStatus === 'PENDING'} title="Envoyer à nouveau l’e-mail (avec un nouveau lien : l’ancien ne fonctionnera plus)" className="inline-flex items-center gap-1.5 rounded-md px-2 py-1.5 text-xs font-semibold text-violet-600 hover:bg-violet-50 disabled:opacity-50"><Mail size={13} aria-hidden />{p.inviteStatus === 'SENT' ? 'Renvoyer' : 'Envoyer'} l’e-mail</button>}
                  <button type="button" onClick={() => regenerate.mutate(p.assignmentId)} disabled={regenerate.isPending} title="Générer un nouveau lien (l’ancien ne fonctionnera plus)" className="inline-flex items-center gap-1.5 rounded-md px-2 py-1.5 text-xs font-semibold text-violet-600 hover:bg-violet-50 disabled:opacity-50"><Link2 size={13} aria-hidden />Nouveau lien</button>
                  {p.status === 'ASSIGNED' && <button type="button" onClick={() => { if (confirm(`Retirer cette formation à ${p.employeeName} ?`)) unassign.mutate(p.assignmentId); }} disabled={unassign.isPending} className="inline-flex items-center gap-1.5 rounded-md px-2 py-1.5 text-xs font-semibold text-slate-500 dark:text-slate-400 hover:bg-rose-50 hover:text-rose-600 disabled:opacity-50"><UserMinus size={13} aria-hidden />Retirer</button>}
                </span>
              </div>
              {link?.assignmentId === p.assignmentId && (
                <div className="mt-2 flex flex-wrap items-center gap-2 rounded-lg bg-amber-50 px-3 py-2">
                  <code className="min-w-0 flex-1 truncate text-[11px] text-amber-900">{link.url}</code>
                  <button type="button" onClick={() => void copy(link.url)} className="inline-flex items-center gap-1.5 text-xs font-semibold text-amber-900 hover:underline">{copied ? <Check size={13} aria-hidden /> : <Copy size={13} aria-hidden />}{copied ? 'Copié' : 'Copier'}</button>
                </div>
              )}
            </li>
          ))}
        </ul>
      )}
    </section>
  );
}
