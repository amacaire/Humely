"use client";

import Link from 'next/link';
import { useMemo, useState } from 'react';
import { ArrowRight, BellOff, CheckCircle2, PauseCircle, Plus, SearchX } from 'lucide-react';
import { SEVERITY_LABEL, type AlertRule, type OpenAlert } from '../../../lib/portfolio-advanced';
import { PHRASES, countBySeverity, plural, ruleScopeLabel, sortAlerts, type AlertsPosture, type Severity } from '../../../lib/portfolio-alerts-view';
import { StateLabel, ViewSwitch, focus, panel } from '../kit';
import { SEVERITY_BAR, SEVERITY_TONE, dayLabel, primaryButton, quietButton, sectionTitle } from './alerts-ui';

type Filter = 'all' | Severity;
/** Under this many alerts a filter would only be noise. */
const FILTER_FROM = 6;
/** The server lists at most this many alerts (the most severe, then the newest). */
const SERVER_LIMIT = 200;

/**
 * "Alertes en cours": what the rules raise NOW, most severe first. Each line says which client, what happened (with the figure and its threshold, as the server worded it),
 * which kind of rule raised it, since when, and whether it has not yet been told by e-mail. The severity comes from the server — it is the kind of rule that fixes it.
 * When there is nothing to list, the empty state says WHY: no rule, rules on hold, or rules that nothing triggers.
 */
export function OpenAlertsPanel({ alerts, rules, posture, onCreateRule, onShowRules }: {
  alerts: OpenAlert[]; rules: AlertRule[]; posture: AlertsPosture; onCreateRule: () => void; onShowRules: () => void;
}) {
  const [filter, setFilter] = useState<Filter>('all');
  const sorted = useMemo(() => sortAlerts(alerts), [alerts]);
  const counts = countBySeverity(alerts);
  const present = (Object.keys(counts) as Severity[]).filter((s) => counts[s] > 0);
  const filterable = alerts.length >= FILTER_FROM && present.length > 1;
  // A filter on a severity that has just emptied falls back to everything instead of showing a blank list.
  const effective: Filter = filter !== 'all' && counts[filter] === 0 ? 'all' : filter;
  const shown = filterable && effective !== 'all' ? sorted.filter((a) => a.severity === effective) : sorted;
  const ruleOf = (id: string) => rules.find((r) => r.id === id);

  return (
    <section aria-labelledby="open-title" className={`${panel} overflow-hidden`}>
      <div className="flex flex-wrap items-center justify-between gap-x-4 gap-y-2 border-b border-slate-100 px-5 py-3 dark:border-slate-800">
        <div className="min-w-0">
          <h2 id="open-title" className={sectionTitle}>Alertes en cours{posture === 'raised' && <span className="ml-2 font-medium tabular-nums text-slate-600 dark:text-slate-400">{alerts.length}</span>}</h2>
        </div>
        {filterable && (
          <ViewSwitch<Filter> label="Filtrer les alertes par gravité" value={effective} onChange={setFilter} options={[
            { value: 'all', label: 'Toutes', count: alerts.length },
            ...present.map((s) => ({ value: s as Filter, label: SEVERITY_LABEL[s], count: counts[s] })),
          ]} />
        )}
      </div>

      {posture === 'raised' ? (
        <>
          <ul aria-label="Alertes en cours" className="divide-y divide-slate-100 dark:divide-slate-800">
            {shown.map((a) => {
              const rule = ruleOf(a.ruleId);
              return (
                <li key={a.id} className="lx-panel-in relative grid gap-x-4 gap-y-1.5 py-3.5 pl-6 pr-5 sm:grid-cols-[minmax(0,1fr)_auto] sm:items-center" style={{ transformOrigin: 'top left' }}>
                  <span aria-hidden className={`absolute bottom-3 left-0 top-3 w-1 rounded-r-full ${SEVERITY_BAR[a.severity]}`} />
                  <div className="min-w-0 space-y-1">
                    <div className="flex flex-wrap items-center gap-x-3 gap-y-0.5">
                      <StateLabel tone={SEVERITY_TONE[a.severity]}>{SEVERITY_LABEL[a.severity]}</StateLabel>
                      <Link href={`/organizations/${a.organizationId}`} className={`min-w-0 max-w-full truncate rounded py-0.5 text-sm font-semibold text-slate-950 hover:underline dark:text-slate-100 ${focus}`}>{a.name}</Link>
                      {!a.told && <span title="Pas encore signalée dans un résumé par e-mail" className="rounded-full bg-violet-50 px-2 py-0.5 text-xs font-semibold text-violet-700 dark:bg-violet-500/15 dark:text-violet-300">Nouvelle</span>}
                    </div>
                    <p className="text-sm text-slate-800 dark:text-slate-200">{a.message}</p>
                    <p className="text-xs text-slate-600 dark:text-slate-400">
                      {rule ? <>{PHRASES[rule.kind].choice}{rule.tag ? ` · ${ruleScopeLabel(rule.tag)}` : ''} · </> : null}détectée le {dayLabel(a.since)}
                    </p>
                  </div>
                  <Link href={`/organizations/${a.organizationId}`} className={`inline-flex min-h-9 items-center gap-1 justify-self-start rounded-lg px-2 text-sm font-semibold text-violet-700 hover:bg-violet-50 sm:justify-self-end dark:text-violet-300 dark:hover:bg-violet-500/10 ${focus}`}>
                    Ouvrir le client<span className="sr-only"> : {a.name}</span><ArrowRight size={14} aria-hidden />
                  </Link>
                </li>
              );
            })}
          </ul>
          {alerts.length >= SERVER_LIMIT && <p className="border-t border-slate-100 px-5 py-3 text-xs text-slate-600 dark:border-slate-800 dark:text-slate-400">Les {SERVER_LIMIT} alertes les plus graves sont affichées.</p>}
        </>
      ) : (
        <EmptyAlerts posture={posture} activeRules={rules.filter((r) => r.enabled).length} onCreateRule={onCreateRule} onShowRules={onShowRules} />
      )}
    </section>
  );
}

function EmptyAlerts({ posture, activeRules, onCreateRule, onShowRules }: { posture: Exclude<AlertsPosture, 'raised'>; activeRules: number; onCreateRule: () => void; onShowRules: () => void }) {
  const base = 'flex flex-col items-start gap-3 px-5 py-8 sm:flex-row sm:gap-4';
  const icon = 'mt-0.5 shrink-0';
  if (posture === 'no-rules') {
    return (
      <div className={base}>
        <BellOff size={22} strokeWidth={1.75} aria-hidden className={`${icon} text-slate-400`} />
        <div className="max-w-xl">
          <p className="text-sm font-semibold text-slate-950 dark:text-slate-100">Aucune règle : rien n’est surveillé</p>
          <p className="mt-1 text-sm leading-6 text-slate-700 dark:text-slate-300">Sans règle, aucune alerte ne peut apparaître. Une règle surveille tous vos clients, ou ceux d’une étiquette, et lève une alerte dès que son seuil est atteint : un score de risque trop haut, un paiement en retard, une campagne en échec…</p>
          <button type="button" onClick={onCreateRule} className={`${primaryButton} mt-4`}><Plus size={14} aria-hidden />Créer ma première règle</button>
        </div>
      </div>
    );
  }
  if (posture === 'all-paused') {
    return (
      <div className={base}>
        <PauseCircle size={22} strokeWidth={1.75} aria-hidden className={`${icon} text-amber-600 dark:text-amber-400`} />
        <div className="max-w-xl">
          <p className="text-sm font-semibold text-slate-950 dark:text-slate-100">Toutes vos règles sont en pause</p>
          <p className="mt-1 text-sm leading-6 text-slate-700 dark:text-slate-300">Tant qu’elles le restent, aucune alerte n’est levée et le résumé quotidien n’a rien à dire. Reprenez une règle pour surveiller de nouveau vos clients.</p>
          <button type="button" onClick={onShowRules} className={`${quietButton} mt-4`}>Voir mes règles</button>
        </div>
      </div>
    );
  }
  return (
    <div className={base}>
      <CheckCircle2 size={22} strokeWidth={1.75} aria-hidden className={`${icon} text-emerald-600 dark:text-emerald-400`} />
      <div className="max-w-xl">
        <p className="text-sm font-semibold text-slate-950 dark:text-slate-100">Aucune alerte en cours</p>
        <p className="mt-1 text-sm leading-6 text-slate-700 dark:text-slate-300">Aucun de vos clients ne déclenche {activeRules > 1 ? `vos ${plural(activeRules, 'règle active', 'règles actives')}` : 'votre règle active'}. Les alertes sont recalculées toutes les heures et à chaque modification d’une règle.</p>
        <p className="mt-2 flex items-start gap-1.5 text-xs leading-5 text-slate-600 dark:text-slate-400"><SearchX size={13} aria-hidden className="mt-0.5 shrink-0" />Un client dont la mesure manque (aucune simulation encore) ne déclenche pas les règles chiffrées : l’absence d’alerte ne dit rien de lui.</p>
      </div>
    </div>
  );
}
