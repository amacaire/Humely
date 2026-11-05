"use client";

import { Crown, TrendingUp } from 'lucide-react';
import type { EnabledHub, SeasonRowView } from '../../lib/gamification-types';
import { ordinalFr, plural, pointsTrend, rankChangeText } from '../../lib/league-format';
import { BadgeMedal } from '../gamification/BadgeMedal';
import { CYBER_MONTH_TITLE, CyberMonthMedal } from './CyberMonthMedal';
import { PersonAvatar } from './PersonAvatar';

// Podium colours: text always says the rank as well ("1er"), so the metal is decoration, never the only signal.
const PLACE = {
  1: { pill: 'bg-amber-300 text-amber-950', step: 'from-amber-300 to-amber-400 text-amber-950', card: 'border-amber-300 bg-white shadow-lg shadow-amber-900/10 dark:border-amber-500/50 dark:bg-slate-900 dark:shadow-none', stepH: 'sm:h-24', order: 'sm:order-2' },
  2: { pill: 'bg-slate-200 dark:bg-slate-700 text-slate-800 dark:text-slate-200', step: 'from-slate-200 to-slate-300 text-slate-800', card: 'border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 shadow-sm', stepH: 'sm:h-16', order: 'sm:order-1' },
  3: { pill: 'bg-orange-200 text-orange-950', step: 'from-orange-200 to-orange-300 text-orange-950', card: 'border-orange-200 bg-white shadow-sm dark:border-orange-500/40 dark:bg-slate-900', stepH: 'sm:h-11', order: 'sm:order-3' },
} as const;
type Place = keyof typeof PLACE;

function Slot({ rank, row, rows, hub }: { rank: Place; row?: SeasonRowView; rows: SeasonRowView[]; hub: EnabledHub }) {
  const place = PLACE[rank];
  const winner = rank === 1;
  const step = (
    <span aria-hidden className={`hidden items-center justify-center rounded-t-xl bg-gradient-to-b text-2xl font-bold sm:flex ${place.step} ${place.stepH}`}>{rank}</span>
  );
  // A place held by someone outside a limited manager's groups: taken, and not theirs to see.
  if (!row && hub.podium.outsideScope?.includes(rank)) {
    return (
      <li className={`flex flex-col ${place.order}`} aria-label={`${ordinalFr(rank)} place : hors de vos groupes`}>
        <div className="flex min-h-[112px] flex-1 items-center gap-3 rounded-2xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 p-4 sm:flex-col sm:justify-center sm:text-center">
          <span aria-hidden className={`flex h-9 min-w-9 items-center justify-center rounded-full px-2 text-sm font-bold ${place.pill}`}>{ordinalFr(rank)}</span>
          <span className="text-sm font-medium text-slate-500 dark:text-slate-400">Hors de vos groupes</span>
        </div>
        {step}
      </li>
    );
  }
  // Open places are an invitation, not an empty box.
  if (!row) {
    return (
      <li className={`flex flex-col ${place.order}`} aria-label={`${ordinalFr(rank)} place à conquérir`}>
        <div className="flex min-h-[112px] flex-1 items-center gap-3 rounded-2xl border border-dashed border-slate-300 dark:border-slate-700 bg-white/60 dark:bg-slate-900 p-4 sm:flex-col sm:justify-center sm:text-center">
          <span aria-hidden className={`flex h-9 min-w-9 items-center justify-center rounded-full px-2 text-sm font-bold ${place.pill}`}>{ordinalFr(rank)}</span>
          <span className="text-sm font-medium text-slate-500 dark:text-slate-400">Place à conquérir</span>
        </div>
        {step}
      </li>
    );
  }
  const trend = pointsTrend(row.delta, row.previousScore, hub.season.previousLabel);
  const move = rankChangeText(row.rankChange);
  // By rank, not by position: a limited manager's podium may miss a place (held outside their groups).
  const ahead = rows.find((r) => r.rank === (rank === 1 ? 2 : rank - 1));
  const diff = !ahead ? 0 : rank === 1 ? row.score - ahead.score : ahead.score - row.score;
  const gap = !ahead ? null : rank === 1 ? (diff === 0 ? 'Même score que le 2e' : `Avance de ${plural(diff, 'point', 'points')} sur le 2e`) : diff === 0 ? `Même score que le ${ordinalFr(ahead.rank)}` : `À ${plural(diff, 'point', 'points')} du ${ordinalFr(ahead.rank)}`;
  const holdsTitle = winner && hub.podium.titleAwarded;
  const extras = row.extras;
  return (
    <li
      aria-label={`${ordinalFr(row.rank)} : ${row.label}${row.you ? ' (vous)' : ''}, ${row.score} points`}
      className={`lx-rise flex flex-col ${place.order}`}
      style={{ animationDelay: `${(4 - rank) * 90}ms` }}
    >
      <div className={`relative flex flex-1 items-center gap-4 overflow-hidden rounded-2xl border p-4 sm:flex-col sm:gap-2 sm:px-3 sm:pb-5 sm:text-center ${place.card} ${winner ? 'sm:pb-7 sm:pt-6' : 'sm:pt-5'} ${row.you ? 'outline outline-2 outline-offset-2 outline-violet-500' : ''}`}>
        {winner && <span aria-hidden className="absolute inset-x-0 top-0 h-1 bg-gradient-to-r from-amber-300 via-amber-500 to-amber-300" />}
        <div className="relative shrink-0">
          <PersonAvatar label={row.label} initials={row.initials} avatarUrl={row.avatarUrl} levelIcon={row.levelIcon} size={winner ? 'xl' : 'lg'} ring={winner ? 'gold' : row.you ? 'you' : undefined} />
          {holdsTitle && <CyberMonthMedal size="sm" decorative className="absolute -bottom-2 -right-3" />}
          <span aria-hidden className={`absolute -left-2 -top-1 flex h-7 min-w-7 items-center justify-center rounded-full px-1.5 text-xs font-bold ring-2 ring-white dark:ring-slate-900 ${place.pill}`}>{ordinalFr(rank)}</span>
        </div>
        <div className="min-w-0 flex-1 sm:w-full sm:flex-none">
          <p className="flex items-center gap-1.5 sm:justify-center">
            <span className="truncate text-base font-bold text-slate-950 dark:text-slate-100">{row.label}</span>
            {row.you && <span className="shrink-0 rounded-full bg-violet-600 px-2 py-0.5 text-[10px] font-bold uppercase tracking-wide text-white">Vous</span>}
          </p>
          <p className="text-xs text-slate-500 dark:text-slate-400">Niveau {row.level} · {row.levelName}</p>
          {holdsTitle && <p className="mt-1.5 inline-flex items-center gap-1 rounded-full bg-slate-950 px-2.5 py-1 text-[11px] font-semibold text-amber-200"><Crown size={12} aria-hidden />{CYBER_MONTH_TITLE}</p>}
          {winner && !holdsTitle && !hub.season.closed && <p className="mt-1.5 inline-flex items-center gap-1 rounded-full bg-amber-100 px-2.5 py-1 text-[11px] font-semibold text-amber-900 dark:bg-amber-500/15 dark:text-amber-200">En tête pour l’instant</p>}
          <p className="mt-2 flex items-baseline gap-1 sm:justify-center"><span className={`font-bold tabular-nums text-slate-950 dark:text-slate-100 ${winner ? 'text-4xl' : 'text-3xl'}`}>{row.score}</span><span className="text-xs font-semibold text-slate-500 dark:text-slate-400">pts</span></p>
          <p className={`mt-1 flex flex-wrap items-center gap-x-2 gap-y-0.5 text-xs sm:justify-center ${trend.tone === 'up' ? 'font-semibold text-emerald-700 dark:text-emerald-400' : 'text-slate-500 dark:text-slate-400'}`}>
            {trend.tone === 'up' && <TrendingUp size={13} aria-hidden />}
            <span>{trend.text}</span>
            {move && move.tone !== 'same' && <span className={move.tone === 'up' ? 'font-semibold text-emerald-700 dark:text-emerald-400' : 'text-slate-500 dark:text-slate-400'}>· {move.text}</span>}
          </p>
          {gap && <p className="mt-0.5 text-xs text-slate-500 dark:text-slate-400">{gap}</p>}
          {row.tied && <p className="mt-0.5 text-[11px] text-slate-400 dark:text-slate-500">Ex æquo, départagé</p>}
          {extras && (extras.badges.length > 0 || extras.titles > 0) && (
            <div className="mt-2.5 flex items-center gap-1.5 sm:justify-center">
              {extras.titles > 0 && <CyberMonthMedal size="xs" count={extras.titles} />}
              {extras.badges.map((b) => <span key={`${b.slug}-${b.tier}`} title={b.name}><BadgeMedal icon={b.icon} rarity={b.rarity} tier={b.tier} size="xs" /><span className="sr-only">{b.name}</span></span>)}
            </div>
          )}
        </div>
      </div>
      {step}
    </li>
  );
}

/** The month's top three: a podium on tablet and desktop, three stacked cards on a phone. The title only belongs to a CLOSED month. */
export function MonthPodium({ hub, audience = 'employee' }: { hub: EnabledHub; audience?: 'employee' | 'manager' }) {
  const { podium, season, participants } = hub;
  // People who scored this month, taking part in the rankings or not (the collective goal counts them all).
  const scorers = hub.collective?.participants ?? 0;
  const rows = podium.rows;
  const heading = season.closed && podium.titleAwarded ? CYBER_MONTH_TITLE : season.closed ? `Podium de ${season.label}` : 'Podium du mois';
  return (
    <section aria-labelledby="league-podium" className="relative overflow-hidden rounded-3xl border border-indigo-100 bg-gradient-to-b from-indigo-50/80 via-white to-white p-5 sm:p-7 dark:border-slate-800 dark:from-indigo-950/40 dark:via-slate-900 dark:to-slate-900">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <p className="text-[11px] font-bold uppercase tracking-[0.16em] text-indigo-600 dark:text-indigo-300">{season.closed ? `Classement final · ${season.label}` : `En cours · ${season.label}`}</p>
          <h2 id="league-podium" className="mt-1 text-2xl font-bold tracking-tight text-slate-950 dark:text-slate-100">{heading}</h2>
          <p className="mt-1 max-w-xl text-sm leading-6 text-slate-600 dark:text-slate-400">
            {rows.length === 0
              ? audience === 'manager'
                ? participants === 0 && scorers > 0
                  ? `${plural(scorers, 'collaborateur a', 'collaborateurs ont')} marqué des points en ${season.label}, mais aucun ne participe au classement : la participation est volontaire et désactivée par défaut. Chacun peut s’inscrire depuis sa page Cyber League ; le podium se remplit alors avec ses points du mois.`
                  : `Le podium de ${season.label} est ouvert : il se remplit avec les personnes qui participent au classement dès leurs premiers points.`
                : `Le podium de ${season.label} est ouvert : un premier signalement, une formation terminée ou un défi relevé vous place sur la première marche.`
              : season.closed
                ? podium.titleAwarded ? 'Le titre a été décerné à la clôture du mois.' : `Aucun titre décerné ce mois-ci : il faut au moins ${podium.minParticipants} participants et une vraie activité.`
                : `Le titre sera décerné à la clôture du mois${participants < podium.minParticipants ? `, dès ${podium.minParticipants} participants` : ''}.`}
          </p>
        </div>
      </div>
      <ol aria-label={`Podium ${season.label}`} className="mt-6 grid gap-3 sm:grid-cols-3 sm:items-end sm:gap-4">
        {([1, 2, 3] as Place[]).map((rank) => <Slot key={rank} rank={rank} row={rows.find((r) => r.rank === rank)} rows={rows} hub={hub} />)}
      </ol>
      <p className="mt-4 text-[11px] leading-5 text-slate-400 dark:text-slate-500">Départage : points, puis régularité (semaines actives), puis premier arrivé. Les points de badge ne comptent pas. Titre : {podium.minParticipants} participants minimum et {hub.ruleSummary.titleMinScore} points.</p>
    </section>
  );
}
