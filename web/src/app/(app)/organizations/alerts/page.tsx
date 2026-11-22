"use client";

import Link from 'next/link';
import { useState } from 'react';
import { AlertTriangle, Bell, Loader2, Plus, RefreshCw, Trash2 } from 'lucide-react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { apiFetch } from '../../../../lib/api';
import { useToast } from '../../../../lib/toast-context';
import { ALERT_KINDS, SEVERITY_LABEL, ruleSentence, thresholdProblem, type AlertKind, type AlertRule, type AlertsResponse } from '../../../../lib/portfolio-advanced';
import { PortfolioNav } from '../../../../components/portfolio/PortfolioNav';

const field = 'h-10 rounded-lg border border-slate-200 bg-white px-3 text-sm outline-none focus:border-violet-400 focus:ring-4 focus:ring-violet-500/10 dark:border-slate-800 dark:bg-slate-900';
const card = 'rounded-2xl border border-slate-200 bg-white p-5 dark:border-slate-800 dark:bg-slate-900';
const TONE = { critical: 'text-rose-700 dark:text-rose-300', warning: 'text-amber-800 dark:text-amber-300', info: 'text-slate-700 dark:text-slate-300' } as const;

/**
 * "Alertes" — your own thresholds across your clients, and a daily summary e-mail. A rule watches only what you may already see (a risk figure where you can read the
 * risk, a payment or a failed campaign where you manage the client). An alert is told once; one that clears and comes back is told again. Switched-off clients raise none.
 */
export default function AlertsPage() {
  const toast = useToast();
  const queryClient = useQueryClient();
  const { data, isLoading, isError, refetch } = useQuery<AlertsResponse>({ queryKey: ['portfolio-alerts'], queryFn: () => apiFetch('/portfolio/alerts') });
  const [kind, setKind] = useState<AlertKind>('RISK_ABOVE');
  const [threshold, setThreshold] = useState('');
  const [tag, setTag] = useState('');
  const spec = ALERT_KINDS.find((k) => k.kind === kind)!;
  const value = threshold.trim() === '' ? spec.fallback : Number(threshold);
  const problem = spec.unit ? thresholdProblem(kind, value) : null;
  const refresh = () => void queryClient.invalidateQueries({ queryKey: ['portfolio-alerts'] });
  const fail = (e: unknown) => toast.error(e instanceof Error ? e.message : 'Action impossible');

  const create = useMutation({
    mutationFn: () => apiFetch<AlertRule>('/portfolio/alerts/rules', { method: 'POST', body: JSON.stringify({ kind, ...(spec.unit ? { threshold: value } : {}), ...(tag.trim() ? { tag: tag.trim() } : {}) }) }),
    onSuccess: () => { setThreshold(''); setTag(''); refresh(); toast.success('Règle ajoutée. Actualisez pour voir ses alertes.'); }, onError: fail,
  });
  const toggle = useMutation({ mutationFn: (r: AlertRule) => apiFetch(`/portfolio/alerts/rules/${r.id}`, { method: 'PATCH', body: JSON.stringify({ enabled: !r.enabled }) }), onSuccess: refresh, onError: fail });
  const remove = useMutation({ mutationFn: (id: string) => apiFetch(`/portfolio/alerts/rules/${id}`, { method: 'DELETE' }), onSuccess: refresh, onError: fail });
  const evaluate = useMutation({ mutationFn: () => apiFetch<{ created: number; resolved: number }>('/portfolio/alerts/evaluate', { method: 'POST', body: '{}' }), onSuccess: (r) => { refresh(); toast.success(`Alertes actualisées : ${r.created} nouvelle${r.created > 1 ? 's' : ''}, ${r.resolved} résolue${r.resolved > 1 ? 's' : ''}.`); }, onError: fail });
  const daily = useMutation({ mutationFn: (enabled: boolean) => apiFetch('/portfolio/alerts/daily', { method: 'PUT', body: JSON.stringify({ enabled }) }), onSuccess: (_r, enabled) => { refresh(); toast.success(enabled ? 'Résumé quotidien activé.' : 'Résumé quotidien désactivé.'); }, onError: fail });
  const sendNow = useMutation({
    mutationFn: () => apiFetch<{ sent: boolean; reason?: string; count: number }>('/portfolio/alerts/daily/send-now', { method: 'POST', body: '{}' }),
    onSuccess: (r) => { refresh(); if (r.sent) toast.success(`Résumé envoyé à votre adresse (${r.count} alerte${r.count > 1 ? 's' : ''}).`); else toast.error(r.reason === 'NOTHING_NEW' ? 'Rien de nouveau à vous dire : aucun e-mail envoyé.' : 'Le résumé n’a pas pu être remis (aucun serveur d’envoi configuré ?).'); }, onError: fail,
  });

  return (
    <div className="mx-auto max-w-[1450px] space-y-5">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <h2 className="text-2xl font-bold tracking-tight text-slate-950 dark:text-slate-100">Alertes</h2>
          <p className="mt-1 text-sm text-slate-600 dark:text-slate-400">Vos seuils sur l’ensemble de vos clients, et un résumé chaque matin.</p>
        </div>
        <button type="button" onClick={() => evaluate.mutate()} disabled={evaluate.isPending} className="inline-flex min-h-10 items-center gap-1.5 rounded-xl border border-slate-300 px-4 text-xs font-semibold text-slate-800 outline-none hover:bg-slate-50 focus-visible:ring-2 focus-visible:ring-violet-500 disabled:opacity-50 dark:border-slate-600 dark:text-slate-100 dark:hover:bg-slate-800">{evaluate.isPending ? <Loader2 size={13} className="animate-spin motion-reduce:animate-none" aria-hidden /> : <RefreshCw size={13} aria-hidden />}Actualiser les alertes</button>
      </div>
      <PortfolioNav />

      {isLoading ? <p className="text-sm text-slate-600 dark:text-slate-400">Chargement…</p>
        : isError || !data ? <div role="alert" className="rounded-2xl border border-rose-200 bg-rose-50 px-5 py-4 text-sm text-rose-800 dark:border-rose-500/30 dark:bg-rose-500/10 dark:text-rose-200">Les alertes n’ont pas pu être chargées. <button type="button" onClick={() => void refetch()} className="font-semibold underline">Réessayer</button></div>
        : (
          <>
            <section aria-labelledby="open-title" className={card}>
              <h3 id="open-title" className="flex items-center gap-2 text-sm font-bold text-slate-900 dark:text-slate-100"><AlertTriangle size={15} aria-hidden />Alertes en cours · {data.open.length}</h3>
              {data.open.length === 0 ? <p className="mt-2 text-sm text-slate-700 dark:text-slate-300">{data.rules.length === 0 ? 'Ajoutez une règle ci-dessous pour être alerté.' : 'Aucune alerte en cours chez vos clients.'}</p> : (
                <ul className="mt-2 divide-y divide-slate-100 dark:divide-slate-800">
                  {data.open.map((a) => (
                    <li key={a.id} className="flex flex-wrap items-baseline justify-between gap-x-3 py-2 text-sm">
                      <span><Link href={`/organizations/${a.organizationId}`} className="font-semibold text-slate-900 underline-offset-2 hover:underline dark:text-slate-100">{a.name}</Link> <span className="text-slate-700 dark:text-slate-300">— {a.message}</span></span>
                      <span className={`text-xs font-semibold ${TONE[a.severity]}`}>{SEVERITY_LABEL[a.severity]}{!a.told && ' · nouvelle'}</span>
                    </li>
                  ))}
                </ul>
              )}
            </section>

            <section aria-labelledby="rules-title" className={card}>
              <h3 id="rules-title" className="flex items-center gap-2 text-sm font-bold text-slate-900 dark:text-slate-100"><Bell size={15} aria-hidden />Mes règles</h3>
              {data.rules.length > 0 && (
                <ul className="mt-2 divide-y divide-slate-100 rounded-xl border border-slate-200 dark:divide-slate-800 dark:border-slate-800">
                  {data.rules.map((r) => (
                    <li key={r.id} className="flex flex-wrap items-center justify-between gap-2 px-3 py-2.5 text-sm">
                      <span className={r.enabled ? 'text-slate-900 dark:text-slate-100' : 'text-slate-500 line-through dark:text-slate-500'}>{ruleSentence(r)}</span>
                      <span className="flex items-center gap-1">
                        <button type="button" onClick={() => toggle.mutate(r)} aria-pressed={r.enabled} className="min-h-9 rounded-lg px-2.5 text-xs font-semibold text-slate-700 outline-none hover:bg-slate-100 focus-visible:ring-2 focus-visible:ring-violet-500 dark:text-slate-300 dark:hover:bg-slate-800">{r.enabled ? 'Active' : 'En pause'}</button>
                        <button type="button" onClick={() => remove.mutate(r.id)} aria-label={`Supprimer la règle : ${ruleSentence(r)}`} className="inline-flex min-h-9 items-center rounded-lg px-2.5 text-rose-700 outline-none hover:bg-rose-50 focus-visible:ring-2 focus-visible:ring-rose-500 dark:text-rose-300 dark:hover:bg-rose-500/10"><Trash2 size={13} aria-hidden /></button>
                      </span>
                    </li>
                  ))}
                </ul>
              )}
              <form className="mt-4 flex flex-wrap items-end gap-3" onSubmit={(e) => { e.preventDefault(); if (!problem) create.mutate(); }}>
                <div><label htmlFor="rule-kind" className="block text-xs font-semibold text-slate-700 dark:text-slate-300">M’alerter quand</label><select id="rule-kind" value={kind} onChange={(e) => { setKind(e.target.value as AlertKind); setThreshold(''); }} className={`${field} mt-1`}>{ALERT_KINDS.map((k) => <option key={k.kind} value={k.kind}>{k.label.replace('…', '')}</option>)}</select></div>
                {spec.unit && <div><label htmlFor="rule-threshold" className="block text-xs font-semibold text-slate-700 dark:text-slate-300">Seuil ({spec.unit})</label><input id="rule-threshold" type="number" min={spec.min} max={spec.max} value={threshold} onChange={(e) => setThreshold(e.target.value)} placeholder={String(spec.fallback)} aria-invalid={Boolean(problem)} className={`${field} mt-1 w-28`} />{problem && <p className="mt-1 text-xs text-rose-700 dark:text-rose-300">{problem}</p>}</div>}
                <div><label htmlFor="rule-tag" className="block text-xs font-semibold text-slate-700 dark:text-slate-300">Clients étiquetés (facultatif)</label><input id="rule-tag" value={tag} onChange={(e) => setTag(e.target.value)} maxLength={30} placeholder="Tous" className={`${field} mt-1 w-40`} /></div>
                <button type="submit" disabled={Boolean(problem) || create.isPending} className="inline-flex min-h-10 items-center gap-1.5 rounded-xl bg-slate-950 px-4 text-xs font-semibold text-white outline-none hover:bg-slate-800 focus-visible:ring-2 focus-visible:ring-violet-500 disabled:opacity-40 dark:bg-violet-600 dark:hover:bg-violet-500"><Plus size={13} aria-hidden />Ajouter</button>
              </form>
            </section>

            <section aria-labelledby="daily-title" className={card}>
              <h3 id="daily-title" className="text-sm font-bold text-slate-900 dark:text-slate-100">Résumé quotidien par e-mail</h3>
              <p className="mt-1 text-sm text-slate-700 dark:text-slate-300">Chaque matin à 8 h (heure de Paris), les <strong>nouvelles</strong> alertes depuis la veille, à votre adresse. Aucun e-mail les jours où il n’y a rien de nouveau. Désactivé tant que vous ne l’activez pas.</p>
              <div className="mt-3 flex flex-wrap items-center gap-3">
                <label className="inline-flex min-h-10 cursor-pointer items-center gap-2.5 text-sm font-medium text-slate-800 dark:text-slate-200"><input type="checkbox" checked={data.daily.enabled} disabled={daily.isPending} onChange={(e) => daily.mutate(e.target.checked)} className="h-4 w-4 rounded border-slate-300 text-violet-600" />Recevoir le résumé chaque jour</label>
                <button type="button" onClick={() => sendNow.mutate()} disabled={sendNow.isPending} className="inline-flex min-h-10 items-center gap-1.5 rounded-xl border border-slate-300 px-4 text-xs font-semibold text-slate-800 outline-none hover:bg-slate-50 focus-visible:ring-2 focus-visible:ring-violet-500 disabled:opacity-50 dark:border-slate-600 dark:text-slate-100 dark:hover:bg-slate-800">{sendNow.isPending && <Loader2 size={13} className="animate-spin motion-reduce:animate-none" aria-hidden />}M’envoyer les nouvelles alertes maintenant</button>
              </div>
            </section>
          </>
        )}
    </div>
  );
}
