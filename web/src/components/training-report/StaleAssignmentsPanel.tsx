"use client";

import { AlertTriangle, ChevronDown, Mail } from 'lucide-react';
import { useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { apiFetch } from '../../lib/api';
import { useAuth } from '../../lib/auth-context';
import { useToast } from '../../lib/toast-context';
import { friendlyError } from '../../lib/training';
import { InviteBadge } from '../training/InviteBadge';
import type { StaleAssignment } from '../../lib/course-learning';

const THRESHOLDS = [7, 14, 30] as const;
const COLLAPSED_COUNT = 5;

/**
 * The report tables below answer "what happened"; this answers "who do I need to follow up with today". An assignment
 * nobody has finished after two weeks is easy to lose track of once there are more than a handful of people and courses —
 * this turns that into a short, actionable list instead of something the admin would have to reconstruct by sorting and
 * scanning the full table by hand.
 *
 * The header and threshold selector stay visible even with nothing to show at the current threshold — hiding the whole
 * section on an empty result would also hide the only way to check a shorter window, a dead end the first version of this
 * had. The empty state itself stays a single quiet line rather than a banner: it's confirmation the check actually ran,
 * not something worth an icon.
 */
export function StaleAssignmentsPanel() {
  const { hasPermission } = useAuth();
  const toast = useToast();
  const queryClient = useQueryClient();
  const canAssign = hasPermission('training.edit');
  const [days, setDays] = useState<(typeof THRESHOLDS)[number]>(14);
  const [expanded, setExpanded] = useState(false);
  const { data, isLoading } = useQuery<StaleAssignment[]>({ queryKey: ['training-reports', 'stale', days], queryFn: () => apiFetch(`/training-reports/stale?days=${days}`) });

  const resend = useMutation({
    mutationFn: (assignmentId: string) => apiFetch(`/training-assignments/${assignmentId}/resend`, { method: 'POST' }),
    onSuccess: () => { toast.success('E-mail en cours d’envoi (nouveau lien).'); void queryClient.invalidateQueries({ queryKey: ['training-reports'] }); },
    onError: (cause) => toast.error(friendlyError(cause, 'update')),
  });

  const rows = data ?? [];
  const empty = !isLoading && rows.length === 0;
  const visible = expanded ? rows : rows.slice(0, COLLAPSED_COUNT);

  return (
    <section aria-labelledby="stale-title" className={`rounded-2xl border p-5 ${empty ? 'border-slate-200/80 dark:border-slate-800 bg-white dark:bg-slate-900' : 'border-amber-200 bg-amber-50/60 dark:border-amber-500/30 dark:bg-amber-500/10'}`}>
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-start gap-2.5">
          {!empty && <AlertTriangle size={17} className="mt-0.5 shrink-0 text-amber-600 dark:text-amber-400" aria-hidden />}
          <div>
            <h3 id="stale-title" className={`text-sm font-bold ${empty ? 'text-slate-800 dark:text-slate-200' : 'text-amber-950 dark:text-amber-100'}`}>
              {isLoading ? 'Personnes à relancer' : empty ? 'Personne à relancer' : `${rows.length} personne${rows.length > 1 ? 's' : ''} à relancer`}
            </h3>
            <p className={`text-xs ${empty ? 'text-slate-500 dark:text-slate-400' : 'text-amber-800 dark:text-amber-200/80'}`}>{empty ? `Aucune assignation en attente depuis ${days} jours ou plus.` : `Assigné depuis au moins ${days} jours, toujours pas terminé.`}</p>
          </div>
        </div>
        <div role="group" aria-label="Seuil de relance" className={`flex shrink-0 rounded-lg border p-0.5 ${empty ? 'border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800' : 'border-amber-200 bg-white dark:border-amber-500/30 dark:bg-slate-900'}`}>
          {THRESHOLDS.map((t) => (
            <button key={t} type="button" aria-pressed={days === t} onClick={() => setDays(t)} className={`min-h-7 rounded-md px-2.5 text-[11px] font-semibold ${days === t ? (empty ? 'bg-slate-800 text-white dark:bg-violet-600' : 'bg-amber-600 text-white') : empty ? 'text-slate-500 dark:text-slate-400 hover:bg-white dark:hover:bg-slate-900' : 'text-amber-700 hover:bg-amber-50 dark:text-amber-300 dark:hover:bg-amber-500/10'}`}>{t}j</button>
          ))}
        </div>
      </div>

      {!empty && (
        <>
          <ul className="mt-3.5 divide-y divide-amber-200/70 dark:divide-amber-500/20">
            {visible.map((r) => (
              <li key={r.assignmentId} className="flex flex-wrap items-center gap-x-4 gap-y-1.5 py-2.5">
                <div className="min-w-0 flex-1">
                  <p className="truncate text-sm font-medium text-amber-950 dark:text-amber-50">{r.employeeName}</p>
                  <p className="truncate text-xs text-amber-700 dark:text-amber-200/70">{r.trainingTitle}</p>
                </div>
                <InviteBadge status={r.inviteStatus} error={null} />
                <span className="shrink-0 text-xs font-semibold tabular-nums text-amber-800 dark:text-amber-200" title="Jours depuis l’assignation">{r.daysSinceAssigned} j</span>
                {canAssign && (
                  <button type="button" onClick={() => resend.mutate(r.assignmentId)} disabled={resend.isPending || r.inviteStatus === 'PENDING'} title="Envoyer à nouveau l’e-mail (avec un nouveau lien : l’ancien ne fonctionnera plus)" className="inline-flex shrink-0 items-center gap-1.5 rounded-md px-2 py-1.5 text-xs font-semibold text-violet-700 dark:text-violet-300 outline-none hover:bg-white dark:hover:bg-slate-900 focus-visible:ring-2 focus-visible:ring-violet-400 disabled:opacity-50">
                    <Mail size={13} aria-hidden />Relancer
                  </button>
                )}
              </li>
            ))}
          </ul>

          {rows.length > COLLAPSED_COUNT && (
            <button type="button" onClick={() => setExpanded((v) => !v)} className="mt-2 inline-flex items-center gap-1 text-xs font-semibold text-amber-800 dark:text-amber-200 outline-none hover:underline focus-visible:underline">
              {expanded ? 'Voir moins' : `Voir les ${rows.length - COLLAPSED_COUNT} autres`}<ChevronDown size={13} aria-hidden className={expanded ? 'rotate-180' : ''} />
            </button>
          )}
        </>
      )}
    </section>
  );
}
