"use client";

import Link from 'next/link';
import { ArrowRight } from 'lucide-react';
import { dateParts, plural, pct, runLine, type CampaignPoint, type RunLike, type RunState } from './automation-detail-model';
import { DifficultyChip, Section, secondaryButton } from './parts';

const STATE_STYLE: Record<RunState, { dot: string; text: string }> = {
  finished: { dot: 'bg-emerald-500', text: 'text-emerald-700 dark:text-emerald-300' },
  running: { dot: 'bg-violet-500', text: 'text-violet-700 dark:text-violet-300' },
  proposal: { dot: 'bg-violet-500', text: 'text-violet-700 dark:text-violet-300' },
  failed: { dot: 'bg-rose-500', text: 'text-rose-700 dark:text-rose-300' },
  skipped: { dot: 'bg-slate-400', text: 'text-slate-600 dark:text-slate-300' },
  cancelled: { dot: 'bg-slate-400', text: 'text-slate-600 dark:text-slate-300' },
  empty: { dot: 'bg-slate-400', text: 'text-slate-600 dark:text-slate-300' },
};

const columns = 'md:grid-cols-[7rem_minmax(0,1fr)_8.5rem_8.5rem_10rem]';

/**
 * The campaigns this automation produced, newest first, as a list a person can run down: date, scenario and its level, result, state, and the way to the real campaign page. One line per run;
 * a run that did not send anything (skipped, failed, cancelled) says why on its line instead of looking like a result. Ten at a time, older ones on request.
 */
export function RunHistory({ runs, campaigns, tz, hasMore, onMore }: { runs: RunLike[]; campaigns: CampaignPoint[]; tz: string; hasMore: boolean; onMore: () => void }) {
  const byId = new Map(campaigns.map((c) => [c.campaignId, c]));
  return (
    <Section id="history" title="Historique" lead="Chaque exécution de l’automatisation, de la plus récente à la plus ancienne.">
      {runs.length === 0 ? (
        <p className="text-sm leading-5 text-slate-600 dark:text-slate-300">Aucune exécution pour le moment. Les campagnes générées par cette automatisation apparaîtront ici, avec leurs résultats.</p>
      ) : (
        <>
          <div aria-hidden className={`hidden gap-x-6 border-b border-slate-100 pb-2 text-xs text-slate-500 md:grid ${columns} dark:border-slate-800 dark:text-slate-400`}>
            <span>Date</span><span>Campagne</span><span>Résultat</span><span>État</span><span />
          </div>
          <ol className="divide-y divide-slate-100 dark:divide-slate-800">
            {runs.map((run) => {
              const line = runLine(run, run.campaignId ? byId.get(run.campaignId) : undefined);
              const style = STATE_STYLE[line.state];
              const date = dateParts(run.scheduledAt, tz);
              return (
                <li key={run.id} className={`grid grid-cols-2 items-start gap-x-6 gap-y-2 py-4 ${columns}`}>
                  <div className="md:order-1">
                    <p className="text-sm font-semibold text-slate-900 dark:text-slate-100">{date.day} {date.month} {date.year}</p>
                    <p className="text-xs text-slate-500 dark:text-slate-400">{date.time}</p>
                  </div>
                  <p className={`flex items-center justify-end gap-2 text-sm font-medium md:order-4 md:justify-start ${style.text}`}><span aria-hidden className={`h-2 w-2 shrink-0 rounded-full ${style.dot}`} />{line.label}</p>
                  <div className="col-span-2 min-w-0 md:order-2 md:col-span-1">
                    {line.scenario && <p className="break-words text-sm font-medium text-slate-900 dark:text-slate-100">{line.scenario}</p>}
                    {line.difficulty && line.state !== 'skipped' && line.state !== 'failed' && <div className="mt-1"><DifficultyChip level={line.difficulty} /></div>}
                    {line.note && <p className={`mt-1 text-sm leading-5 ${line.state === 'failed' ? 'text-rose-700 dark:text-rose-300' : line.state === 'skipped' ? 'text-amber-800 dark:text-amber-300' : 'text-slate-500 dark:text-slate-400'}`}>{line.note}</p>}
                  </div>
                  <div className={`md:order-3 ${line.result ? '' : 'max-md:hidden'}`}>
                    {line.result ? (
                      <>
                        <p className="text-sm font-semibold text-slate-900 tabular-nums dark:text-slate-100">{pct(line.result.clickRate)} <span className="font-normal text-slate-500 dark:text-slate-400">de clics</span></p>
                        <p className={`text-xs ${line.result.small ? 'text-amber-800 dark:text-amber-300' : 'text-slate-500 dark:text-slate-400'}`}>{plural(line.result.sent, 'destinataire', 'destinataires')}{line.result.small ? ' · à lire avec prudence' : ''}</p>
                      </>
                    ) : <p className="text-sm text-slate-400 dark:text-slate-500"><span aria-hidden>—</span><span className="sr-only">Pas de résultat</span></p>}
                  </div>
                  <div className="justify-self-end md:order-5">
                    {line.campaignId && <Link href={`/campaigns/${line.campaignId}`} className="inline-flex min-h-9 items-center gap-1.5 whitespace-nowrap rounded-lg text-sm font-semibold text-violet-700 outline-none hover:text-violet-900 focus-visible:ring-2 focus-visible:ring-violet-400 dark:text-violet-300">Voir la campagne<ArrowRight size={14} aria-hidden /></Link>}
                  </div>
                </li>
              );
            })}
          </ol>
          {hasMore && <div className="mt-4 text-center"><button type="button" onClick={onMore} className={secondaryButton}>Afficher les exécutions plus anciennes</button></div>}
        </>
      )}
    </Section>
  );
}
