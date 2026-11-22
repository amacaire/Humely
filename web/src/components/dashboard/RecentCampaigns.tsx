"use client";

import Link from 'next/link';
import { useCanOpen } from '../../lib/use-can-open';
import { tr, tx, useT } from '../../lib/i18n';
import { formatDateIn, withPercent } from '../../lib/format-locale';
import { REACTION_GROUPS, scoreLabel, summarizeReactions, type BehaviorBreakdown } from './dashboard-utils';

export type RecentCampaign = {
  id: string;
  name: string;
  status: string;
  completedAt?: string | null;
  createdAt?: string | null;
  awarenessScore: number | null;
  behavior?: BehaviorBreakdown;
  /** Completed but still inside its observation window: reactions so far, no score yet (api/src/reports/measurement.ts). */
  provisional?: boolean;
  measuredAt?: string | null;
};

const STATUS_LABEL: Record<string, string> = {
  DRAFT: tx('Brouillon'), SCHEDULED: tx('Planifiée'), QUEUED: tx('En file d’envoi'), RUNNING: tx('En cours d’envoi'), PAUSED: tx('En pause'), COMPLETED: tx('Terminée'), CANCELLED: tx('Annulée'), FAILED: tx('Échec'),
};
const day = { format: (date: Date) => formatDateIn(date, { day: 'numeric', month: 'short' }) };

function ReactionBar({ behavior }: { behavior: BehaviorBreakdown }) {
  const summary = summarizeReactions(behavior);
  const visible = summary.groups.filter((g) => g.percent > 0);
  const label = summary.groups.map((g) => `${withPercent(g.percent)} ${tr(REACTION_GROUPS.find((r) => r.id === g.id)!.label).toLowerCase()}`).join(', ');
  return (
    <div role="img" aria-label={tr('Réactions : {list}', { list: label })} className="flex h-2.5 w-full gap-0.5 overflow-hidden rounded-full">
      {visible.map((g) => {
        const group = REACTION_GROUPS.find((r) => r.id === g.id)!;
        return <span key={g.id} title={tr('{group} : {percent} ({count} sur {total})', { group: tr(group.label), percent: withPercent(g.percent), count: g.count, total: summary.total })} style={{ width: `${g.percent}%`, background: group.color }} />;
      })}
    </div>
  );
}

/** The last campaigns scheduled or sent (drafts are counted in « À faire »), each drawn with the same four colours as the headline
 * chart so the legend is learned once. */
export function RecentCampaigns({ campaigns }: { campaigns: RecentCampaign[] }) {
  const t = useT();
  const canOpen = useCanOpen();
  const canCampaigns = canOpen('/campaigns');
  return (
    <section aria-labelledby="recent-title" className="rounded-2xl border border-slate-200/80 bg-white p-6 shadow-[0_2px_10px_rgba(15,23,42,0.025)] dark:border-slate-800 dark:bg-slate-900 dark:shadow-none">
      <div className="flex flex-wrap items-start justify-between gap-x-6 gap-y-2">
        <div>
          <h3 id="recent-title" className="text-sm font-bold text-slate-950 dark:text-slate-100">{t('Dernières campagnes')}</h3>
          <ul className="mt-2 flex flex-wrap gap-x-4 gap-y-1" aria-label={t('Légende des couleurs')}>
            {REACTION_GROUPS.map((g) => <li key={g.id} className="flex items-center gap-1.5 text-[11px] text-slate-500 dark:text-slate-400"><span aria-hidden className="h-2.5 w-2.5 rounded-[3px]" style={{ background: g.color }} />{t(g.label)}</li>)}
          </ul>
        </div>
        {canCampaigns && <Link href="/campaigns" className="text-xs font-semibold text-violet-700 hover:underline dark:text-violet-400">{t('Toutes les campagnes')} →</Link>}
      </div>

      {campaigns.length === 0 ? (
        <p className="mt-6 rounded-xl border border-dashed border-slate-200 px-4 py-8 text-center text-xs text-slate-500 dark:border-slate-700 dark:text-slate-400">{t('Aucune campagne envoyée pour le moment.')}</p>
      ) : (
        <ul className="mt-3 divide-y divide-slate-100 dark:divide-slate-800">
          {campaigns.map((c) => {
            const finished = c.status === 'COMPLETED' && c.behavior && summarizeReactions(c.behavior).total > 0;
            const when = c.completedAt ?? c.createdAt;
            return (
              <li key={c.id}>
                <RowLink href={canCampaigns ? `/campaigns/${c.id}/report` : null} className="grid items-center gap-x-6 gap-y-2 py-3 outline-offset-2 hover:bg-slate-50/60 focus-visible:outline-2 focus-visible:outline-violet-500 md:grid-cols-[minmax(0,1.2fr)_minmax(0,1.6fr)_110px] dark:hover:bg-slate-800/60">
                  <span className="min-w-0">
                    <span className="block truncate text-[13px] font-semibold text-slate-900 dark:text-slate-100">{c.name}</span>
                    <span className="block text-[11px] text-slate-500 dark:text-slate-400">{STATUS_LABEL[c.status] ? t(STATUS_LABEL[c.status]) : c.status}{when ? ` · ${day.format(new Date(when))}` : ''}{c.provisional && c.measuredAt ? ` · ${t('résultats définitifs le {date}', { date: day.format(new Date(c.measuredAt)) })}` : ''}</span>
                  </span>
                  {finished ? <ReactionBar behavior={c.behavior!} /> : <span className="text-[11px] text-slate-500 dark:text-slate-400">{c.status === 'COMPLETED' ? t('Aucune réponse mesurée') : t('Résultats disponibles à la fin de la campagne')}</span>}
                  {finished && c.provisional ? (
                    // Reactions so far, no score yet: said once, short; the date is in the campaign's line.
                    <span className="text-right text-[11px] font-medium text-slate-500 dark:text-slate-400" title={t('Le score est calculé à la fin de la période d’observation qui suit le dernier envoi.')}>{t('Provisoire')}</span>
                  ) : finished && c.awarenessScore !== null ? (
                    <span className="text-right"><span className="text-base font-bold text-slate-950 dark:text-slate-100">{c.awarenessScore}</span><span className="text-[11px] text-slate-300 dark:text-slate-600">/100</span><span className="block text-[10px] font-medium text-slate-500 dark:text-slate-400">{scoreLabel(c.awarenessScore)}</span></span>
                  ) : <span />}
                </RowLink>
              </li>
            );
          })}
        </ul>
      )}
    </section>
  );
}

/** A row that links to its page when the member may open it, and is plain text otherwise. */
function RowLink({ href, className, children }: { href: string | null; className?: string; children: React.ReactNode }) {
  return href ? <Link href={href} className={className}>{children}</Link> : <div className={className}>{children}</div>;
}
