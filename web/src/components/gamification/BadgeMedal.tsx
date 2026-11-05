"use client";

import { Lock } from 'lucide-react';
import { useId } from 'react';
import { BadgeIcon } from './BadgeIcon';

type Rarity = 'COMMON' | 'UNCOMMON' | 'RARE' | 'LEGENDARY' | string;
type Tier = 'BASE' | 'BRONZE' | 'ARGENT' | 'OR' | 'PLATINE' | string;

// Face gradient (light → deep), glow colour and icon colour per rarity.
const RARITY: Record<string, { from: string; to: string; ring: [string, string]; glow: string; icon: string }> = {
  COMMON: { from: '#64748b', to: '#334155', ring: ['#e2e8f0', '#94a3b8'], glow: '#94a3b8', icon: '#f8fafc' },
  UNCOMMON: { from: '#34d399', to: '#047857', ring: ['#a7f3d0', '#10b981'], glow: '#34d399', icon: '#ecfdf5' },
  RARE: { from: '#818cf8', to: '#4c1d95', ring: ['#c4b5fd', '#7c3aed'], glow: '#8b5cf6', icon: '#f5f3ff' },
  LEGENDARY: { from: '#fbbf24', to: '#b45309', ring: ['#fef3c7', '#f59e0b'], glow: '#fbbf24', icon: '#fffbeb' },
};
// Metals for the tier ring of tiered badges (Bronze → Platine).
const TIER_RING: Record<string, [string, string]> = {
  BRONZE: ['#f0b98a', '#a0522d'],
  ARGENT: ['#f8fafc', '#94a3b8'],
  OR: ['#fde68a', '#d97706'],
  PLATINE: ['#e0f2fe', '#38bdf8'],
};
const OUTER = '50,3 91,26.5 91,73.5 50,97 9,73.5 9,26.5';
const INNER = '50,13 82,31.5 82,68.5 50,87 18,68.5 18,31.5';
const SIZES = { xs: 28, sm: 44, md: 72, lg: 112 } as const;

type Props = {
  icon: string;
  rarity?: Rarity;
  tier?: Tier;
  /** Locked = an engraved silhouette (never just a padlock). Secret = a "?" to be discovered. */
  locked?: boolean;
  secret?: boolean;
  size?: keyof typeof SIZES;
  /** 0–100: draws the progress ring around a locked badge. */
  progress?: number | null;
  /** Number of tiers earned / available, drawn as pips under the medal. */
  tiers?: { earned: number; total: number } | null;
  className?: string;
};

/** A real medal: metallic hexagon, rarity-coloured face, tier ring, glow and (for the rarest) a slow shine. Pure SVG + CSS. */
export function BadgeMedal({ icon, rarity = 'COMMON', tier = 'BASE', locked = false, secret = false, size = 'md', progress, tiers, className }: Props) {
  const id = useId().replace(/:/g, '');
  const px = SIZES[size];
  const r = RARITY[rarity] ?? RARITY.COMMON;
  const ring = tier !== 'BASE' && TIER_RING[tier] ? TIER_RING[tier] : r.ring;
  const legendary = rarity === 'LEGENDARY' && !locked;
  const dash = 268; // ≈ perimeter of the outer hexagon in viewBox units
  const pct = Math.max(0, Math.min(100, progress ?? 0));

  return (
    <span className={`relative inline-flex shrink-0 flex-col items-center ${className ?? ''}`} style={{ width: px }}>
      <span className="relative block" style={{ width: px, height: px, filter: locked ? undefined : `drop-shadow(0 ${Math.max(2, px / 16)}px ${Math.max(4, px / 8)}px ${r.glow}66)` }}>
        <svg viewBox="0 0 100 100" width={px} height={px} aria-hidden focusable="false" className={legendary ? 'lx-medal-float' : undefined}>
          <defs>
            <linearGradient id={`${id}-ring`} x1="0" y1="0" x2="1" y2="1"><stop offset="0" stopColor={locked ? '#e2e8f0' : ring[0]} /><stop offset="1" stopColor={locked ? '#cbd5e1' : ring[1]} /></linearGradient>
            <linearGradient id={`${id}-face`} x1="0" y1="0" x2="0.6" y2="1"><stop offset="0" stopColor={locked ? '#f1f5f9' : r.from} /><stop offset="1" stopColor={locked ? '#e2e8f0' : r.to} /></linearGradient>
            <linearGradient id={`${id}-shine`} x1="0" y1="0" x2="1" y2="1"><stop offset="0" stopColor="#fff" stopOpacity="0.55" /><stop offset="0.45" stopColor="#fff" stopOpacity="0" /></linearGradient>
            <clipPath id={`${id}-clip`}><polygon points={INNER} /></clipPath>
          </defs>
          <polygon points={OUTER} fill={`url(#${id}-ring)`} strokeLinejoin="round" stroke={locked ? '#cbd5e1' : ring[1]} strokeWidth="1.5" strokeDasharray={locked ? '4 3' : undefined} />
          {locked && pct > 0 && <polygon points={OUTER} fill="none" stroke="#8b5cf6" strokeWidth="4" strokeLinecap="round" strokeLinejoin="round" pathLength={dash} strokeDasharray={`${(pct / 100) * dash} ${dash}`} />}
          <polygon points={INNER} fill={`url(#${id}-face)`} />
          {!locked && (
            <>
              <polygon points={INNER} fill={`url(#${id}-shine)`} />
              <polygon points="50,19 76,34 76,66 50,81 24,66 24,34" fill="none" stroke="#fff" strokeOpacity="0.28" strokeWidth="1" />
              {legendary && <g clipPath={`url(#${id}-clip)`}><rect className="lx-medal-shine" x="-40" y="0" width="30" height="100" fill="#fff" opacity="0.4" transform="skewX(-20)" /></g>}
            </>
          )}
        </svg>
        <span className="absolute inset-0 flex items-center justify-center" style={{ color: locked ? '#94a3b8' : r.icon, opacity: locked ? 0.55 : 1 }}>
          {secret && locked ? <span className="font-bold" style={{ fontSize: px * 0.42 }} aria-hidden>?</span> : <BadgeIcon name={icon} size={Math.round(px * 0.4)} />}
        </span>
        {locked && !secret && size !== 'xs' && <span aria-hidden className="absolute -bottom-0.5 -right-0.5 flex items-center justify-center rounded-full bg-white dark:bg-slate-900 text-slate-400 dark:text-slate-500 shadow ring-1 ring-slate-200 dark:ring-slate-700" style={{ width: px * 0.28, height: px * 0.28 }}><Lock size={Math.round(px * 0.15)} /></span>}
      </span>
      {tiers && tiers.total > 1 && (
        <span className="mt-1 flex gap-0.5" aria-hidden>
          {Array.from({ length: tiers.total }, (_, i) => <span key={i} className={`h-1.5 w-1.5 rounded-full ${i < tiers.earned ? 'bg-amber-400' : 'bg-slate-200 dark:bg-slate-700'}`} />)}
        </span>
      )}
    </span>
  );
}
