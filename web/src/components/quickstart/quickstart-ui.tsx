"use client";

import { AlertCircle, AlertTriangle, Check, CheckCircle2, Info, XCircle } from 'lucide-react';
import type { ReactNode } from 'react';
import { useT } from '../../lib/i18n';
import type { SetupState } from '../../lib/quickstart-status';

// The building blocks of the quick start, shared by its steps: buttons (one violet primary per area, like the rest of the administration),
// the step header (what, why, how much it matters), notices, and the state glyph used by the rail and the summary.

const focus = 'outline-none focus-visible:ring-2 focus-visible:ring-violet-500 focus-visible:ring-offset-2 dark:focus-visible:ring-offset-slate-900';
const base = `inline-flex min-h-11 items-center justify-center gap-2 rounded-xl px-4 text-sm font-semibold transition-colors motion-reduce:transition-none disabled:cursor-not-allowed disabled:opacity-50 ${focus}`;
export const btnPrimary = `${base} bg-violet-600 text-white hover:bg-violet-500 dark:bg-violet-600 dark:hover:bg-violet-500`;
export const btnSecondary = `${base} border border-slate-200 bg-white text-slate-800 hover:bg-slate-50 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-100 dark:hover:bg-slate-800`;
export const btnGhost = `${base} text-slate-600 hover:bg-slate-100 hover:text-slate-900 dark:text-slate-300 dark:hover:bg-slate-800 dark:hover:text-white`;
export const linkClass = `rounded font-semibold text-violet-700 underline underline-offset-4 decoration-violet-300 hover:decoration-violet-600 dark:text-violet-300 dark:decoration-violet-500/50 ${focus}`;

/** The enter motion of a step: a short rise, dropped for people who ask for less motion. */
export const rise = 'motion-safe:animate-[lx-rise_220ms_ease-out_both]';

export const EMAIL = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
export const message = (cause: unknown, fallback: string) => (cause instanceof Error && cause.message ? cause.message : fallback);

/** aria props tying an input to its message (the error replaces the hint while there is one). */
export const described = (id: string, error?: string | null, hint?: boolean) => ({ 'aria-invalid': Boolean(error), 'aria-describedby': error ? `${id}-error` : hint ? `${id}-hint` : undefined });

export type StepWeight = 'essential' | 'recommended';

/**
 * Head of a step: how much it matters (said in words), what it is, and why — in that order. The heading takes focus when the step opens,
 * so a screen reader announces where the person now is.
 */
export function StepHeader({ index, weight, title, children }: { index: number; weight: StepWeight; title: string; children: ReactNode }) {
  const t = useT();
  return (
    <header className="mb-8">
      <p className={`text-xs font-semibold uppercase tracking-[0.1em] ${weight === 'essential' ? 'text-violet-700 dark:text-violet-300' : 'text-slate-600 dark:text-slate-400'}`}>
        {weight === 'essential' ? t('Indispensable pour lancer une campagne') : t('Recommandé · facultatif')}
      </p>
      <h3 id={`quickstart-heading-${index}`} tabIndex={-1} className="mt-2 text-2xl font-semibold tracking-tight text-slate-950 outline-none dark:text-white">{title}</h3>
      <p className="mt-2 max-w-[34rem] text-[15px] leading-6 text-slate-600 dark:text-slate-400">{children}</p>
    </header>
  );
}

const tones = {
  emerald: 'border-emerald-200 bg-emerald-50 text-emerald-950 dark:border-emerald-500/30 dark:bg-emerald-500/10 dark:text-emerald-100',
  rose: 'border-rose-200 bg-rose-50 text-rose-950 dark:border-rose-500/30 dark:bg-rose-500/10 dark:text-rose-100',
  amber: 'border-amber-200 bg-amber-50 text-amber-950 dark:border-amber-500/30 dark:bg-amber-500/10 dark:text-amber-100',
  slate: 'border-slate-200 bg-slate-50 text-slate-800 dark:border-slate-700 dark:bg-slate-800/60 dark:text-slate-200',
  violet: 'border-violet-200 bg-violet-50/70 text-slate-900 dark:border-violet-500/30 dark:bg-violet-500/10 dark:text-slate-100',
} as const;
const toneIcon = { emerald: CheckCircle2, rose: XCircle, amber: AlertTriangle, slate: Info, violet: Info } as const;
const iconTone = { emerald: 'text-emerald-600 dark:text-emerald-400', rose: 'text-rose-600 dark:text-rose-400', amber: 'text-amber-600 dark:text-amber-400', slate: 'text-slate-500 dark:text-slate-400', violet: 'text-violet-600 dark:text-violet-300' } as const;

/** A message with a state that never relies on colour alone: an icon, a bold lead sentence, then the detail. */
export function Notice({ tone, title, children, role, icon, action }: { tone: keyof typeof tones; title?: string; children?: ReactNode; role?: 'status' | 'alert'; icon?: ReactNode; action?: ReactNode }) {
  const Icon = toneIcon[tone];
  return (
    <div role={role} className={`flex items-start gap-3 rounded-xl border px-4 py-3.5 text-sm leading-6 ${tones[tone]} ${rise}`}>
      <span className={`mt-0.5 shrink-0 ${iconTone[tone]}`}>{icon ?? <Icon size={18} aria-hidden />}</span>
      <div className="min-w-0 flex-1">
        {title && <p className="font-semibold">{title}</p>}
        {children && <div className={title ? 'mt-0.5 text-[13px] leading-5 opacity-90' : ''}>{children}</div>}
        {action && <div className="mt-2">{action}</div>}
      </div>
    </div>
  );
}

export function NoPermission({ children }: { children: ReactNode }) {
  const t = useT();
  return <Notice tone="slate">{children} {t('Un propriétaire de l’organisation peut s’en charger ou vous accorder ce droit.')}</Notice>;
}

export function ErrorLine({ id, children }: { id?: string; children: ReactNode }) {
  return <p id={id} role="alert" className="flex items-start gap-1.5 text-xs font-medium leading-5 text-rose-700 dark:text-rose-300"><AlertCircle size={14} aria-hidden className="mt-0.5 shrink-0" />{children}</p>;
}

const dot = 'flex shrink-0 items-center justify-center rounded-full';

/** A step's state as a shape and a mark (check, warning, number), so it reads without colour: done is filled, the one open is ringed. */
export function StateGlyph({ state, number, current, size = 28 }: { state: SetupState; number: number; current?: boolean; size?: number }) {
  const style = { width: size, height: size };
  if (state === 'done') return <span style={style} className={`${dot} bg-emerald-600 text-white`}><Check size={size * 0.52} strokeWidth={3} aria-hidden /></span>;
  if (state === 'warning') return <span style={style} className={`${dot} bg-amber-100 text-amber-800 ring-1 ring-amber-400 dark:bg-amber-500/15 dark:text-amber-300 dark:ring-amber-500/50`}><AlertTriangle size={size * 0.48} aria-hidden /></span>;
  return <span style={style} className={`${dot} text-xs font-semibold ${current ? 'bg-violet-600 text-white ring-4 ring-violet-600/15' : 'bg-white text-slate-600 ring-1 ring-slate-300 dark:bg-slate-900 dark:text-slate-300 dark:ring-slate-600'}`}>{number}</span>;
}

export const stateText: Record<SetupState, string> = { done: 'text-emerald-700 dark:text-emerald-400', warning: 'text-amber-800 dark:text-amber-300', todo: 'text-slate-600 dark:text-slate-400', unknown: 'text-slate-500 dark:text-slate-400' };

/** Small caps label above a group of fields or a list. */
export function GroupTitle({ number, children, aside }: { number?: number; children: ReactNode; aside?: ReactNode }) {
  return (
    <div className="mb-3 flex items-center gap-2.5">
      {number !== undefined && <span aria-hidden className="flex h-5 w-5 items-center justify-center rounded-full bg-slate-100 text-[11px] font-semibold text-slate-600 dark:bg-slate-800 dark:text-slate-300">{number}</span>}
      <h4 className="text-sm font-semibold text-slate-900 dark:text-slate-100">{children}</h4>
      {aside && <span className="ml-auto text-xs text-slate-500 dark:text-slate-400">{aside}</span>}
    </div>
  );
}
