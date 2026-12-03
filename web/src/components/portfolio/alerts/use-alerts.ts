"use client";

import { useCallback, useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { apiFetch } from '../../../lib/api';
import { useToast } from '../../../lib/toast-context';
import type { AlertKind, AlertRule, AlertsResponse } from '../../../lib/portfolio-advanced';
import { plural } from '../../../lib/portfolio-alerts-view';

const KEY = ['portfolio-alerts'];
type Evaluation = { created: number; resolved: number };
export type SendResult = { at: Date; outcome: 'sent' | 'nothing' | 'not-delivered' | 'error'; count: number; message?: string };
export type RunResult = { at: Date; created: number; resolved: number };

const message = (e: unknown, fallback = 'Action impossible') => (e instanceof Error && e.message ? e.message : fallback);

/**
 * Everything the page reads and does, in one place: the alerts and rules (one request), and each action the person can take. Every change to a rule re-evaluates the
 * alerts right away on the server, so the list always shows what the rules say NOW. Nothing is simulated: the confirmations come from the server's answers.
 */
export function useAlerts() {
  const toast = useToast();
  const queryClient = useQueryClient();
  const query = useQuery<AlertsResponse>({ queryKey: KEY, queryFn: () => apiFetch('/portfolio/alerts') });
  const [lastRun, setLastRun] = useState<RunResult | null>(null);
  const [sendResult, setSendResult] = useState<SendResult | null>(null);
  const [justAdded, setJustAdded] = useState<string | null>(null);
  const refresh = useCallback(() => queryClient.invalidateQueries({ queryKey: KEY }), [queryClient]);
  const evaluateNow = () => apiFetch<Evaluation>('/portfolio/alerts/evaluate', { method: 'POST', body: '{}' });

  const create = useMutation({
    mutationFn: async (input: { kind: AlertKind; threshold: number | null; tag: string | null }) => {
      const rule = await apiFetch<AlertRule>('/portfolio/alerts/rules', { method: 'POST', body: JSON.stringify({ kind: input.kind, ...(input.threshold !== null ? { threshold: input.threshold } : {}), ...(input.tag ? { tag: input.tag } : {}) }) });
      const run = await evaluateNow();
      return { rule, run };
    },
    onSuccess: async ({ rule, run }) => {
      setJustAdded(rule.id);
      await refresh();
      toast.success(run.created > 0 ? `Règle ajoutée : ${plural(run.created, 'nouvelle alerte', 'nouvelles alertes')} chez vos clients.` : 'Règle ajoutée : aucun de vos clients ne la déclenche pour l’instant.');
    },
    onError: (e) => { void refresh(); toast.error(message(e)); },
  });

  const toggle = useMutation({
    mutationFn: async (rule: AlertRule) => { await apiFetch(`/portfolio/alerts/rules/${rule.id}`, { method: 'PATCH', body: JSON.stringify({ enabled: !rule.enabled }) }); return evaluateNow(); },
    // The switch moves at once; the server's answer then settles it (and puts it back if the change was refused).
    onMutate: async (rule) => {
      await queryClient.cancelQueries({ queryKey: KEY });
      const before = queryClient.getQueryData<AlertsResponse>(KEY);
      if (before) queryClient.setQueryData<AlertsResponse>(KEY, { ...before, rules: before.rules.map((r) => (r.id === rule.id ? { ...r, enabled: !rule.enabled } : r)) });
      return { before };
    },
    onError: (e, _rule, ctx) => { if (ctx?.before) queryClient.setQueryData(KEY, ctx.before); void refresh(); toast.error(message(e)); },
    onSettled: () => { void refresh(); },
  });

  const remove = useMutation({
    mutationFn: async (id: string) => { await apiFetch(`/portfolio/alerts/rules/${id}`, { method: 'DELETE' }); return evaluateNow(); },
    onSuccess: () => { void refresh(); toast.success('Règle supprimée.'); },
    onError: (e) => { void refresh(); toast.error(message(e)); },
  });

  const recalculate = useMutation({
    mutationFn: evaluateNow,
    onSuccess: async (r) => { setLastRun({ at: new Date(), created: r.created, resolved: r.resolved }); await refresh(); },
    onError: (e) => toast.error(message(e, 'Le calcul des alertes a échoué.')),
  });

  const setDaily = useMutation({
    mutationFn: (enabled: boolean) => apiFetch('/portfolio/alerts/daily', { method: 'PUT', body: JSON.stringify({ enabled }) }),
    onMutate: async (enabled) => {
      await queryClient.cancelQueries({ queryKey: KEY });
      const before = queryClient.getQueryData<AlertsResponse>(KEY);
      if (before) queryClient.setQueryData<AlertsResponse>(KEY, { ...before, daily: { ...before.daily, enabled } });
      return { before };
    },
    onSuccess: (_r, enabled) => toast.success(enabled ? 'Résumé quotidien activé.' : 'Résumé quotidien désactivé.'),
    onError: (e, _enabled, ctx) => { if (ctx?.before) queryClient.setQueryData(KEY, ctx.before); toast.error(message(e)); },
    onSettled: () => { void refresh(); },
  });

  const sendNow = useMutation({
    mutationFn: () => apiFetch<{ sent: boolean; reason?: 'NOTHING_NEW' | 'NOT_DELIVERED'; count: number }>('/portfolio/alerts/daily/send-now', { method: 'POST', body: '{}' }),
    onMutate: () => setSendResult(null),
    onSuccess: (r) => {
      setSendResult({ at: new Date(), count: r.count, outcome: r.sent ? 'sent' : r.reason === 'NOTHING_NEW' ? 'nothing' : 'not-delivered' });
      void refresh();
    },
    onError: (e) => setSendResult({ at: new Date(), count: 0, outcome: 'error', message: message(e, 'L’envoi a échoué.') }),
  });

  return { query, lastRun, sendResult, justAdded, create, toggle, remove, recalculate, setDaily, sendNow };
}
