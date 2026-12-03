"use client";

import { forwardRef, useState } from 'react';
import { Trash2 } from 'lucide-react';
import type { UseMutationResult } from '@tanstack/react-query';
import { SEVERITY_LABEL, type AlertKind, type AlertRule, type OpenAlert } from '../../../lib/portfolio-advanced';
import { KIND_SEVERITY, plural, ruleScopeLabel, ruleStatement } from '../../../lib/portfolio-alerts-view';
import { ConfirmActionDialog } from '../../campaigns/ConfirmActionDialog';
import { StateLabel, focus, panel } from '../kit';
import { SEVERITY_TONE, Switch, sectionTitle } from './alerts-ui';
import { RuleBuilder } from './RuleBuilder';

/** The most rules an account can hold (the server refuses more). */
export const MAX_RULES = 20;

/**
 * "Règles de surveillance": every rule as the sentence it says, whether it is on or on hold, which clients it looks at, how many alerts it raises right now. A rule is
 * switched on and off or removed; its figure is not edited (the server has no such change) — to change it, add the new one and remove the old. The builder sits under the
 * list, always open: with no rule yet it is the first thing to do, with some it is one step away.
 */
export const RulesPanel = forwardRef<HTMLSelectElement, {
  rules: AlertRule[]; alerts: OpenAlert[]; justAdded: string | null;
  create: UseMutationResult<unknown, Error, { kind: AlertKind; threshold: number | null; tag: string | null }>;
  toggle: UseMutationResult<unknown, Error, AlertRule>;
  remove: UseMutationResult<unknown, Error, string>;
}>(function RulesPanel({ rules, alerts, justAdded, create, toggle, remove }, kindRef) {
  const [removing, setRemoving] = useState<AlertRule | null>(null);
  const raised = (id: string) => alerts.filter((a) => a.ruleId === id).length;
  const pendingId = toggle.isPending ? toggle.variables?.id : undefined;

  return (
    <section aria-labelledby="rules-title" className={`${panel} overflow-hidden`}>
      <div className="flex flex-wrap items-baseline justify-between gap-x-4 gap-y-1 border-b border-slate-100 px-5 py-3 dark:border-slate-800">
        <h2 id="rules-title" className={sectionTitle}>Règles de surveillance</h2>
        <p className="text-xs tabular-nums text-slate-600 dark:text-slate-400">{rules.length} sur {MAX_RULES} possibles</p>
      </div>

      {rules.length === 0 ? (
        <p className="px-5 py-5 text-sm leading-6 text-slate-700 dark:text-slate-300">Vous n’avez encore aucune règle. Écrivez la première ci-dessous : elle s’applique tout de suite à vos clients et vous voyez aussitôt ce qu’elle déclenche.</p>
      ) : (
        <ul aria-label="Vos règles" className="divide-y divide-slate-100 dark:divide-slate-800">
          {rules.map((r) => {
            const n = raised(r.id);
            const sentence = ruleStatement(r);
            return (
              <li key={r.id} className={`flex flex-wrap items-start justify-between gap-x-4 gap-y-2 px-5 py-3.5 ${justAdded === r.id ? 'lx-flash' : ''}`}>
                <div className="flex min-w-0 flex-1 basis-72 items-start gap-3">
                  <div className="pt-0.5">
                    <Switch checked={r.enabled} pending={pendingId === r.id} onChange={() => toggle.mutate(r)} label={`${r.enabled ? 'Mettre en pause' : 'Reprendre'} la règle : ${sentence}`} />
                  </div>
                  <div className="min-w-0">
                    <p className={`text-sm font-medium leading-6 ${r.enabled ? 'text-slate-950 dark:text-slate-100' : 'text-slate-600 dark:text-slate-400'}`}>{sentence}</p>
                    <p className="mt-0.5 flex flex-wrap items-center gap-x-3 gap-y-0.5 text-xs text-slate-600 dark:text-slate-400">
                      <span className={`font-semibold ${r.enabled ? 'text-emerald-800 dark:text-emerald-300' : 'text-amber-800 dark:text-amber-300'}`}>{r.enabled ? 'Active' : 'En pause'}</span>
                      <span>{ruleScopeLabel(r.tag)}</span>
                      <StateLabel tone={SEVERITY_TONE[KIND_SEVERITY[r.kind]]} className="!text-xs !font-medium">{SEVERITY_LABEL[KIND_SEVERITY[r.kind]]}</StateLabel>
                      <span className={n > 0 ? 'font-semibold text-slate-800 dark:text-slate-200' : ''}>{!r.enabled ? 'ne surveille rien' : n > 0 ? `${plural(n, 'alerte en cours', 'alertes en cours')}` : 'aucune alerte en cours'}</span>
                    </p>
                  </div>
                </div>
                <button type="button" onClick={() => setRemoving(r)} aria-label={`Supprimer la règle : ${sentence}`} className={`inline-flex min-h-9 min-w-9 items-center justify-center gap-1.5 rounded-lg px-2.5 text-sm font-medium text-slate-600 hover:bg-rose-50 hover:text-rose-700 dark:text-slate-400 dark:hover:bg-rose-500/10 dark:hover:text-rose-300 ${focus}`}>
                  <Trash2 size={15} strokeWidth={1.75} aria-hidden /><span className="sr-only sm:not-sr-only">Supprimer</span>
                </button>
              </li>
            );
          })}
        </ul>
      )}

      <RuleBuilder ref={kindRef} rules={rules} max={MAX_RULES} create={create} />

      {removing && (
        <ConfirmActionDialog
          tone="danger" title="Supprimer cette règle ?"
          description={`« ${ruleStatement(removing)} ». ${raised(removing.id) > 0 ? `Les ${plural(raised(removing.id), 'alerte', 'alertes')} qu’elle a levée${raised(removing.id) > 1 ? 's' : ''} disparaîtront de la liste.` : 'Elle ne surveillera plus vos clients ; aucune alerte en cours n’en dépend.'}`}
          confirmLabel="Supprimer la règle" pending={remove.isPending} onCancel={() => setRemoving(null)}
          onConfirm={() => remove.mutate(removing.id, { onSettled: () => setRemoving(null) })}
        />
      )}
    </section>
  );
});
