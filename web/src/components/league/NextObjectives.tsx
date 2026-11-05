"use client";

import { ArrowRight, CheckCircle2, Flag, Route, Target } from 'lucide-react';
import type { EnabledHub, PersonalView } from '../../lib/gamification-types';
import { gapText } from '../../lib/league-format';

function Tile({ icon, eyebrow, title, detail, percent, footer }: { icon: React.ReactNode; eyebrow: string; title: string; detail: string; percent?: number; footer?: React.ReactNode }) {
  return (
    <article className="flex flex-col rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-5">
      <p className="flex items-center gap-2 text-[11px] font-bold uppercase tracking-[0.14em] text-indigo-600 dark:text-indigo-300">{icon}{eyebrow}</p>
      <h3 className="mt-2 text-base font-bold text-slate-950 dark:text-slate-100">{title}</h3>
      <p className="mt-1 text-sm leading-6 text-slate-600 dark:text-slate-400">{detail}</p>
      {typeof percent === 'number' && (
        <div className="mt-3" role="progressbar" aria-valuemin={0} aria-valuemax={100} aria-valuenow={percent} aria-label={`${eyebrow} : avancement`}>
          <div className="h-2 overflow-hidden rounded-full bg-indigo-100 dark:bg-slate-800"><div className="lx-bar h-full rounded-full bg-indigo-500" style={{ width: `${percent}%` }} /></div>
        </div>
      )}
      {footer && <div className="mt-auto pt-3 text-xs font-semibold text-indigo-700 dark:text-indigo-300">{footer}</div>}
    </article>
  );
}

/**
 * "What do I do next": three concrete, close goals — the nearest badge or level, this week's challenge, and the next place in
 * the season. Each one names its reward; none of them mentions an error.
 */
export function NextObjectives({ personal, hub }: { personal: PersonalView; hub: EnabledHub }) {
  const action = personal.nextAction;
  const weekly = personal.challenges.find((c) => c.kind === 'WEEKLY');
  const gap = hub.me?.gapToNext ?? null;
  const podiumGap = hub.me?.gapToPodium ?? null;
  return (
    <section aria-labelledby="league-next" className="space-y-3">
      <h2 id="league-next" className="text-lg font-bold text-slate-950 dark:text-slate-100">Prochains objectifs</h2>
      <div className="grid gap-3 md:grid-cols-3">
        <Tile icon={<Flag size={13} aria-hidden />} eyebrow={action.kind === 'BADGE' ? 'Prochain badge' : action.kind === 'LEVEL' ? 'Prochain niveau' : 'Premier pas'} title={action.title} detail={action.detail} percent={action.kind === 'START' ? undefined : action.percent} footer={action.reward} />
        {weekly ? (
          <Tile
            icon={<Target size={13} aria-hidden />} eyebrow="Défi de la semaine" title={weekly.title} detail={weekly.description} percent={weekly.percent}
            footer={weekly.status === 'COMPLETED' ? <span className="inline-flex items-center gap-1 text-emerald-700 dark:text-emerald-400"><CheckCircle2 size={14} aria-hidden />Relevé, bravo</span> : `${weekly.progress} sur ${weekly.target} · +${weekly.xpReward} XP`}
          />
        ) : <Tile icon={<Target size={13} aria-hidden />} eyebrow="Défi de la semaine" title="Aucun défi actif" detail="Un nouveau défi hebdomadaire apparaîtra ici dès qu’il sera ouvert." />}
        <Tile
          icon={<Route size={13} aria-hidden />} eyebrow="Dans la saison"
          title={gap ? 'Prendre une place' : hub.me?.onPodium ? 'Garder le podium' : hub.me && hub.me.score > 0 ? 'Continuer sur votre lancée' : 'Marquer vos premiers points'}
          detail={gap ? gapText(gap.points, gap.toRank, gap.label) : hub.me?.onPodium ? 'Une action régulière d’ici la fin du mois consolide votre place.' : 'Une bonne action suffit à ouvrir votre saison.'}
          footer={podiumGap ? <span className="inline-flex items-center gap-1">Podium : {podiumGap.points} pts <ArrowRight size={12} aria-hidden /></span> : undefined}
        />
      </div>
    </section>
  );
}
