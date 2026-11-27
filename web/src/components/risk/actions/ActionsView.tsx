"use client";

import { ChevronsDownUp, ChevronsUpDown } from 'lucide-react';
import { useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { apiFetch } from '../../../lib/api';
import { useToast } from '../../../lib/toast-context';
import type { ActionCenterData, Overview } from '../../../lib/risk';
import { formatLongDay, splitItems } from '../../../lib/risk-actions';
import { FOCUS, PANEL, SectionHeader } from '../risk-ui';
import { ActionRow } from './ActionRow';
import { ActionsSummary } from './ActionsSummary';
import { FollowUp } from './FollowUp';
import { InterventionResults } from './InterventionResults';
import { LearningIndicators } from './LearningIndicators';
import { MeasureQuality } from './MeasureQuality';

/**
 * The action centre, in the order an administrator works through it: how much there is to do (A), what to do (B, with good news kept apart in C), what became of the
 * findings that are no longer actions (D), what past interventions produced (E), how far the figures can be leaned on (F), and the learning indicators, closed (G).
 * Everything comes from the same read as before (`/risk/action-center`): the server decides which actions exist, their priority and order.
 */
export function ActionsView({ canManage, learning }: { canManage: boolean; learning: Overview['learning'] | undefined }) {
  const queryClient = useQueryClient();
  const toast = useToast();
  // Open/closed is the reader's choice per action; until they choose, only the first action is open: every other one already shows its observation and its button.
  const [chosen, setChosen] = useState<Record<string, boolean>>({});
  const [dismissingId, setDismissingId] = useState<string | null>(null);

  const { data, isLoading, isError, refetch } = useQuery<ActionCenterData>({ queryKey: ['risk', 'action-center'], queryFn: () => apiFetch('/risk/action-center') });
  const dismiss = useMutation({
    mutationFn: (id: string) => apiFetch(`/risk/recommendations/${id}/dismiss`, { method: 'POST' }),
    onMutate: (id) => setDismissingId(id),
    onSuccess: () => {
      toast.success('Action mise de côté pendant 30 jours. Elle n’est pas résolue : elle revient si les chiffres la justifient encore.');
      void queryClient.invalidateQueries({ queryKey: ['risk'] });
    },
    onError: (cause) => toast.error(cause instanceof Error ? cause.message : 'Action impossible'),
    onSettled: () => setDismissingId(null),
  });

  if (isLoading) return <div role="status" aria-label="Chargement des actions" className="space-y-5">{[150, 360, 220].map((h, i) => <div key={i} className="animate-pulse rounded-2xl bg-slate-100 motion-reduce:animate-none dark:bg-slate-800" style={{ height: h }} />)}</div>;
  if (isError || !data) return <p role="alert" className="rounded-2xl border border-rose-200 bg-rose-50 p-4 text-sm text-rose-700 dark:border-rose-500/30 dark:bg-rose-500/10 dark:text-rose-300">Impossible de charger les actions. <button type="button" onClick={() => void refetch()} className="font-semibold underline">Réessayer</button></p>;

  const minGroupSize = data.minGroupSize ?? 5;
  const { toDo, consolidate } = splitItems(data.items);
  const defaultOpen = (key: string) => key === toDo[0]?.key;
  const isOpen = (key: string) => chosen[key] ?? defaultOpen(key);
  const setAll = (open: boolean) => setChosen(Object.fromEntries(data.items.map((i) => [i.key, open])));
  const allOpen = data.items.length > 0 && data.items.every((i) => isOpen(i.key));
  const rowProps = (item: ActionCenterData['items'][number]) => ({ all: data.items, minGroupSize, canDismiss: canManage, dismissing: dismissingId !== null, expanded: isOpen(item.key), onDismiss: (id: string) => dismiss.mutate(id), onToggle: () => setChosen((c) => ({ ...c, [item.key]: !(c[item.key] ?? defaultOpen(item.key)) })) });

  return (
    <div className="space-y-10">
      <ActionsSummary data={data} items={data.items} />

      {data.items.length === 0 ? (
        <p className={`${PANEL} px-6 py-10 text-center text-sm leading-6 text-slate-600 dark:text-slate-400`}>
          {data.suppressed ? `Données insuffisantes pour établir une mesure fiable : moins de ${minGroupSize} personnes mesurées. Aucune action n’est proposée tant que le seuil n’est pas atteint.` : data.snoozed.length > 0 ? 'Aucune action active : toutes celles que les chiffres justifient sont mises de côté (voir plus bas).' : 'Rien ne justifie d’agir pour le moment : aucune règle n’est déclenchée par les chiffres actuels.'}
        </p>
      ) : (
        <>
          {toDo.length > 0 && (
            <section aria-labelledby="actions-todo">
              <SectionHeader
                id="actions-todo"
                title={`À traiter (${toDo.length})`}
                lead="Dans l’ordre de priorité. Ouvrez une action pour voir ce qui a été observé, pourquoi c’est important et comment vérifier qu’elle a fonctionné."
                aside={<button type="button" onClick={() => setAll(!allOpen)} className={`inline-flex min-h-9 items-center gap-1.5 rounded-lg px-2.5 text-xs font-semibold text-slate-700 hover:bg-slate-100 dark:text-slate-300 dark:hover:bg-slate-800 ${FOCUS}`}>{allOpen ? <><ChevronsDownUp size={14} aria-hidden />Tout replier</> : <><ChevronsUpDown size={14} aria-hidden />Tout déplier</>}</button>}
              />
              <ol className={`${PANEL} divide-y divide-slate-100 dark:divide-slate-800`} aria-label="Actions à traiter">
                {toDo.map((item, i) => <ActionRow key={item.key} item={item} rank={i + 1} {...rowProps(item)} />)}
              </ol>
            </section>
          )}

          {consolidate.length > 0 && (
            <section aria-labelledby="actions-consolidate">
              <SectionHeader id="actions-consolidate" title={`À consolider (${consolidate.length})`} lead="Des signes positifs : ce ne sont pas des alertes. Ils indiquent où s’appuyer pour faire progresser la maturité." />
              <ul className={`${PANEL} divide-y divide-slate-100 dark:divide-slate-800`} aria-label="Bonnes nouvelles à consolider">
                {consolidate.map((item) => <ActionRow key={item.key} item={item} {...rowProps(item)} />)}
              </ul>
            </section>
          )}
        </>
      )}

      <section aria-labelledby="actions-followup">
        <SectionHeader id="actions-followup" title="Suivi" lead="Ce que sont devenues les actions qui ne sont plus à mener : mises de côté, ou résolues." />
        <FollowUp snoozed={data.snoozed} resolved={data.resolved} />
      </section>

      <section aria-labelledby="actions-results">
        <SectionHeader id="actions-results" title="Ce que les interventions ont produit" lead="Ce qui a été observé après les formations terminées. Une lecture du passé, pas une promesse." />
        <InterventionResults effects={data.effects} minGroupSize={minGroupSize} />
      </section>

      <section aria-labelledby="actions-quality">
        <SectionHeader id="actions-quality" title="Peut-on s’y fier ?" lead="La part de l’organisation réellement mesurée, et les précautions de lecture." />
        <MeasureQuality coverage={data.dataQuality} minGroupSize={minGroupSize} />
      </section>

      {learning && <LearningIndicators summary={learning} />}
      <p className="sr-only" aria-live="polite">{data.calculatedOn ? `Chiffres du ${formatLongDay(data.calculatedOn)}` : ''}</p>
    </div>
  );
}
