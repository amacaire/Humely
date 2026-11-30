"use client";

import type { BadgeCard as Badge } from '../../lib/gamification-types';
import { BadgeMedal } from '../gamification/BadgeMedal';

/** The badges closest to the person — earned first, then the ones in progress — as a short strip; the whole catalogue has its own tab. */
export function BadgeStrip({ badges, onView }: { badges: Badge[]; onView?: (badge: Badge) => void }) {
  const shown = [...badges].sort((a, b) => Number(b.unlocked) - Number(a.unlocked) || (b.progress?.percent ?? 0) - (a.progress?.percent ?? 0)).slice(0, 6);
  const unlocked = badges.filter((b) => b.unlocked).length;
  return (
    <div className="rounded-2xl border border-slate-200 bg-white p-5 dark:border-slate-800 dark:bg-slate-900">
      <p className="text-xs text-slate-600 dark:text-slate-400">{unlocked} débloqué{unlocked > 1 ? 's' : ''} sur {badges.length}</p>
      <ul className="mt-3 grid grid-cols-3 gap-4 sm:grid-cols-6">
        {shown.map((b) => {
          const earned = b.tiers.filter((t) => t.earned);
          return (
            <li key={b.slug} className="flex flex-col items-center text-center">
              <button type="button" onClick={() => onView?.(b)} aria-label={`${b.name} : ${b.unlocked ? 'débloqué' : b.progress ? `${b.progress.value} sur ${b.progress.target}` : 'à débloquer'}`} className="rounded-xl p-1 outline-offset-2 focus-visible:outline-2 focus-visible:outline-violet-500">
                <BadgeMedal icon={b.icon} rarity={b.rarity} tier={earned.at(-1)?.tier ?? 'BASE'} locked={!b.unlocked} secret={b.secret} size="md" progress={b.progress?.percent} />
              </button>
              <span className={`mt-1.5 text-xs font-semibold leading-tight ${b.unlocked ? 'text-slate-900 dark:text-slate-100' : 'text-slate-600 dark:text-slate-400'}`}>{b.name}</span>
            </li>
          );
        })}
      </ul>
    </div>
  );
}
