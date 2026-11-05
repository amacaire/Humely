"use client";

import { useMemo, useState } from 'react';
import type { BadgeCard as Badge } from '../../lib/gamification-types';
import { Modal } from '../ui/Modal';
import { RARITY_STYLE } from './BadgeIcon';
import { BadgeMedal } from './BadgeMedal';

const FILTERS = [
  { id: 'all', label: 'Tous' },
  { id: 'unlocked', label: 'Débloqués' },
  { id: 'locked', label: 'À débloquer' },
] as const;

const dateFmt = new Intl.DateTimeFormat('fr-FR', { day: 'numeric', month: 'long', year: 'numeric' });

export function BadgeCard({ badge, onOpen }: { badge: Badge; onOpen: (badge: Badge) => void }) {
  const style = RARITY_STYLE[badge.rarity] ?? RARITY_STYLE.COMMON;
  const earned = badge.tiers.filter((t) => t.earned);
  const topTier = earned.at(-1)?.tier;
  return (
    <button type="button" onClick={() => onOpen(badge)} className={`group relative flex min-h-[176px] w-full flex-col items-center gap-2 overflow-hidden rounded-2xl border p-4 text-center outline-offset-2 transition focus-visible:outline-2 focus-visible:outline-violet-500 ${badge.unlocked ? 'border-slate-200 dark:border-slate-800 bg-gradient-to-b from-white to-slate-50 shadow-sm hover:-translate-y-0.5 hover:shadow-lg motion-reduce:hover:translate-y-0' : 'border-dashed border-slate-200 dark:border-slate-800 bg-slate-50/70 dark:bg-slate-800 hover:bg-slate-50 dark:hover:bg-slate-800'}`}>
      {badge.unlocked && badge.rarity === 'LEGENDARY' && <span aria-hidden className="pointer-events-none absolute inset-x-0 top-0 h-1 bg-gradient-to-r from-amber-300 via-orange-400 to-amber-300" />}
      <BadgeMedal icon={badge.icon} rarity={badge.rarity} tier={topTier ?? 'BASE'} locked={!badge.unlocked} secret={badge.secret} size="md" progress={badge.progress?.percent} tiers={badge.tiers.length ? { earned: earned.length, total: badge.tiers.length } : null} className="transition group-hover:scale-105 motion-reduce:group-hover:scale-100" />
      <span className={`text-sm font-semibold leading-tight ${badge.unlocked ? 'text-slate-900 dark:text-slate-100' : 'text-slate-500 dark:text-slate-400'}`}>{badge.name}</span>
      {badge.unlocked ? (
        <span className={`rounded-full px-2 py-0.5 text-[10px] font-bold uppercase tracking-wide ${style.bg} ${style.text}`}>{earned.at(-1)?.label || style.label}</span>
      ) : badge.progress ? (
        <span className="text-[11px] font-medium text-slate-400 dark:text-slate-500">{badge.progress.value}/{badge.progress.target}</span>
      ) : <span className="text-[11px] text-slate-400 dark:text-slate-500">À découvrir</span>}
      <span className="sr-only">{badge.unlocked ? 'Débloqué' : 'Verrouillé'}</span>
    </button>
  );
}

export function BadgeDetail({ badge, onClose }: { badge: Badge | null; onClose: () => void }) {
  if (!badge) return null;
  const style = RARITY_STYLE[badge.rarity] ?? RARITY_STYLE.COMMON;
  return (
    <Modal open onClose={onClose} title={badge.name} description={`${badge.categoryLabel} · ${style.label}`} width="sm">
      <div className="flex flex-col items-center gap-4 text-center">
        <span className="lx-pop"><BadgeMedal icon={badge.icon} rarity={badge.rarity} tier={badge.tiers.filter((t) => t.earned).at(-1)?.tier ?? 'BASE'} locked={!badge.unlocked} secret={badge.secret} size="lg" progress={badge.progress?.percent} tiers={badge.tiers.length ? { earned: badge.tiers.filter((t) => t.earned).length, total: badge.tiers.length } : null} /></span>
        <p className="text-sm leading-6 text-slate-700 dark:text-slate-300">{badge.description}</p>
        {badge.hint && <p className="rounded-xl bg-slate-50 dark:bg-slate-800 px-4 py-3 text-sm text-slate-700 dark:text-slate-300"><span className="font-semibold">Comment l’obtenir : </span>{badge.hint}</p>}
        {badge.tiers.length > 0 && (
          <ul className="flex flex-wrap justify-center gap-2 text-xs">
            {badge.tiers.map((t) => <li key={t.tier} className={`rounded-full px-3 py-1 font-semibold ${t.earned ? 'bg-emerald-50 text-emerald-700' : 'bg-slate-100 dark:bg-slate-800 text-slate-500 dark:text-slate-400'}`}>{t.label} · {t.threshold}{t.earned ? ' ✓' : ''}</li>)}
          </ul>
        )}
        {badge.unlocked && badge.unlockedAt && <p className="text-xs text-slate-500 dark:text-slate-400">Débloqué le {dateFmt.format(new Date(badge.unlockedAt))} · +{badge.xpReward} XP</p>}
        {!badge.unlocked && badge.progress && <p className="text-xs text-slate-500 dark:text-slate-400">Votre progression : {badge.progress.value} sur {badge.progress.target}</p>}
        {typeof badge.unlockRate === 'number' && <p className="text-xs text-slate-400 dark:text-slate-500">Débloqué par {badge.unlockRate} % des collaborateurs.</p>}
      </div>
    </Modal>
  );
}

/** `initialCount`: on a long page, show the badges closest to the person first (unlocked, then in progress) and fold the rest behind a button. */
export function BadgeGrid({ badges, onView, initialCount }: { badges: Badge[]; onView?: (badge: Badge) => void; initialCount?: number }) {
  const [expanded, setExpanded] = useState(false);
  const [filter, setFilter] = useState<(typeof FILTERS)[number]['id']>('all');
  const [category, setCategory] = useState('all');
  const [open, setOpen] = useState<Badge | null>(null);
  const categories = useMemo(() => Array.from(new Map(badges.map((b) => [b.category, b.categoryLabel])).entries()), [badges]);
  const filtered = badges.filter((b) => (filter === 'all' || (filter === 'unlocked' ? b.unlocked : !b.unlocked)) && (category === 'all' || b.category === category));
  const folded = initialCount !== undefined && !expanded && filter === 'all' && category === 'all' && filtered.length > initialCount;
  const visible = folded ? [...filtered].sort((a, b) => Number(b.unlocked) - Number(a.unlocked) || (b.progress?.percent ?? 0) - (a.progress?.percent ?? 0)).slice(0, initialCount) : filtered;
  const unlocked = badges.filter((b) => b.unlocked).length;

  return (
    <div>
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div role="group" aria-label="Filtrer les badges" className="flex gap-1 rounded-xl bg-slate-100 dark:bg-slate-800 p-1">
          {FILTERS.map((f) => (
            <button key={f.id} type="button" aria-pressed={filter === f.id} onClick={() => setFilter(f.id)} className={`min-h-9 rounded-lg px-3 text-xs font-semibold outline-offset-2 focus-visible:outline-2 focus-visible:outline-violet-500 ${filter === f.id ? 'bg-white dark:bg-slate-900 text-slate-900 dark:text-slate-100 shadow-sm' : 'text-slate-500 dark:text-slate-400 hover:text-slate-800 dark:hover:text-slate-200'}`}>{f.label}</button>
          ))}
        </div>
        <p className="text-xs font-medium text-slate-500 dark:text-slate-400" aria-live="polite">{unlocked} débloqué{unlocked > 1 ? 's' : ''} sur {badges.length}</p>
      </div>
      <div role="group" aria-label="Filtrer par famille" className="mt-3 flex flex-wrap gap-2">
        <button type="button" aria-pressed={category === 'all'} onClick={() => setCategory('all')} className={`min-h-8 rounded-full border px-3 text-xs font-medium ${category === 'all' ? 'border-violet-400 bg-violet-50 text-violet-700' : 'border-slate-200 dark:border-slate-800 text-slate-600 dark:text-slate-400 hover:bg-slate-50 dark:hover:bg-slate-800'}`}>Toutes les familles</button>
        {categories.map(([id, label]) => <button key={id} type="button" aria-pressed={category === id} onClick={() => setCategory(id)} className={`min-h-8 rounded-full border px-3 text-xs font-medium ${category === id ? 'border-violet-400 bg-violet-50 text-violet-700' : 'border-slate-200 dark:border-slate-800 text-slate-600 dark:text-slate-400 hover:bg-slate-50 dark:hover:bg-slate-800'}`}>{label}</button>)}
      </div>
      {visible.length === 0 ? (
        <p className="mt-6 rounded-2xl border border-dashed border-slate-200 dark:border-slate-800 p-8 text-center text-sm text-slate-500 dark:text-slate-400">
          {filter === 'unlocked' ? 'Aucun badge pour l’instant : votre premier signalement ou votre première formation le débloquera.' : 'Rien à afficher pour ce filtre.'}
        </p>
      ) : (
        <ul className="mt-4 grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-4">
          {visible.map((b) => <li key={b.slug}><BadgeCard badge={b} onOpen={(badge) => { setOpen(badge); onView?.(badge); }} /></li>)}
        </ul>
      )}
      {folded && <button type="button" onClick={() => setExpanded(true)} className="mt-4 min-h-10 w-full rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 text-sm font-semibold text-slate-700 dark:text-slate-300 outline-offset-2 hover:bg-slate-50 dark:hover:bg-slate-800 focus-visible:outline-2 focus-visible:outline-violet-500">Afficher les {filtered.length - visible.length} autres badges</button>}
      <BadgeDetail badge={open} onClose={() => setOpen(null)} />
    </div>
  );
}
