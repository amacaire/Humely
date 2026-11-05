"use client";

import { TrendingUp, Users } from 'lucide-react';
import type { EnabledHub, SeasonRowView } from '../../lib/gamification-types';
import { plural, pointsTrend } from '../../lib/league-format';
import { PersonAvatar } from './PersonAvatar';

function Row({ row, previousLabel }: { row: SeasonRowView; previousLabel: string }) {
  const trend = pointsTrend(row.delta, row.previousScore, previousLabel);
  return (
    <li aria-current={row.you ? 'true' : undefined} className={`flex min-h-14 items-center gap-3 rounded-xl px-3 py-2 ${row.you ? 'bg-violet-50 ring-1 ring-violet-200 dark:bg-violet-500/10 dark:ring-violet-500/30' : 'hover:bg-slate-50 dark:hover:bg-slate-800'}`}>
      <span className="w-7 text-center text-sm font-bold tabular-nums text-slate-500 dark:text-slate-400">{row.rank}</span>
      <PersonAvatar label={row.label} initials={row.initials} avatarUrl={row.avatarUrl} levelIcon={row.levelIcon} size="sm" ring={row.you ? 'you' : undefined} />
      <span className="min-w-0 flex-1">
        <span className="flex items-center gap-1.5"><span className="truncate text-sm font-semibold text-slate-900 dark:text-slate-100">{row.label}</span>{row.you && <span className="shrink-0 rounded-full bg-violet-600 px-2 py-0.5 text-[10px] font-bold uppercase tracking-wide text-white">Vous</span>}</span>
        <span className="block truncate text-[11px] text-slate-500 dark:text-slate-400">Niveau {row.level} · {row.levelName}{row.tied ? ' · ex æquo' : ''}</span>
      </span>
      <span className="text-right">
        <span className="block text-sm font-bold tabular-nums text-slate-900 dark:text-slate-100">{row.score}<span className="ml-1 text-[11px] font-medium text-slate-400 dark:text-slate-500">pts</span></span>
        <span className={`block text-[11px] ${trend.tone === 'up' ? 'font-semibold text-emerald-700 dark:text-emerald-400' : 'text-slate-400 dark:text-slate-500'}`}>{trend.tone === 'up' ? <TrendingUp size={11} aria-hidden className="mr-0.5 inline" /> : null}{trend.tone === 'none' ? 'Nouveau' : trend.tone === 'same' ? 'Stable' : `${row.delta > 0 ? '+' : '−'}${Math.abs(row.delta)}`}<span className="sr-only"> {trend.text}</span></span>
      </span>
    </li>
  );
}

/** The season's full ranking — only when the organisation allows an individual ranking. The viewer's own row is always there. */
export function SeasonRanking({ hub }: { hub: EnabledHub }) {
  const { ranking, season } = hub;
  return (
    <section aria-labelledby="league-ranking" className="rounded-3xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-5 sm:p-6">
      <div className="flex flex-wrap items-baseline justify-between gap-2">
        <h2 id="league-ranking" className="text-lg font-bold text-slate-950 dark:text-slate-100">Classement de {season.label}</h2>
        <p className="text-xs text-slate-500 dark:text-slate-400">{plural(ranking.total, 'participant', 'participants')}</p>
      </div>
      {ranking.rows.length === 0 ? (
        <div className="mt-4 rounded-2xl border border-dashed border-slate-200 dark:border-slate-800 p-8 text-center">
          <Users size={22} aria-hidden className="mx-auto text-slate-300 dark:text-slate-600" />
          <p className="mt-2 text-sm font-semibold text-slate-700 dark:text-slate-300">Le classement se construit</p>
          <p className="mt-1 text-sm text-slate-500 dark:text-slate-400">Il apparaît dès qu’une personne qui participe au classement marque des points.</p>
        </div>
      ) : (
        <ol aria-label={`Classement ${season.label}`} className="mt-3 space-y-0.5">
          {ranking.rows.map((row) => <Row key={row.rank} row={row} previousLabel={season.previousLabel} />)}
          {ranking.me && (
            <>
              <li aria-hidden className="py-1 text-center text-xs text-slate-300 dark:text-slate-600">···</li>
              <Row row={ranking.me} previousLabel={season.previousLabel} />
            </>
          )}
        </ol>
      )}
      {hub.settings.displayMode === 'ANONYMOUS' && ranking.rows.length > 0 && <p className="mt-3 text-[11px] text-slate-400 dark:text-slate-500">Classement anonyme : seuls les niveaux sont affichés.</p>}
    </section>
  );
}
