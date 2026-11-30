"use client";

import { Check, Circle, Crown, Sparkles, TrendingUp, Trophy } from 'lucide-react';
import type { EnabledHub, SeasonRowView } from '../../lib/gamification-types';
import { ordinalFr, plural, pointsTrend, rankChangeText } from '../../lib/league-format';
import { podiumKind, titleConditions } from '../../lib/league-season';
import { BadgeMedal } from '../gamification/BadgeMedal';
import { CYBER_MONTH_TITLE, CyberMonthMedal } from './CyberMonthMedal';
import { Eyebrow, SURFACE } from './league-ui';
import { PersonAvatar } from './PersonAvatar';

type Place = 1 | 2 | 3;
// The metal is decoration: the rank is always written (« 1er ») and the order of the columns carries it too.
const PLACE = {
  1: { pill: 'bg-amber-300 text-amber-950', step: 'bg-amber-300 text-amber-950', card: 'border-amber-300 dark:border-amber-500/60', stepH: 'sm:h-20', order: 'sm:order-2' },
  2: { pill: 'bg-slate-200 text-slate-800 dark:bg-slate-700 dark:text-slate-100', step: 'bg-slate-200 text-slate-800 dark:bg-slate-700 dark:text-slate-100', card: 'border-slate-200 dark:border-slate-700', stepH: 'sm:h-14', order: 'sm:order-1' },
  3: { pill: 'bg-orange-200 text-orange-950', step: 'bg-orange-200 text-orange-950', card: 'border-orange-200 dark:border-orange-500/40', stepH: 'sm:h-10', order: 'sm:order-3' },
} as const;

/** One person on the podium: avatar, name, level, points and how they moved — everything about progress, nothing about errors. */
function PodiumPerson({ row, rank, hub, rows, featured }: { row: SeasonRowView; rank: Place; hub: EnabledHub; rows: SeasonRowView[]; featured?: boolean }) {
  const trend = pointsTrend(row.delta, row.previousScore, hub.season.previousLabel);
  const move = rankChangeText(row.rankChange);
  const holdsTitle = rank === 1 && hub.podium.titleAwarded;
  // By rank, not by position: a limited manager's podium may miss a place (held outside their groups).
  const ahead = rows.find((r) => r.rank === (rank === 1 ? 2 : rank - 1));
  const diff = !ahead ? 0 : rank === 1 ? row.score - ahead.score : ahead.score - row.score;
  const gap = !ahead ? null : rank === 1 ? (diff === 0 ? 'Même score que le 2e' : `Avance de ${plural(diff, 'point', 'points')}`) : diff === 0 ? `Même score que le ${ordinalFr(ahead.rank)}` : `À ${plural(diff, 'point', 'points')} du ${ordinalFr(ahead.rank)}`;
  const extras = row.extras;
  return (
    <div className="flex w-full flex-col items-center text-center">
      <div className="relative">
        <PersonAvatar label={row.label} initials={row.initials} avatarUrl={row.avatarUrl} levelIcon={row.levelIcon} size={featured ? 'xl' : 'lg'} ring={rank === 1 ? 'gold' : row.you ? 'you' : undefined} />
        {holdsTitle && <CyberMonthMedal size="sm" decorative className="absolute -bottom-2 -right-4" />}
        <span aria-hidden className={`absolute -left-3 -top-1 flex h-7 min-w-7 items-center justify-center rounded-full px-1.5 text-xs font-bold ring-2 ring-white dark:ring-slate-900 ${PLACE[rank].pill}`}>{ordinalFr(rank)}</span>
      </div>
      <p className="mt-3 flex max-w-full items-center gap-1.5">
        <span className="truncate text-base font-bold text-slate-950 dark:text-slate-100">{row.label}</span>
        {row.you && <span className="shrink-0 rounded-full bg-violet-600 px-2 py-0.5 text-[10px] font-bold uppercase tracking-wide text-white">Vous</span>}
      </p>
      <p className="text-xs text-slate-600 dark:text-slate-400">Niveau {row.level} · {row.levelName}</p>
      {holdsTitle && <p className="mt-2 inline-flex items-center gap-1 rounded-full bg-slate-950 px-2.5 py-1 text-[11px] font-semibold text-amber-200"><Crown size={12} aria-hidden />{CYBER_MONTH_TITLE}</p>}
      {rank === 1 && !holdsTitle && !hub.season.closed && <p className="mt-2 inline-flex rounded-full bg-amber-100 px-2.5 py-1 text-[11px] font-semibold text-amber-900 dark:bg-amber-500/15 dark:text-amber-200">En tête pour l’instant</p>}
      <p className="mt-3 flex items-baseline gap-1"><span className={`font-bold tabular-nums leading-none text-slate-950 dark:text-slate-50 ${featured ? 'text-5xl' : 'text-4xl'}`}>{row.score}</span><span className="text-xs font-semibold text-slate-600 dark:text-slate-400">pts</span></p>
      <p className={`mt-1.5 flex flex-wrap items-center justify-center gap-x-2 gap-y-0.5 text-xs ${trend.tone === 'up' ? 'font-semibold text-emerald-700 dark:text-emerald-400' : 'text-slate-600 dark:text-slate-400'}`}>
        {trend.tone === 'up' && <TrendingUp size={13} aria-hidden />}<span>{trend.text}</span>
        {move && move.tone !== 'same' && <span className={move.tone === 'up' ? 'font-semibold text-emerald-700 dark:text-emerald-400' : ''}>· {move.text}</span>}
      </p>
      <p className="mt-1 text-xs text-slate-600 dark:text-slate-400">{plural(row.activeWeeks, 'semaine active', 'semaines actives')}{row.tied ? ' · ex æquo, départagé' : ''}</p>
      {gap && <p className="text-xs text-slate-500 dark:text-slate-400">{gap}</p>}
      {extras && (extras.badges.length > 0 || extras.titles > 0) && (
        <div className="mt-2.5 flex items-center justify-center gap-1.5">
          {extras.titles > 0 && <CyberMonthMedal size="xs" count={extras.titles} />}
          {extras.badges.map((b) => <span key={`${b.slug}-${b.tier}`} title={b.name}><BadgeMedal icon={b.icon} rarity={b.rarity} tier={b.tier} size="xs" /><span className="sr-only">{b.name}</span></span>)}
        </div>
      )}
    </div>
  );
}

function OpenPlace({ rank, outside }: { rank: Place; outside: boolean }) {
  return (
    <div className="flex min-h-[7rem] w-full flex-col items-center justify-center gap-2 rounded-2xl border border-dashed border-slate-300 px-3 py-5 text-center dark:border-slate-700">
      <span aria-hidden className={`flex h-9 min-w-9 items-center justify-center rounded-full px-2 text-sm font-bold ${PLACE[rank].pill}`}>{ordinalFr(rank)}</span>
      <span className="text-sm font-medium text-slate-600 dark:text-slate-400">{outside ? 'Hors de vos groupes' : 'Place à conquérir'}</span>
    </div>
  );
}

function Chip({ met, children }: { met: boolean; children: React.ReactNode }) {
  return (
    <li className={`inline-flex items-center gap-1.5 rounded-full px-3 py-1.5 text-xs font-semibold ${met ? 'bg-emerald-50 text-emerald-800 dark:bg-emerald-500/15 dark:text-emerald-300' : 'bg-slate-100 text-slate-700 dark:bg-slate-800 dark:text-slate-300'}`}>
      {met ? <Check size={13} aria-hidden /> : <Circle size={13} aria-hidden />}{children}<span className="sr-only">{met ? ' : condition remplie' : ' : condition pas encore remplie'}</span>
    </li>
  );
}

/** The conditions of the title, each with where the season stands: the reader always knows why it is, or is not, awarded. */
function TitleLine({ hub }: { hub: EnabledHub }) {
  const c = titleConditions(hub);
  return (
    <div className="mt-6 border-t border-slate-100 pt-5 dark:border-slate-800">
      <p className="flex items-center gap-2 text-sm font-semibold text-slate-900 dark:text-slate-100"><CyberMonthMedal size="xs" decorative />{CYBER_MONTH_TITLE}</p>
      <p className="mt-1 text-sm leading-6 text-slate-700 dark:text-slate-300">
        {c.closed
          ? c.awarded ? 'Décerné à la clôture du mois.' : 'Non décerné ce mois-ci : une condition n’était pas remplie.'
          : 'Décerné à la clôture du mois, à la personne n° 1, si deux conditions sont réunies :'}
      </p>
      <ul className="mt-3 flex flex-wrap gap-2" aria-label="Conditions du titre">
        <Chip met={c.participants.met}>{`Participants : ${c.participants.have} sur ${c.participants.need} minimum`}</Chip>
        <Chip met={Boolean(c.score?.met)}>{c.score ? `Points du n° 1 : ${c.score.have} sur ${c.score.need} minimum` : `Points du n° 1 : ${c.participants.need > 0 ? `${hub.ruleSummary.titleMinScore} minimum` : ''}`}</Chip>
      </ul>
      <p className="mt-3 text-xs leading-5 text-slate-600 dark:text-slate-400">Départage : points, puis régularité (semaines actives), puis premier arrivé. Les points de badge ne comptent pas.</p>
    </div>
  );
}

function EmptyPodium({ hub, audience, scorers }: { hub: EnabledHub; audience: 'employee' | 'manager'; scorers: number }) {
  const { season, participants } = hub;
  const ways = (['REFLEX', 'LEARNING', 'CHALLENGE'] as const).map((family) => hub.rules.find((r) => r.family === family)).filter((r): r is NonNullable<typeof r> => Boolean(r));
  const message = audience === 'manager'
    ? participants === 0 && scorers > 0
      ? `${plural(scorers, 'collaborateur a', 'collaborateurs ont')} marqué des points en ${season.label}, mais aucun ne participe au classement : la participation est volontaire et désactivée par défaut. Chacun peut s’inscrire depuis sa page Cyber League ; le podium se remplit alors avec ses points du mois.`
      : `Le podium de ${season.label} se remplit avec les personnes qui participent au classement, dès leurs premiers points.`
    : `Le podium de ${season.label} est ouvert : un premier signalement, une formation terminée ou un défi relevé vous place sur la première marche.`;
  return (
    <div className="mt-6 rounded-2xl border border-dashed border-slate-300 p-6 text-center sm:p-8 dark:border-slate-700">
      <span className="mx-auto flex h-12 w-12 items-center justify-center rounded-full bg-amber-50 text-amber-700 dark:bg-amber-500/15 dark:text-amber-300"><Trophy size={22} aria-hidden /></span>
      <p className="mt-3 text-lg font-bold text-slate-950 dark:text-slate-100">Le podium est ouvert</p>
      <p className="mx-auto mt-1.5 max-w-xl text-sm leading-6 text-slate-700 dark:text-slate-300">{message}</p>
      {ways.length > 0 && (
        <ul className="mx-auto mt-5 flex max-w-2xl flex-wrap justify-center gap-2" aria-label="Façons de marquer des points">
          {ways.map((r) => <li key={r.label} className="inline-flex items-center gap-1.5 rounded-full bg-violet-50 px-3 py-1.5 text-xs font-semibold text-violet-900 dark:bg-violet-500/15 dark:text-violet-200"><Sparkles size={12} aria-hidden />{r.label} · {r.points}</li>)}
        </ul>
      )}
    </div>
  );
}

/**
 * The month's top people, composed for what is really there: three or more make a podium; two make a first and a second with the third place open; ONE is a leader
 * (never a podium of one with two empty steps); nobody is an invitation. The title only belongs to a CLOSED month, and its two conditions are always written.
 */
export function MonthPodium({ hub, audience = 'employee' }: { hub: EnabledHub; audience?: 'employee' | 'manager' }) {
  const { podium, season } = hub;
  const scorers = hub.collective?.participants ?? 0;
  const rows = podium.rows;
  const outside = podium.outsideScope ?? [];
  const kind = podiumKind(rows, outside);
  const heading = season.closed && podium.titleAwarded ? CYBER_MONTH_TITLE : season.closed ? `Podium de ${season.label}` : 'Podium du mois';
  const row = (rank: Place) => rows.find((r) => r.rank === rank);

  return (
    <section aria-labelledby="league-podium" className={`${SURFACE} p-6 sm:p-8`}>
      <Eyebrow>{season.closed ? `Classement final · ${season.label}` : `En cours · ${season.label}`}</Eyebrow>
      <h2 id="league-podium" className="mt-1.5 text-2xl font-bold tracking-tight text-slate-950 dark:text-slate-100">{heading}</h2>

      {kind === 'empty' && <EmptyPodium hub={hub} audience={audience} scorers={scorers} />}

      {kind === 'solo' && (() => {
        const leader = rows[0];
        return (
          <div className="mt-6 grid gap-6 sm:grid-cols-[minmax(0,18rem)_minmax(0,1fr)] sm:items-center">
            <div className={`rounded-2xl border bg-white p-6 dark:bg-slate-900 ${PLACE[1].card} ${leader?.you ? 'outline outline-2 outline-offset-2 outline-violet-500' : ''}`}>
              {leader ? <PodiumPerson row={leader} rank={1} hub={hub} rows={rows} featured /> : <OpenPlace rank={1} outside />}
            </div>
            <div>
              <p className="text-base font-semibold text-slate-950 dark:text-slate-100">{leader ? `${leader.label} ouvre la saison.` : 'La première place est tenue hors de vos groupes.'}</p>
              <p className="mt-1.5 text-sm leading-6 text-slate-700 dark:text-slate-300">Une seule personne participe pour l’instant : il n’y a pas encore de podium. Les deuxième et troisième places restent ouvertes — chaque bonne action d’un participant de plus les remplit.</p>
              <ul className="mt-4 flex flex-wrap gap-2" aria-label="Places ouvertes">
                {([2, 3] as Place[]).map((r) => <li key={r} className="inline-flex items-center gap-2 rounded-full border border-dashed border-slate-300 px-3 py-1.5 text-xs font-semibold text-slate-700 dark:border-slate-700 dark:text-slate-300"><span aria-hidden className={`flex h-5 min-w-5 items-center justify-center rounded-full px-1 text-[10px] font-bold ${PLACE[r].pill}`}>{ordinalFr(r)}</span>Place à conquérir</li>)}
              </ul>
            </div>
          </div>
        );
      })()}

      {kind === 'duo' && (
        <div className="mt-8">
          <ol aria-label={`Podium ${season.label}`} className="grid gap-4 sm:grid-cols-2 sm:items-end">
            {([1, 2] as Place[]).map((rank) => {
              const r = row(rank);
              const outsideHeld = !r && outside.includes(rank);
              return (
                <li key={rank} aria-label={r ? `${ordinalFr(r.rank)} : ${r.label}${r.you ? ' (vous)' : ''}, ${r.score} points` : `${ordinalFr(rank)} place : hors de vos groupes`} className="lx-rise">
                  <div className={`rounded-2xl border bg-white p-6 dark:bg-slate-900 ${PLACE[rank].card} ${r?.you ? 'outline outline-2 outline-offset-2 outline-violet-500' : ''}`}>
                    {r ? <PodiumPerson row={r} rank={rank} hub={hub} rows={rows} featured={rank === 1} /> : <OpenPlace rank={rank} outside={outsideHeld} />}
                  </div>
                </li>
              );
            })}
          </ol>
          <p className="mt-4 inline-flex items-center gap-2 rounded-full border border-dashed border-slate-300 px-3 py-1.5 text-xs font-semibold text-slate-700 dark:border-slate-700 dark:text-slate-300"><span aria-hidden className={`flex h-5 min-w-5 items-center justify-center rounded-full px-1 text-[10px] font-bold ${PLACE[3].pill}`}>3e</span>Place à conquérir</p>
        </div>
      )}

      {kind === 'full' && (
        <ol aria-label={`Podium ${season.label}`} className="mt-8 grid gap-4 sm:grid-cols-3 sm:items-end sm:gap-5">
          {([1, 2, 3] as Place[]).map((rank) => {
            const r = row(rank);
            const outsideHeld = !r && outside.includes(rank);
            return (
              <li key={rank} aria-label={r ? `${ordinalFr(r.rank)} : ${r.label}${r.you ? ' (vous)' : ''}, ${r.score} points` : `${ordinalFr(rank)} place : ${outsideHeld ? 'hors de vos groupes' : 'à conquérir'}`} className={`lx-rise flex flex-col ${PLACE[rank].order}`} style={{ animationDelay: `${(4 - rank) * 90}ms` }}>
                <div className={`rounded-2xl border bg-white px-4 pb-6 pt-6 dark:bg-slate-900 ${PLACE[rank].card} ${rank === 1 ? 'sm:pb-8 sm:pt-8' : ''} ${r?.you ? 'outline outline-2 outline-offset-2 outline-violet-500' : ''}`}>
                  {r ? <PodiumPerson row={r} rank={rank} hub={hub} rows={rows} featured={rank === 1} /> : <OpenPlace rank={rank} outside={outsideHeld} />}
                </div>
                <span aria-hidden className={`hidden items-center justify-center rounded-b-xl text-xl font-bold sm:flex ${PLACE[rank].step} ${PLACE[rank].stepH}`}>{rank}</span>
              </li>
            );
          })}
        </ol>
      )}

      <TitleLine hub={hub} />
    </section>
  );
}
