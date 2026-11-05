"use client";

import Link from 'next/link';
import { ArrowRight, CheckCircle2, Layers, Users, X } from 'lucide-react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { apiFetch } from '../../lib/api';
import { useToast } from '../../lib/toast-context';
import { PRIORITY_BANDS, PRIORITY_META, relativeDays, type ActionCenterData, type ActionItem } from '../../lib/risk';

function Item({ item, onDismiss, dismissing, minGroupSize = 5, rank }: { item: ActionItem; onDismiss?: () => void; dismissing?: boolean; minGroupSize?: number; rank: number }) {
  const meta = PRIORITY_META[item.priority.band];
  const Icon = meta.icon;
  const people = item.affectedHidden ? `Moins de ${minGroupSize} personnes` : item.affected === null ? null : `${item.affected} personne${item.affected > 1 ? 's' : ''}`;
  return (
    <li className="flex gap-4 px-5 py-4">
      <span aria-hidden className="mt-0.5 w-5 shrink-0 text-right text-sm font-bold tabular-nums text-slate-400 dark:text-slate-500">{rank}</span>
      <div className="min-w-0 flex-1">
        <div className="flex flex-wrap items-center gap-x-2 gap-y-1">
          <span className={`inline-flex items-center gap-1 rounded-full px-2 py-0.5 text-[11px] font-bold ring-1 ring-inset ${meta.chip}`}><Icon size={12} aria-hidden />Priorité {meta.label.toLowerCase()}</span>
          {item.source === 'COMBINATION' && <span title="Déclenchée par plusieurs signaux observés ensemble chez les mêmes personnes" className="inline-flex items-center gap-1 rounded-full bg-violet-50 px-2 py-0.5 text-[11px] font-semibold text-violet-700 ring-1 ring-inset ring-violet-200 dark:bg-violet-500/15 dark:text-violet-300 dark:ring-violet-500/30"><Layers size={11} aria-hidden />Combinaison de signaux</span>}
          {people && <span className="inline-flex items-center gap-1 text-xs font-medium text-slate-600 dark:text-slate-300"><Users size={12} aria-hidden />{people}{item.affected !== null && item.population > 0 ? ` sur ${item.population}` : ''}</span>}
          {item.createdAt && <span className="text-xs text-slate-500 dark:text-slate-400">· détectée {relativeDays(item.createdAt).toLowerCase()}</span>}
        </div>
        <h4 className="mt-1.5 text-sm font-semibold text-slate-900 dark:text-slate-100">{item.title}</h4>
        <p className="mt-1 text-sm leading-6 text-slate-600 dark:text-slate-400">{item.reason}</p>
        {item.expectedOutcome && <p className="mt-0.5 text-xs leading-5 text-slate-500 dark:text-slate-400"><span className="font-semibold">Effet attendu, non garanti : </span>{item.expectedOutcome}</p>}
        <div className="mt-3 flex flex-wrap items-center gap-2">
          <Link href={item.action.href} className="inline-flex min-h-9 items-center gap-1.5 rounded-lg bg-slate-950 px-3 text-xs font-semibold text-white outline-none hover:bg-slate-800 focus-visible:ring-2 focus-visible:ring-violet-400 focus-visible:ring-offset-2 dark:bg-violet-600 dark:hover:bg-violet-500 dark:focus-visible:ring-offset-slate-900">{item.action.label}<ArrowRight size={12} aria-hidden /></Link>
          {item.reviewHref && <Link href={item.reviewHref} className="inline-flex min-h-9 items-center gap-1.5 rounded-lg border border-slate-200 px-3 text-xs font-semibold text-slate-700 outline-none hover:bg-slate-50 focus-visible:ring-2 focus-visible:ring-violet-400 dark:border-slate-700 dark:text-slate-300 dark:hover:bg-slate-800">Voir les personnes</Link>}
          {onDismiss && <button type="button" onClick={onDismiss} disabled={dismissing} aria-label={`Ignorer « ${item.title} » pendant 30 jours`} title="Masquée 30 jours ; elle revient si les chiffres la justifient toujours" className="ml-auto inline-flex min-h-9 items-center gap-1 rounded-lg px-2 text-xs text-slate-500 outline-none hover:bg-slate-50 hover:text-slate-700 focus-visible:ring-2 focus-visible:ring-violet-400 disabled:opacity-50 dark:text-slate-400 dark:hover:bg-slate-800 dark:hover:text-slate-200"><X size={13} aria-hidden />Ignorer 30 jours</button>}
        </div>
      </div>
    </li>
  );
}

/**
 * Priority actions of the organisation, in priority order: what to do, for how many people, how urgent, and why. Every item shows
 * the numbers that triggered it; the "effect" is an expectation, never a promise. Small counts are hidden from viewers who cannot
 * see individuals.
 */
export function ActionCenter({ canManage }: { canManage: boolean }) {
  const queryClient = useQueryClient();
  const toast = useToast();
  const { data, isLoading, isError, refetch } = useQuery<ActionCenterData>({ queryKey: ['risk', 'action-center'], queryFn: () => apiFetch('/risk/action-center') });
  const dismiss = useMutation({
    mutationFn: (id: string) => apiFetch(`/risk/recommendations/${id}/dismiss`, { method: 'POST' }),
    onSuccess: () => { toast.success('Action masquée pendant 30 jours.'); void queryClient.invalidateQueries({ queryKey: ['risk'] }); },
    onError: (cause) => toast.error(cause instanceof Error ? cause.message : 'Action impossible'),
  });

  if (isLoading) return <div role="status" aria-label="Chargement des actions" className="h-64 animate-pulse rounded-2xl bg-slate-100 motion-reduce:animate-none dark:bg-slate-800" />;
  if (isError || !data) return <p role="alert" className="rounded-2xl border border-rose-200 bg-rose-50 p-4 text-sm text-rose-700 dark:border-rose-500/30 dark:bg-rose-500/10 dark:text-rose-300">Impossible de charger les actions. <button type="button" onClick={() => void refetch()} className="font-semibold underline">Réessayer</button></p>;

  return (
    <section aria-labelledby="risk-actions-list" className="space-y-3">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <h3 id="risk-actions-list" className="text-base font-semibold text-slate-900 dark:text-slate-100">{data.items.length === 0 ? 'Aucune action à mener' : `${data.items.length} action${data.items.length > 1 ? 's' : ''} à mener, par ordre de priorité`}</h3>
        <ul aria-label="Répartition par priorité" className="flex flex-wrap gap-1.5">
          {PRIORITY_BANDS.map((band) => {
            const meta = PRIORITY_META[band];
            const Icon = meta.icon;
            return <li key={band} className={`inline-flex items-center gap-1.5 rounded-full px-2.5 py-1 text-xs font-semibold ring-1 ring-inset ${data.bands[band] === 0 ? 'bg-transparent text-slate-500 ring-slate-200 dark:text-slate-400 dark:ring-slate-700' : meta.chip}`}><Icon size={12} aria-hidden /><span className="tabular-nums">{data.bands[band]}</span>{meta.label}</li>;
          })}
        </ul>
      </div>

      {data.items.length === 0 ? (
        <p className="rounded-2xl border border-dashed border-slate-300 px-6 py-10 text-center text-sm text-slate-500 dark:border-slate-700 dark:text-slate-400">Rien ne justifie d’agir pour le moment : aucune règle n’est déclenchée par les résultats actuels.</p>
      ) : (
        <ol className="divide-y divide-slate-100 rounded-2xl border border-slate-200/80 bg-white shadow-[0_2px_10px_rgba(15,23,42,0.025)] dark:divide-slate-800 dark:border-slate-800 dark:bg-slate-900">
          {data.items.map((item, i) => <Item key={item.key} rank={i + 1} minGroupSize={data.minGroupSize} item={item} dismissing={dismiss.isPending} onDismiss={canManage && item.recommendationId ? () => dismiss.mutate(item.recommendationId!) : undefined} />)}
        </ol>
      )}

      {data.resolved.length > 0 && (
        <details className="rounded-2xl border border-slate-200/80 bg-white px-5 py-3 dark:border-slate-800 dark:bg-slate-900">
          <summary className="cursor-pointer text-sm font-semibold text-slate-700 dark:text-slate-300">Résolues récemment ({data.resolved.length})</summary>
          <p className="mt-2 text-xs text-slate-500 dark:text-slate-400">Réglées d’elles-mêmes : les chiffres qui les avaient déclenchées ne les justifient plus (ce n’est pas la même chose que « Ignorer »).</p>
          <ul className="mt-2 space-y-1.5 pb-1">
            {data.resolved.map((r, i) => <li key={`${r.ruleCode}-${i}`} className="flex items-center gap-2 text-sm text-slate-600 dark:text-slate-400"><CheckCircle2 size={14} aria-hidden className="shrink-0 text-emerald-600 dark:text-emerald-400" /><span className="flex-1">{r.title}</span><span className="text-xs text-slate-500 dark:text-slate-400">{relativeDays(r.closedAt)}</span></li>)}
          </ul>
        </details>
      )}
    </section>
  );
}
