"use client";

import { forwardRef, useId, useMemo, useState } from 'react';
import { Plus } from 'lucide-react';
import type { UseMutationResult } from '@tanstack/react-query';
import { SEVERITY_LABEL, thresholdProblem, type AlertKind, type AlertRule } from '../../../lib/portfolio-advanced';
import { KIND_GROUPS, KIND_SEVERITY, PHRASES, hasThreshold, kindSpec, ruleStatement, ruleScopeLabel, sameRule } from '../../../lib/portfolio-alerts-view';
import { useAllClients } from '../../../lib/use-all-clients';
import { StateLabel, control } from '../kit';
import { SEVERITY_TONE, Spinner, primaryButton } from './alerts-ui';

type CreateInput = { kind: AlertKind; threshold: number | null; tag: string | null };
const label = 'block text-xs font-semibold text-slate-700 dark:text-slate-300';

/**
 * A new rule, written as the sentence it will become: « M’alerter lorsque [condition] [seuil] — pour [clients] ». The threshold is a number field with a slider beside it
 * (the field is exact, the slider is quick; both say the same value). The scope is a choice among the tags your clients really carry — the system keeps ONE tag per rule,
 * so it is a single choice, not a list. What the rule will be, and how severe its alerts are, is read before it is created.
 */
export const RuleBuilder = forwardRef<HTMLSelectElement, { rules: AlertRule[]; max: number; create: UseMutationResult<unknown, Error, CreateInput> }>(function RuleBuilder({ rules, max, create }, kindRef) {
  const id = useId();
  const clients = useAllClients();
  const [kind, setKind] = useState<AlertKind>('RISK_ABOVE');
  const [raw, setRaw] = useState(String(kindSpec('RISK_ABOVE').fallback));
  const [tag, setTag] = useState('');
  const spec = kindSpec(kind);
  const numeric = hasThreshold(kind);
  const value = raw.trim() === '' ? null : Number(raw);
  const problem = numeric ? thresholdProblem(kind, value) : null;
  const tags = useMemo(() => [...new Set((clients.data ?? []).flatMap((c) => c.tags))].sort((a, b) => a.localeCompare(b, 'fr', { sensitivity: 'base' })), [clients.data]);
  const draft = { kind, threshold: numeric && value !== null ? value : null, tag: tag || null };
  const duplicate = !problem && rules.some((r) => sameRule(r, draft));
  const full = rules.length >= max;
  const blocked = Boolean(problem) || duplicate || full || create.isPending;
  const slider = numeric && value !== null && Number.isFinite(value) ? Math.min(spec.max, Math.max(spec.min, Math.round(value))) : spec.fallback ?? spec.min;

  function changeKind(next: AlertKind) {
    setKind(next);
    setRaw(hasThreshold(next) ? String(kindSpec(next).fallback) : '');
  }

  return (
    <form
      aria-labelledby={`${id}-title`}
      className="space-y-4 border-t border-slate-100 bg-slate-50/60 px-5 py-5 dark:border-slate-800 dark:bg-slate-800/30"
      onSubmit={(e) => {
        e.preventDefault();
        if (blocked) return;
        // Back to the first choice once the rule exists: the form is ready for the next one, and does not warn about a double of what it has just made.
        create.mutate(draft, { onSuccess: () => { setTag(''); changeKind('RISK_ABOVE'); } });
      }}
    >
      <div>
        <h3 id={`${id}-title`} className="text-sm font-semibold text-slate-950 dark:text-slate-100">Nouvelle règle</h3>
        <p className="mt-0.5 text-xs text-slate-600 dark:text-slate-400">Choisissez ce qui doit vous alerter, à partir de quand, et chez quels clients.</p>
      </div>

      <div className="grid gap-x-4 gap-y-4 md:grid-cols-2">
        <div>
          <label htmlFor={`${id}-kind`} className={label}>M’alerter lorsque</label>
          <select id={`${id}-kind`} ref={kindRef} value={kind} onChange={(e) => changeKind(e.target.value as AlertKind)} className={`${control} mt-1 w-full`}>
            {KIND_GROUPS.map((g) => <optgroup key={g.label} label={g.label}>{g.kinds.map((k) => <option key={k} value={k}>{PHRASES[k].choice}</option>)}</optgroup>)}
          </select>
        </div>
        <div>
          <label htmlFor={`${id}-tag`} className={label}>Pour quels clients</label>
          <select id={`${id}-tag`} value={tag} onChange={(e) => setTag(e.target.value)} disabled={tags.length === 0 && !tag} aria-describedby={`${id}-tag-hint`} className={`${control} mt-1 w-full disabled:cursor-not-allowed disabled:opacity-60`}>
            <option value="">Tous vos clients</option>
            {tags.map((t) => <option key={t} value={t}>{`Étiquette « ${t} »`}</option>)}
          </select>
          <p id={`${id}-tag-hint`} className="mt-1 text-xs text-slate-600 dark:text-slate-400">{clients.isLoading ? 'Lecture des étiquettes…' : tags.length === 0 ? 'Aucun client n’a d’étiquette : la règle regarde tous vos clients. Les étiquettes se posent depuis la fiche d’un client.' : 'Une règle regarde tous vos clients, ou ceux qui portent une étiquette.'}</p>
        </div>
      </div>

      {numeric && (
        <div>
          <label htmlFor={`${id}-threshold`} className={label}>Seuil</label>
          <div className="mt-1 flex flex-wrap items-center gap-x-4 gap-y-2">
            <div className="flex items-center gap-2">
              <input
                id={`${id}-threshold`} type="number" inputMode="numeric" min={spec.min} max={spec.max} step={1} value={raw} onChange={(e) => setRaw(e.target.value)}
                aria-invalid={Boolean(problem)} aria-describedby={problem ? `${id}-problem` : `${id}-threshold-hint`} className={`${control} w-24 tabular-nums`}
              />
              <span className="text-sm text-slate-700 dark:text-slate-300">{PHRASES[kind].trail}</span>
            </div>
            <input
              type="range" min={spec.min} max={spec.max} step={1} value={slider} onChange={(e) => setRaw(e.target.value)} aria-label={`Curseur du seuil, de ${spec.min} à ${spec.max}`}
              className="h-6 min-w-[8rem] max-w-xs flex-1 cursor-pointer accent-violet-600 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-violet-500"
            />
          </div>
          {problem ? <p id={`${id}-problem`} role="alert" className="mt-1.5 text-xs font-medium text-rose-700 dark:text-rose-300">{problem}</p>
            : <p id={`${id}-threshold-hint`} className="mt-1.5 text-xs text-slate-600 dark:text-slate-400">{PHRASES[kind].hint} Valeur proposée : {spec.fallback}.</p>}
        </div>
      )}

      <div className="rounded-xl border border-violet-200 bg-white px-4 py-3 dark:border-violet-500/30 dark:bg-slate-900">
        <p className="text-xs font-semibold text-violet-700 dark:text-violet-300">La règle qui sera créée</p>
        <p aria-live="polite" className="mt-1 text-sm font-medium leading-6 text-slate-950 dark:text-slate-100">{ruleStatement({ kind, threshold: draft.threshold }, problem ? '…' : undefined)}</p>
        <div className="mt-1 flex flex-wrap items-center gap-x-4 gap-y-1 text-xs text-slate-600 dark:text-slate-400">
          <span>{ruleScopeLabel(tag || null)}</span>
          <span className="inline-flex items-center gap-1.5">Gravité de l’alerte : <StateLabel tone={SEVERITY_TONE[KIND_SEVERITY[kind]]} className="!text-xs">{SEVERITY_LABEL[KIND_SEVERITY[kind]]}</StateLabel><span>(fixée par ce type de règle)</span></span>
        </div>
      </div>

      <div className="flex flex-wrap items-center gap-x-4 gap-y-2">
        <button type="submit" disabled={blocked} className={primaryButton}>{create.isPending ? <Spinner /> : <Plus size={14} aria-hidden />}Ajouter la règle</button>
        {duplicate && <p role="status" className="text-xs font-medium text-amber-800 dark:text-amber-300">Une règle identique existe déjà.</p>}
        {full && <p role="status" className="text-xs font-medium text-amber-800 dark:text-amber-300">Vous avez atteint les {max} règles : supprimez-en une pour en ajouter.</p>}
      </div>
    </form>
  );
});
