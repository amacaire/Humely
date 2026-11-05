"use client";

import { useState } from 'react';
import { Check, Copy, Link2, Loader2 } from 'lucide-react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { apiFetch } from '../../lib/api';
import { useToast } from '../../lib/toast-context';
import { SHARE_STATE_LABEL, viewsLabel, type ShareRow } from '../../lib/portfolio-advanced';

const when = (iso: string) => new Date(iso).toLocaleDateString('fr-FR', { day: 'numeric', month: 'long', year: 'numeric' });

/**
 * The client's read-only space, for its executive: a public link with no account, aggregates only (risk level and trend, the three rates, the evolution, the
 * names of recent campaigns). It expires, it can be withdrawn at any time, and the client sees in its own history that it was created and how often it is read.
 */
export function ClientSharePanel({ clientId }: { clientId: string }) {
  const toast = useToast();
  const queryClient = useQueryClient();
  const { data, isError, error } = useQuery<ShareRow[]>({ queryKey: ['client-shares', clientId], queryFn: () => apiFetch(`/portfolio/${clientId}/shares`), retry: false });
  const [label, setLabel] = useState('');
  const [days, setDays] = useState('30');
  const [benchmark, setBenchmark] = useState(false);
  const [link, setLink] = useState<{ url: string; expiresAt: string } | null>(null);
  const [copied, setCopied] = useState(false);
  const refresh = () => void queryClient.invalidateQueries({ queryKey: ['client-shares', clientId] });

  const create = useMutation({
    mutationFn: () => apiFetch<{ url: string; expiresAt: string }>(`/portfolio/${clientId}/shares`, { method: 'POST', body: JSON.stringify({ label, days: Number(days), includeBenchmark: benchmark }) }),
    onSuccess: (r) => { setLink(r); setCopied(false); setLabel(''); refresh(); },
    onError: (e) => toast.error(e instanceof Error ? e.message : 'Création impossible'),
  });
  const revoke = useMutation({ mutationFn: (id: string) => apiFetch(`/portfolio/${clientId}/shares/${id}`, { method: 'DELETE' }), onSuccess: () => { refresh(); toast.success('Lien retiré : il ne fonctionne plus.'); }, onError: (e) => toast.error(e instanceof Error ? e.message : 'Action impossible') });

  // Not offered when the API says the person cannot create one here (a missing right is not an error to show).
  if (isError) return <p className="text-xs text-slate-600 dark:text-slate-400">{(error as Error).message}</p>;
  return (
    <div>
      <p className="mt-1 text-xs text-slate-600 dark:text-slate-400">Un lien public, sans compte, pour montrer au dirigeant du client où il en est : niveau de risque, évolution, taux, campagnes récentes. Jamais une personne ni un chiffre individuel. Le lien expire, et vous pouvez le retirer à tout moment ; le client voit dans son historique qu’il existe.</p>
      {link && (
        <div role="status" className="mt-3 rounded-xl border border-amber-300 bg-amber-50 p-3 dark:border-amber-500/40 dark:bg-amber-500/10">
          <p className="text-xs font-bold text-amber-950 dark:text-amber-100">Lien créé — valable jusqu’au {when(link.expiresAt)}. Copiez-le maintenant : il ne sera plus affiché.</p>
          <div className="mt-2 flex flex-wrap items-center gap-2">
            <code className="min-w-0 flex-1 break-all rounded-lg bg-white px-3 py-2 text-xs text-slate-900 dark:bg-slate-900 dark:text-slate-100">{link.url}</code>
            <button type="button" onClick={() => { void navigator.clipboard?.writeText(link.url).then(() => setCopied(true)); }} className="inline-flex min-h-10 items-center gap-1.5 rounded-xl border border-amber-400 px-3 text-xs font-semibold text-amber-950 outline-none hover:bg-amber-100 focus-visible:ring-2 focus-visible:ring-violet-500 dark:text-amber-100 dark:hover:bg-amber-500/20">{copied ? <Check size={13} aria-hidden /> : <Copy size={13} aria-hidden />}{copied ? 'Copié' : 'Copier'}</button>
            <button type="button" onClick={() => setLink(null)} className="min-h-10 rounded-xl px-3 text-xs font-semibold text-amber-950 outline-none hover:bg-amber-100 focus-visible:ring-2 focus-visible:ring-violet-500 dark:text-amber-100">Fermer</button>
          </div>
        </div>
      )}
      {(data ?? []).length > 0 && (
        <ul className="mt-3 divide-y divide-slate-100 rounded-xl border border-slate-200 dark:divide-slate-800 dark:border-slate-800">
          {data!.map((s) => (
            <li key={s.id} className="flex flex-wrap items-center justify-between gap-2 px-3 py-2 text-xs">
              <span className="min-w-0"><span className="font-semibold text-slate-900 dark:text-slate-100">{s.label || 'Sans libellé'}</span> <span className={s.state === 'ACTIVE' ? 'font-semibold text-emerald-800 dark:text-emerald-300' : 'text-slate-600 dark:text-slate-400'}>· {SHARE_STATE_LABEL[s.state]}</span><span className="block text-slate-600 dark:text-slate-400">Expire le {when(s.expiresAt)} · {viewsLabel(s.viewCount)}{s.includeBenchmark ? ' · avec position dans le portefeuille' : ''}</span></span>
              {s.state === 'ACTIVE' && <button type="button" onClick={() => revoke.mutate(s.id)} disabled={revoke.isPending} aria-label={`Retirer le lien ${s.label || ''}`.trim()} className="min-h-9 rounded-lg px-2.5 font-semibold text-rose-700 outline-none hover:bg-rose-50 focus-visible:ring-2 focus-visible:ring-rose-500 dark:text-rose-300 dark:hover:bg-rose-500/10">Retirer</button>}
            </li>
          ))}
        </ul>
      )}
      <form className="mt-3 flex flex-wrap items-end gap-3" onSubmit={(e) => { e.preventDefault(); create.mutate(); }}>
        <div className="min-w-[200px] flex-1"><label htmlFor="share-label" className="block text-xs font-semibold text-slate-700 dark:text-slate-300">Pour qui (facultatif)</label><input id="share-label" value={label} onChange={(e) => setLabel(e.target.value)} maxLength={120} placeholder="Direction — comité de novembre" className="mt-1 h-10 w-full rounded-lg border border-slate-200 bg-white px-3 text-sm outline-none focus:border-violet-400 focus:ring-4 focus:ring-violet-500/10 dark:border-slate-800 dark:bg-slate-900" /></div>
        <div><label htmlFor="share-days" className="block text-xs font-semibold text-slate-700 dark:text-slate-300">Valable</label><select id="share-days" value={days} onChange={(e) => setDays(e.target.value)} className="mt-1 h-10 rounded-lg border border-slate-200 bg-white px-3 text-sm dark:border-slate-800 dark:bg-slate-900">{[['7', '7 jours'], ['30', '30 jours'], ['90', '90 jours'], ['180', '180 jours']].map(([v, l]) => <option key={v} value={v}>{l}</option>)}</select></div>
        <label className="flex min-h-10 cursor-pointer items-center gap-2 text-xs text-slate-800 dark:text-slate-200"><input type="checkbox" checked={benchmark} onChange={(e) => setBenchmark(e.target.checked)} className="h-4 w-4 rounded border-slate-300 text-violet-600" />Montrer sa position parmi vos clients (une phrase)</label>
        <button type="submit" disabled={create.isPending} className="inline-flex min-h-10 items-center gap-1.5 rounded-xl bg-slate-950 px-4 text-xs font-semibold text-white outline-none hover:bg-slate-800 focus-visible:ring-2 focus-visible:ring-violet-500 disabled:opacity-40 dark:bg-violet-600 dark:hover:bg-violet-500">{create.isPending ? <Loader2 size={13} className="animate-spin motion-reduce:animate-none" aria-hidden /> : <Link2 size={13} aria-hidden />}Créer un lien</button>
      </form>
    </div>
  );
}
