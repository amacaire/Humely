"use client";

import { SUPPORT_META, type SupportNeed } from '../../../lib/risk';

/**
 * One colour per need of support, the same everywhere on the page (the bar, the shortcuts, the rows, the sheet). Violet is the vocabulary of accompaniment — never red:
 * a need of support is not a fault. The people who are NOT measured are grey and hatched, so they can never be read as « fine » or as « at risk ».
 */
export const NEED_FILL: Record<SupportNeed, string> = {
  PRIORITY: 'bg-violet-600 dark:bg-violet-400',
  ADVISED: 'bg-sky-500 dark:bg-sky-400',
  FOLLOW: 'bg-slate-400 dark:bg-slate-500',
  ON_TRACK: 'bg-emerald-500 dark:bg-emerald-400',
  NOT_MEASURED: 'bg-transparent',
};

export const HATCH = { backgroundImage: 'repeating-linear-gradient(135deg, rgb(148 163 184 / 0.75) 0 2px, transparent 2px 5px)' } as const;

/** A small round mark + the full label in words (the colour never carries the meaning alone). */
export function NeedLabel({ need, size = 'md' }: { need: SupportNeed; size?: 'sm' | 'md' }) {
  return (
    <span className={`inline-flex items-center gap-2 ${size === 'sm' ? 'text-xs' : 'text-[13px]'} font-semibold ${need === 'NOT_MEASURED' ? 'text-slate-600 dark:text-slate-400' : 'text-slate-900 dark:text-slate-100'}`}>
      <NeedDot need={need} />
      {SUPPORT_META[need].label}
    </span>
  );
}

export function NeedDot({ need, size = 10 }: { need: SupportNeed; size?: number }) {
  return <span aria-hidden className={`inline-block shrink-0 rounded-full ${NEED_FILL[need]} ${need === 'NOT_MEASURED' ? 'border border-dashed border-slate-400' : ''}`} style={{ width: size, height: size, ...(need === 'NOT_MEASURED' ? HATCH : {}) }} />;
}
