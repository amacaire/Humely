"use client";

import { useId } from 'react';

/** The exact name of the title, used everywhere it is shown. */
export const CYBER_MONTH_TITLE = 'Employé Cyber du Mois';

const SIZES = { xs: 26, sm: 40, md: 64, lg: 104 } as const;

/**
 * The "Employé Cyber du Mois" crest. Identity: a SHIELD (cybersecurity) crowned by a STAR (the one of the month) and held by a
 * LAUREL (recognition) — midnight-indigo face, gold rim. Gold is reserved for this title: no badge of the catalogue uses it as its
 * main colour, so it is recognised at a glance, in a 26px table cell as well as at 104px. Pure SVG; a single sheen when it appears.
 */
export function CyberMonthMedal({ size = 'md', count, decorative = false, className }: { size?: keyof typeof SIZES; count?: number; decorative?: boolean; className?: string }) {
  const id = useId().replace(/:/g, '');
  const px = SIZES[size];
  const SHIELD = 'M50 4 L90 18 V54 C90 80 72 98 50 108 C28 98 10 80 10 54 V18 Z';
  const FACE = 'M50 12 L82 23.5 V53 C82 74 68 89 50 98 C32 89 18 74 18 53 V23.5 Z';
  return (
    <span className={`relative inline-flex shrink-0 ${className ?? ''}`} {...(decorative ? { 'aria-hidden': true } : { role: 'img', 'aria-label': count && count > 1 ? `${CYBER_MONTH_TITLE}, ${count} fois` : CYBER_MONTH_TITLE })}>
      <svg width={px} height={Math.round(px * 1.1)} viewBox="0 0 100 110" aria-hidden focusable="false" className="drop-shadow-[0_2px_4px_rgba(120,53,15,0.28)]">
        <defs>
          <linearGradient id={`${id}-rim`} x1="0" y1="0" x2="1" y2="1"><stop offset="0" stopColor="#fef3c7" /><stop offset="0.45" stopColor="#f59e0b" /><stop offset="1" stopColor="#b45309" /></linearGradient>
          <linearGradient id={`${id}-face`} x1="0" y1="0" x2="0.6" y2="1"><stop offset="0" stopColor="#4338ca" /><stop offset="0.55" stopColor="#312e81" /><stop offset="1" stopColor="#1e1b4b" /></linearGradient>
          <linearGradient id={`${id}-star`} x1="0" y1="0" x2="0" y2="1"><stop offset="0" stopColor="#fffbeb" /><stop offset="1" stopColor="#fbbf24" /></linearGradient>
          <clipPath id={`${id}-clip`}><path d={FACE} /></clipPath>
        </defs>
        <path d={SHIELD} fill={`url(#${id}-rim)`} />
        <path d={FACE} fill={`url(#${id}-face)`} />
        <path d="M18 23.5 L50 12 L82 23.5 V34 C66 30 34 30 18 34 Z" fill="#ffffff" opacity="0.07" />
        {/* laurel: two branches meeting under the star */}
        <g fill="none" stroke="#fbbf24" strokeWidth="3" strokeLinecap="round">
          <path d="M31 58 C31 74 39 84 50 89" />
          <path d="M69 58 C69 74 61 84 50 89" />
        </g>
        <g fill="#fbbf24" opacity="0.95">
          <ellipse cx="29" cy="63" rx="3.2" ry="5.2" transform="rotate(-24 29 63)" /><ellipse cx="32" cy="74" rx="3.2" ry="5.2" transform="rotate(-42 32 74)" />
          <ellipse cx="71" cy="63" rx="3.2" ry="5.2" transform="rotate(24 71 63)" /><ellipse cx="68" cy="74" rx="3.2" ry="5.2" transform="rotate(42 68 74)" />
        </g>
        {/* the star of the month */}
        <path d="M50 26 L55.6 40.2 L70.8 41 L59 50.6 L62.9 65.3 L50 57.2 L37.1 65.3 L41 50.6 L29.2 41 L44.4 40.2 Z" fill={`url(#${id}-star)`} stroke="#b45309" strokeWidth="1" strokeLinejoin="round" />
        <g clipPath={`url(#${id}-clip)`}><rect className="lx-sheen-once" x="-40" y="0" width="26" height="110" fill="#fff" opacity="0" /></g>
      </svg>
      {typeof count === 'number' && count > 1 && <span aria-hidden className="absolute -bottom-1 -right-1.5 flex h-5 min-w-5 items-center justify-center rounded-full bg-slate-950 px-1 text-[10px] font-bold tabular-nums text-amber-200 ring-2 ring-white">×{count}</span>}
    </span>
  );
}
