"use client";

import { ArrowUpRight, PartyPopper, Sparkles } from 'lucide-react';
import Link from 'next/link';
import type { Reward } from '../../lib/gamification-types';
import { BadgeMedal } from './BadgeMedal';

/** Immediate, calm feedback after a real action: what was earned, and where to see the progression. Rendered only when there IS a reward. */
export function RewardBanner({ reward, leagueHref }: { reward: Reward; leagueHref?: string }) {
  if (reward.xp <= 0 && reward.badges.length === 0 && !reward.levelUp) return null;
  return (
    <section aria-live="polite" aria-label="Récompense" className="lx-rise rounded-2xl border border-violet-200 bg-gradient-to-br from-violet-50 to-indigo-50 p-4">
      <div className="flex items-start gap-3">
        <span aria-hidden className="lx-pop flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-violet-600 text-white"><Sparkles size={18} /></span>
        <div className="min-w-0 flex-1">
          <p className="text-sm font-bold text-slate-900 dark:text-slate-100">+{reward.xp} XP{reward.awards[0] ? ` · ${reward.awards[0].label}` : ''}</p>
          <p className="text-xs text-slate-600 dark:text-slate-400">Niveau {reward.level.level} · {reward.level.name} — {reward.totalXp} XP au total</p>
          {reward.levelUp && <p className="mt-2 flex items-center gap-1.5 text-sm font-semibold text-violet-700"><PartyPopper size={15} aria-hidden />Nouveau niveau : {reward.levelUp.to.name} !</p>}
          {reward.badges.map((b) => <p key={`${b.slug}-${b.tier}`} className="lx-pop mt-2 flex items-center gap-3 rounded-xl bg-white/70 dark:bg-slate-900 p-2 text-sm font-semibold text-amber-800"><BadgeMedal icon={b.icon} rarity={b.rarity} tier={b.tier} size="sm" /><span>Badge débloqué : {b.name}<span className="block text-xs font-medium text-slate-500 dark:text-slate-400">+{b.xpReward} XP</span></span></p>)}
          {reward.challenges.map((c) => <p key={c.slug} className="mt-1.5 text-sm font-semibold text-emerald-700">Défi relevé : {c.title} (+{c.xpReward} XP)</p>)}
        </div>
      </div>
      {leagueHref && <Link href={leagueHref} className="mt-3 inline-flex min-h-9 items-center gap-1 text-xs font-semibold text-violet-700 hover:underline">Voir ma progression<ArrowUpRight size={13} aria-hidden /></Link>}
    </section>
  );
}
