"use client";

import { useMemo, useState } from 'react';
import type { BadgeCard as Badge, BadgeCatalog } from '../../lib/gamification-types';
import { TitleCard } from '../league/TitleCard';
import { SURFACE } from '../league/league-ui';
import { BadgeDetail } from './BadgeGrid';
import { RARITY_STYLE } from './BadgeIcon';
import { BadgeMedal } from './BadgeMedal';

const FILTERS = [{ id: 'all', label: 'Tous' }, { id: 'unlocked', label: 'Débloqués' }, { id: 'locked', label: 'À débloquer' }] as const;

/** A circular gauge: how many badges are earned out of the catalogue. */
function Ring({ value, total }: { value: number; total: number }) {
  const r = 34;
  const c = 2 * Math.PI * r;
  const pct = total > 0 ? value / total : 0;
  return (
    <span className="relative inline-flex h-24 w-24 shrink-0 items-center justify-center" role="img" aria-label={`${value} badges débloqués sur ${total}`}>
      <svg viewBox="0 0 80 80" className="absolute inset-0 -rotate-90" aria-hidden>
        <circle cx="40" cy="40" r={r} fill="none" strokeWidth="7" className="stroke-slate-100 dark:stroke-slate-800" />
        <circle cx="40" cy="40" r={r} fill="none" strokeWidth="7" strokeLinecap="round" strokeDasharray={`${pct * c} ${c}`} className="stroke-[#4F39F6] transition-[stroke-dasharray] duration-700 motion-reduce:transition-none dark:stroke-[#a5a0ff]" />
      </svg>
      <span className="text-center leading-none"><span className="block text-2xl font-bold tabular-nums text-slate-950 dark:text-slate-100">{value}</span><span className="text-[11px] text-slate-600 dark:text-slate-400">sur {total}</span></span>
    </span>
  );
}

function Tile({ badge, onOpen }: { badge: Badge; onOpen: (b: Badge) => void }) {
  const earned = badge.tiers.filter((t) => t.earned);
  const style = RARITY_STYLE[badge.rarity] ?? RARITY_STYLE.COMMON;
  return (
    <li>
      <button type="button" onClick={() => onOpen(badge)} className="group flex w-full flex-col items-center gap-2 rounded-2xl p-3 text-center outline-offset-2 transition-colors hover:bg-slate-50 focus-visible:outline-2 focus-visible:outline-violet-500 motion-reduce:transition-none dark:hover:bg-slate-800/60">
        <BadgeMedal icon={badge.icon} rarity={badge.rarity} tier={earned.at(-1)?.tier ?? 'BASE'} locked={!badge.unlocked} secret={badge.secret} size="md" progress={badge.progress?.percent} tiers={badge.tiers.length ? { earned: earned.length, total: badge.tiers.length } : null} className="transition-transform group-hover:scale-105 motion-reduce:transition-none" />
        <span className={`text-sm font-semibold leading-tight ${badge.unlocked ? 'text-slate-950 dark:text-slate-100' : 'text-slate-600 dark:text-slate-400'}`}>{badge.name}</span>
        {badge.unlocked
          ? <span className={`rounded-full px-2 py-0.5 text-[10px] font-bold uppercase tracking-wide ${style.bg} ${style.text}`}>{earned.at(-1)?.label || style.label}</span>
          : badge.progress ? <span className="text-[11px] font-medium tabular-nums text-slate-600 dark:text-slate-400">{badge.progress.value} sur {badge.progress.target}</span> : <span className="text-[11px] text-slate-600 dark:text-slate-400">{badge.secret ? 'Secret' : 'À découvrir'}</span>}
        <span className="sr-only">{badge.unlocked ? 'Débloqué' : 'Verrouillé'}</span>
      </button>
    </li>
  );
}

/**
 * The catalogue of rewards: what is earned, what is closest to being earned, then every badge by family. A badge is a medal of its own (shape by rarity, ring by tier);
 * the ones still to win are engraved silhouettes with their progress, and the secret ones stay « ? » until earned. The conditions and rewards are the server's.
 */
export function BadgeCatalogue({ data, onView }: { data: BadgeCatalog; onView?: (b: Badge) => void }) {
  const [filter, setFilter] = useState<(typeof FILTERS)[number]['id']>('all');
  const [open, setOpen] = useState<Badge | null>(null);
  const badges = data.badges;
  const unlocked = badges.filter((b) => b.unlocked);
  const next = useMemo(() => badges.filter((b) => !b.unlocked && !b.secret && (b.progress?.percent ?? 0) > 0).sort((a, b) => (b.progress?.percent ?? 0) - (a.progress?.percent ?? 0)).slice(0, 4), [badges]);
  const families = useMemo(() => {
    const map = new Map<string, { label: string; items: Badge[] }>();
    for (const b of badges) {
      if (filter === 'unlocked' && !b.unlocked) continue;
      if (filter === 'locked' && b.unlocked) continue;
      const entry = map.get(b.category) ?? { label: b.categoryLabel, items: [] };
      entry.items.push(b);
      map.set(b.category, entry);
    }
    return [...map.entries()];
  }, [badges, filter]);
  const view = (b: Badge) => { setOpen(b); onView?.(b); };

  return (
    <div className="space-y-8">
      <section aria-label="Votre collection" className={`${SURFACE} flex flex-wrap items-center gap-x-8 gap-y-4 p-6`}>
        <Ring value={unlocked.length} total={badges.length} />
        <div className="min-w-0 flex-1">
          <h2 className="text-xl font-bold tracking-tight text-slate-950 dark:text-slate-100">Badges et réussites</h2>
          <p className="mt-1 max-w-2xl text-sm leading-6 text-slate-700 dark:text-slate-300">Les badges récompensent la vigilance, la progression, la formation et la constance — jamais une erreur, et ils ne servent jamais à des fins disciplinaires. Ils rapportent des points d’expérience mais ne comptent pas dans le classement.</p>
        </div>
      </section>

      {data.title && <TitleCard holders={data.title.holders} minParticipants={data.title.minParticipants} minScore={data.title.minScore} />}

      {next.length > 0 && filter === 'all' && (
        <section aria-labelledby="badges-next">
          <h2 id="badges-next" className="mb-3 text-xl font-bold tracking-tight text-slate-950 dark:text-slate-100">Les plus proches</h2>
          <ul className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
            {next.map((b) => (
              <li key={b.slug}>
                <button type="button" onClick={() => view(b)} className={`${SURFACE} flex w-full items-center gap-4 p-4 text-left outline-offset-2 hover:border-violet-300 focus-visible:outline-2 focus-visible:outline-violet-500 dark:hover:border-violet-500`}>
                  <BadgeMedal icon={b.icon} rarity={b.rarity} locked size="md" progress={b.progress?.percent} />
                  <span className="min-w-0"><span className="block text-sm font-bold text-slate-950 dark:text-slate-100">{b.name}</span><span className="mt-0.5 block text-xs leading-5 text-slate-600 dark:text-slate-400">{b.hint}</span><span className="mt-1 block text-xs font-semibold tabular-nums text-violet-700 dark:text-violet-300">{b.progress?.value} sur {b.progress?.target}</span></span>
                </button>
              </li>
            ))}
          </ul>
        </section>
      )}

      <div className="flex flex-wrap items-center justify-between gap-3">
        <div role="group" aria-label="Filtrer les badges" className="flex gap-1 rounded-xl bg-slate-100 p-1 dark:bg-slate-800">
          {FILTERS.map((f) => (
            <button key={f.id} type="button" aria-pressed={filter === f.id} onClick={() => setFilter(f.id)} className={`min-h-9 rounded-lg px-3.5 text-xs font-semibold outline-offset-2 focus-visible:outline-2 focus-visible:outline-violet-500 ${filter === f.id ? 'bg-white text-slate-950 shadow-sm dark:bg-slate-900 dark:text-slate-100' : 'text-slate-700 hover:text-slate-950 dark:text-slate-300 dark:hover:text-slate-100'}`}>{f.label}</button>
          ))}
        </div>
        <p className="text-xs font-medium text-slate-600 dark:text-slate-400" aria-live="polite">{unlocked.length} débloqué{unlocked.length > 1 ? 's' : ''} sur {badges.length}</p>
      </div>

      {families.length === 0 ? (
        <p className="rounded-2xl border border-dashed border-slate-300 p-8 text-center text-sm text-slate-700 dark:border-slate-700 dark:text-slate-300">{filter === 'unlocked' ? 'Aucun badge pour l’instant : un premier signalement ou une première formation le débloquera.' : 'Tous les badges sont débloqués.'}</p>
      ) : families.map(([id, family]) => (
        <section key={id} aria-labelledby={`family-${id}`} className={`${SURFACE} p-5 sm:p-6`}>
          <div className="flex items-baseline justify-between gap-3">
            <h2 id={`family-${id}`} className="text-base font-bold text-slate-950 dark:text-slate-100">{family.label}</h2>
            <p className="text-xs tabular-nums text-slate-600 dark:text-slate-400">{family.items.filter((b) => b.unlocked).length} sur {family.items.length}</p>
          </div>
          <ul className="mt-3 grid grid-cols-2 gap-1 sm:grid-cols-3 lg:grid-cols-5">
            {family.items.map((b) => <Tile key={b.slug} badge={b} onOpen={view} />)}
          </ul>
        </section>
      ))}
      <BadgeDetail badge={open} onClose={() => setOpen(null)} />
    </div>
  );
}
