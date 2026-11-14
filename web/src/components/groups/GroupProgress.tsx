"use client";

import Link from 'next/link';
import { useQuery } from '@tanstack/react-query';
import { apiFetch } from '../../lib/api';

type Progress = {
  groupId: string;
  people: { total: number; upToDate: number; inProgress: number; neverStarted: number; overdue: number; inviteFailed: number; none: number };
  assigned: number;
  completed: number;
  completionRate: number | null;
};

/**
 * How a group stands on training: the share of assigned courses completed, and its active members told apart by situation. Each situation that
 * needs action links to the Employees list already filtered on this group — the work queue, one click away.
 */
export function GroupProgress({ groupId, enabled }: { groupId: string; enabled: boolean }) {
  const { data, isLoading, isError } = useQuery<Progress>({ queryKey: ['employees', 'group-progress', groupId], queryFn: () => apiFetch(`/groups/${groupId}/progress`), enabled, staleTime: 15_000, retry: false });
  if (!enabled || isError) return null;
  if (isLoading || !data) return <div role="status" aria-label="Chargement de la progression" className="mx-5 my-4 h-14 animate-pulse rounded-xl bg-slate-100 dark:bg-slate-800 motion-reduce:animate-none md:mx-6" />;
  const { people } = data;
  if (people.total === 0) return null;
  const link = (segment: string) => `/employees?group=${groupId}&segment=${segment}`;
  const chips: Array<{ label: string; n: number; tone: string; href?: string }> = [
    { label: 'à jour', n: people.upToDate, tone: 'text-emerald-700 dark:text-emerald-300' },
    { label: 'en cours', n: people.inProgress, tone: 'text-sky-700 dark:text-sky-300' },
    { label: 'en retard', n: people.overdue, tone: 'text-rose-700 dark:text-rose-300', href: link('overdue') },
    { label: 'jamais démarré', n: people.neverStarted, tone: 'text-amber-800 dark:text-amber-300', href: link('never_started') },
    { label: people.inviteFailed > 1 ? 'invitations échouées' : 'invitation échouée', n: people.inviteFailed, tone: 'text-amber-800 dark:text-amber-300', href: link('invite_failed') },
    { label: 'sans formation', n: people.none, tone: 'text-slate-500 dark:text-slate-400' },
  ].filter((c) => c.n > 0);
  return (
    <div className="border-b border-slate-100 px-5 py-4 dark:border-slate-800 md:px-6" aria-label="Progression de la formation du groupe">
      <div className="flex flex-wrap items-baseline justify-between gap-2">
        <p className="text-sm font-semibold text-slate-900 dark:text-slate-100">{data.completionRate === null ? 'Aucune formation assignée à ce groupe' : <>{data.completionRate} % <span className="font-normal text-slate-500 dark:text-slate-400">des formations assignées sont terminées ({data.completed} sur {data.assigned})</span></>}</p>
        <p className="text-xs text-slate-500 dark:text-slate-400">{people.total} membre{people.total > 1 ? 's' : ''} actif{people.total > 1 ? 's' : ''}</p>
      </div>
      {data.completionRate !== null && <div className="mt-2 h-1.5 overflow-hidden rounded-full bg-slate-100 dark:bg-slate-800" role="img" aria-label={`${data.completionRate} % terminé`}><div className="h-full rounded-full bg-emerald-500" style={{ width: `${data.completionRate}%` }} /></div>}
      {chips.length > 0 && (
        <ul className="mt-2.5 flex flex-wrap gap-x-4 gap-y-1 text-xs">
          {chips.map((c) => (
            <li key={c.label}>{c.href ? <Link href={c.href} className={`font-semibold hover:underline ${c.tone}`}>{c.n} {c.label}</Link> : <span className={`font-semibold ${c.tone}`}>{c.n} {c.label}</span>}</li>
          ))}
        </ul>
      )}
    </div>
  );
}
