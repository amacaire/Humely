"use client";

import { useRef } from 'react';
import { RefreshCw } from 'lucide-react';
import { alertsPosture } from '../../../../lib/portfolio-alerts-view';
import { PortfolioShell } from '../../../../components/portfolio/PortfolioShell';
import { AlertsSummary } from '../../../../components/portfolio/alerts/AlertsSummary';
import { OpenAlertsPanel } from '../../../../components/portfolio/alerts/OpenAlertsPanel';
import { RulesPanel } from '../../../../components/portfolio/alerts/RulesPanel';
import { DigestPanel } from '../../../../components/portfolio/alerts/DigestPanel';
import { AlertsSkeleton, Spinner, timeLabel } from '../../../../components/portfolio/alerts/alerts-ui';
import { useAlerts } from '../../../../components/portfolio/alerts/use-alerts';
import { focus } from '../../../../components/portfolio/kit';
import { plural } from '../../../../lib/portfolio-alerts-view';

/**
 * "Alertes" — the supervision of your clients, in three questions: where does the portfolio stand now (the figures and the alerts), what is being watched (the rules), and how
 * are you told (the daily e-mail). A rule watches only what you may already see; an alert is told once, and one that clears and comes back is told again; a switched-off
 * client raises none. Every change to a rule re-evaluates the alerts at once, so the page always shows what the rules say now — recalculating by hand is a convenience.
 */
export default function AlertsPage() {
  const { query, lastRun, sendResult, justAdded, create, toggle, remove, recalculate, setDaily, sendNow } = useAlerts();
  const { data, isLoading, isError, refetch } = query;
  const kindRef = useRef<HTMLSelectElement>(null);
  const rulesRef = useRef<HTMLDivElement>(null);
  const digestRef = useRef<HTMLButtonElement>(null);

  const reveal = (el: HTMLElement | null, focusTarget?: HTMLElement | null) => {
    if (!el) return;
    const calm = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    el.scrollIntoView({ behavior: calm ? 'auto' : 'smooth', block: 'center' });
    focusTarget?.focus({ preventScroll: true });
  };

  return (
    <PortfolioShell
      title="Alertes" scoped={false}
      description="Ce qui demande votre attention chez vos clients, les règles qui le surveillent et la façon dont vous en êtes prévenu."
      actions={
        <>
          <span aria-live="polite" className="text-xs text-slate-600 dark:text-slate-400">
            {recalculate.isPending ? 'Calcul en cours…' : lastRun ? `Recalculé à ${timeLabel(lastRun.at)} : ${plural(lastRun.created, 'nouvelle', 'nouvelles')}, ${plural(lastRun.resolved, 'résolue', 'résolues')}` : ''}
          </span>
          <button
            type="button" onClick={() => recalculate.mutate()} disabled={recalculate.isPending || !data}
            title="Relit vos clients et met les alertes à jour tout de suite. Elles le sont déjà toutes les heures et à chaque changement de règle."
            className={`inline-flex min-h-9 items-center gap-1.5 rounded-lg px-3 text-sm font-medium text-slate-700 transition-colors max-sm:-ml-3 hover:bg-slate-100 disabled:cursor-not-allowed disabled:opacity-60 motion-reduce:transition-none dark:text-slate-300 dark:hover:bg-slate-800 ${focus}`}
          >
            {recalculate.isPending ? <Spinner /> : <RefreshCw size={14} aria-hidden />}Recalculer maintenant
          </button>
        </>
      }
    >
      {isLoading ? <AlertsSkeleton />
        : isError || !data ? (
          <div role="alert" className="rounded-2xl border border-rose-200 bg-rose-50 px-5 py-4 text-sm text-rose-800 dark:border-rose-500/30 dark:bg-rose-500/10 dark:text-rose-200">
            Les alertes n’ont pas pu être chargées. <button type="button" onClick={() => void refetch()} className="font-semibold underline">Réessayer</button>
          </div>
        ) : (
          <>
            <AlertsSummary data={data} onCreateRule={() => reveal(rulesRef.current, kindRef.current)} onShowDigest={() => reveal(document.getElementById('digest'), digestRef.current)} />
            <div className="grid items-start gap-6 xl:grid-cols-[minmax(0,1fr)_24rem]">
              <div className="min-w-0 space-y-6">
                <OpenAlertsPanel
                  alerts={data.open} rules={data.rules} posture={alertsPosture(data.rules, data.open)}
                  onCreateRule={() => reveal(rulesRef.current, kindRef.current)} onShowRules={() => reveal(rulesRef.current)}
                />
                <div ref={rulesRef} className="scroll-mt-24">
                  <RulesPanel ref={kindRef} rules={data.rules} alerts={data.open} justAdded={justAdded} create={create} toggle={toggle} remove={remove} />
                </div>
              </div>
              <DigestPanel ref={digestRef} data={data} setDaily={setDaily} sendNow={sendNow} result={sendResult} />
            </div>
          </>
        )}
    </PortfolioShell>
  );
}
