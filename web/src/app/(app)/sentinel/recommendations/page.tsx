"use client";

import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { ChevronDown } from 'lucide-react';
import Link from 'next/link';
import { useState } from 'react';
import { cardClass, ConnectFirst, inputClass, LoadError, Loading, PageHeader, selectClass, SeverityChip } from '../../../../components/sentinel/ui';
import { apiFetch } from '../../../../lib/api';
import { useAuth } from '../../../../lib/auth-context';
import { dateTime, RECOMMENDATION_STATUS_LABEL, type Recommendation, type RecommendationStatus } from '../../../../lib/sentinel';
import { useToast } from '../../../../lib/toast-context';

function RecommendationCard({ item, canManage }: { item: Recommendation; canManage: boolean }) {
  const toast = useToast();
  const client = useQueryClient();
  const [note, setNote] = useState(item.statusNote ?? '');
  const history = useQuery<Array<{ fromStatus: RecommendationStatus | null; toStatus: RecommendationStatus; note: string | null; actor: string; at: string }>>({ queryKey: ['sentinel', 'recommendation-history', item.key], queryFn: () => apiFetch(`/sentinel/recommendations/${item.key}/history`), enabled: false });
  const update = useMutation({
    mutationFn: (status: RecommendationStatus) => apiFetch(`/sentinel/recommendations/${item.key}`, { method: 'PATCH', body: JSON.stringify({ status, ...(note.trim() ? { note: note.trim() } : {}) }) }),
    onSuccess: () => { toast.success('Statut enregistré. Les constats restent inchangés jusqu’à la prochaine collecte.'); void client.invalidateQueries({ queryKey: ['sentinel'] }); },
    onError: (cause) => toast.error(cause instanceof Error ? cause.message : 'Action impossible'),
  });
  return (
    <details className={`${cardClass} group`} onToggle={(event) => { if ((event.target as HTMLDetailsElement).open && !history.data) void history.refetch(); }}>
      <summary className="flex cursor-pointer list-none items-start gap-3 p-4 [&::-webkit-details-marker]:hidden">
        <span className="mt-0.5 w-8 shrink-0 text-sm font-bold text-slate-500 dark:text-slate-400">{item.priority}</span>
        <span className="min-w-0 grow">
          <span className="block text-sm font-semibold text-slate-900 dark:text-slate-100">{item.title}</span>
          <span className="mt-0.5 block text-xs text-slate-600 dark:text-slate-400">{item.risk}</span>
          <span className="mt-1.5 flex flex-wrap items-center gap-2 text-xs text-slate-500 dark:text-slate-400"><SeverityChip severity={item.maxSeverity} />{item.affected} élément{item.affected > 1 ? 's' : ''} concerné{item.affected > 1 ? 's' : ''}{item.privilegedAffected > 0 ? `, dont ${item.privilegedAffected} privilégié${item.privilegedAffected > 1 ? 's' : ''}` : ''} · Effort {item.effort.toLowerCase()} · {RECOMMENDATION_STATUS_LABEL[item.status]}</span>
        </span>
        <ChevronDown size={16} aria-hidden className="mt-1 shrink-0 text-slate-400 transition-transform group-open:rotate-180 motion-reduce:transition-none" />
      </summary>
      <div className="space-y-4 border-t border-slate-100 p-4 text-sm leading-6 text-slate-700 dark:border-slate-800 dark:text-slate-300">
        <p>{item.explanation}</p>
        <div><h4 className="font-semibold text-slate-900 dark:text-slate-100">Étapes de correction</h4><ol className="mt-1 list-decimal space-y-1 pl-5">{item.steps.map((step) => <li key={step}>{step}</li>)}</ol></div>
        {item.prerequisites.length > 0 && <p><span className="font-semibold">Prérequis :</span> {item.prerequisites.join(' ')}</p>}
        {item.license && <p><span className="font-semibold">Licence :</span> {item.license}</p>}
        <p className="text-xs text-slate-500 dark:text-slate-400"><span className="font-semibold">Justification technique :</span> {item.technical}</p>
        <p className="text-xs text-slate-500 dark:text-slate-400">Contrôles concernés : {item.controls.map((c, index) => <span key={c.id}>{index > 0 ? ', ' : ''}<Link href={`/sentinel/findings`} className="underline">{c.name}</Link></span>)}.</p>
        <div className="rounded-xl bg-slate-50 p-3 dark:bg-slate-800/50">
          <p className="text-xs text-slate-600 dark:text-slate-400">Humely n’exécute aucune de ces actions. Ce statut est une déclaration de votre part : il ne modifie ni les constats ni les contrôles, qui changent seulement quand une collecte ne voit plus le risque.</p>
          {canManage && (
            <div className="mt-2 grid gap-2 sm:grid-cols-[minmax(0,1fr)_auto]">
              <label><span className="sr-only">Note</span><input value={note} onChange={(e) => setNote(e.target.value)} maxLength={500} placeholder="Note (facultatif) : ticket, justification…" className={inputClass} /></label>
              <label><span className="sr-only">Statut</span><select value={item.status} disabled={update.isPending} onChange={(e) => update.mutate(e.target.value as RecommendationStatus)} className={selectClass}>{(Object.keys(RECOMMENDATION_STATUS_LABEL) as RecommendationStatus[]).map((s) => <option key={s} value={s}>{RECOMMENDATION_STATUS_LABEL[s]}</option>)}</select></label>
            </div>
          )}
          {history.data && history.data.length > 0 && <ul className="mt-2 space-y-0.5 text-xs text-slate-600 dark:text-slate-400">{history.data.map((h) => <li key={h.at}>{dateTime(h.at)} · {h.actor} · {RECOMMENDATION_STATUS_LABEL[h.toStatus]}{h.note ? ` : ${h.note}` : ''}</li>)}</ul>}
        </div>
      </div>
    </details>
  );
}

export default function SentinelRecommendationsPage() {
  const { hasPermission } = useAuth();
  const query = useQuery<{ items: Recommendation[]; ordering: string }>({ queryKey: ['sentinel', 'recommendations'], queryFn: () => apiFetch('/sentinel/recommendations') });
  const connections = useQuery<{ connections: unknown[] }>({ queryKey: ['sentinel', 'connections'], queryFn: () => apiFetch('/sentinel/connections') });
  const canManage = hasPermission('sentinel.recommendations.manage');
  return (
    <div className="space-y-5">
      <PageHeader title="Recommandations" description="Quoi faire, dans quel ordre, à partir des constats ouverts. Chacune repose sur des constats réels." />
      {query.isLoading ? <Loading /> : query.isError ? <LoadError error={query.error} onRetry={() => void query.refetch()} /> : connections.data && connections.data.connections.length === 0 ? <ConnectFirst canManage={hasPermission('sentinel.connections.manage')} /> : query.data && query.data.items.length === 0 ? (
        <div className={`${cardClass} px-6 py-10 text-center`}><p className="text-sm font-semibold text-slate-700 dark:text-slate-300">Aucune recommandation pour l’instant.</p><p className="mx-auto mt-1 max-w-md text-sm text-slate-500 dark:text-slate-400">Aucun constat ouvert ne l’exige. Vérifiez sur la vue d’ensemble que tous les contrôles ont pu conclure.</p></div>
      ) : query.data && (
        <>
          <p className="text-xs text-slate-600 dark:text-slate-400">{query.data.ordering}</p>
          <div className="space-y-3">{query.data.items.map((item) => <RecommendationCard key={item.key} item={item} canManage={canManage} />)}</div>
        </>
      )}
    </div>
  );
}
