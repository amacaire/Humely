'use client';

import { Minus, Plus } from 'lucide-react';
import type { ComponentType, ReactNode } from 'react';
import { useT } from '../../lib/i18n';
import { Reveal } from '../ui/Reveal';
import { focusRing } from '../ui/button-styles';

/** A switch that says its position in words, not only in colour. */
export function Switch({ checked, onChange, disabled, labelledBy, describedBy }: { checked: boolean; onChange: (next: boolean) => void; disabled?: boolean; labelledBy: string; describedBy?: string }) {
  const t = useT();
  return (
    <span className="flex shrink-0 items-center gap-2.5">
      <span aria-hidden className={`text-xs font-semibold ${checked ? 'text-violet-700 dark:text-violet-300' : 'text-slate-600 dark:text-slate-400'}`}>{checked ? t('Activé') : t('Désactivé')}</span>
      <button
        type="button"
        role="switch"
        aria-checked={checked}
        aria-labelledby={labelledBy}
        aria-describedby={describedBy}
        disabled={disabled}
        onClick={() => onChange(!checked)}
        className={`relative inline-flex h-7 w-12 shrink-0 items-center rounded-full ${focusRing} focus-visible:ring-offset-2 transition-colors disabled:cursor-not-allowed disabled:opacity-50 motion-reduce:transition-none dark:focus-visible:ring-offset-slate-900 ${checked ? 'bg-violet-600 dark:bg-violet-500' : 'bg-slate-400 dark:bg-slate-600'}`}
      >
        <span aria-hidden className={`inline-block h-5 w-5 rounded-full bg-white shadow transition-transform motion-reduce:transition-none ${checked ? 'translate-x-[26px]' : 'translate-x-[4px]'}`} />
      </button>
    </span>
  );
}

/**
 * One rule of the page: an icon, what it is, its switch, and — only while it is on — the controls that set its value, opening in place. Under it, one sentence that says
 * what the rule does in the state it is in, so the consequence is always read, never guessed.
 */
export function RuleRow({ id, icon: Icon, title, description, checked, onChange, disabled, consequence, children }: {
  id: string;
  icon: ComponentType<{ size?: number; 'aria-hidden'?: boolean | 'true' }>;
  title: string;
  description: ReactNode;
  checked: boolean;
  onChange: (next: boolean) => void;
  disabled?: boolean;
  consequence: string;
  children?: ReactNode;
}) {
  const labelId = `${id}-label`;
  return (
    <div id={id} className="scroll-mt-28 px-5 py-6 sm:px-6">
      <div className="flex items-start gap-4">
        <span aria-hidden className={`mt-0.5 flex h-10 w-10 shrink-0 items-center justify-center rounded-xl transition-colors motion-reduce:transition-none ${checked ? 'bg-violet-50 text-violet-700 dark:bg-violet-500/15 dark:text-violet-300' : 'bg-slate-100 text-slate-500 dark:bg-slate-800 dark:text-slate-400'}`}><Icon size={20} aria-hidden /></span>
        <div className="min-w-0 flex-1">
          <div className="flex flex-wrap items-center justify-between gap-x-4 gap-y-2">
            <h3 id={labelId} className="text-[15px] font-semibold text-slate-950 dark:text-slate-100">{title}</h3>
            <Switch checked={checked} onChange={onChange} disabled={disabled} labelledBy={labelId} describedBy={`${id}-help`} />
          </div>
          <div id={`${id}-help`} className="mt-1 max-w-2xl text-sm leading-6 text-slate-600 dark:text-slate-400">{description}</div>
          {children && (
            <Reveal open={checked}>
              <div className="pt-5">{children}</div>
            </Reveal>
          )}
          <p aria-live="polite" className="mt-4 max-w-2xl border-l-2 border-violet-200 pl-3.5 text-[13px] leading-5 text-slate-700 dark:border-violet-500/40 dark:text-slate-300">{consequence}</p>
        </div>
      </div>
    </div>
  );
}

/** A number with − and + buttons and its unit: quick to nudge, free to type. The value is clamped on every change, as the server clamps it. */
export function NumberStepper({ id, label, value, min, max, unit, onChange, disabled }: { id: string; label: string; value: number; min: number; max: number; unit: string; onChange: (next: number) => void; disabled?: boolean }) {
  const t = useT();
  const step = (delta: number) => onChange(Math.min(max, Math.max(min, value + delta)));
  const button = `flex h-10 w-10 items-center justify-center text-slate-700 hover:bg-slate-50 disabled:cursor-not-allowed disabled:opacity-40 dark:text-slate-200 dark:hover:bg-slate-800 ${focusRing} focus-visible:ring-inset`;
  return (
    <div>
      <label htmlFor={id} className="mb-1.5 block text-[13px] font-medium text-slate-700 dark:text-slate-200">{label}</label>
      <div className="inline-flex items-center gap-3">
        <div className="inline-flex items-stretch overflow-hidden rounded-xl border border-slate-200 bg-white focus-within:border-violet-400 focus-within:ring-4 focus-within:ring-violet-500/10 dark:border-slate-700 dark:bg-slate-950">
          <button type="button" onClick={() => step(-1)} disabled={disabled || value <= min} aria-label={t('Diminuer : {label}', { label })} className={button}><Minus size={16} aria-hidden /></button>
          <input
            id={id}
            type="number"
            inputMode="numeric"
            min={min}
            max={max}
            value={value}
            disabled={disabled}
            onChange={(e) => { const n = Number(e.target.value); if (Number.isFinite(n) && e.target.value !== '') onChange(Math.min(max, Math.max(min, Math.round(n)))); }}
            className="h-10 w-16 border-x border-slate-200 bg-transparent text-center text-base font-semibold tabular-nums text-slate-950 outline-none [appearance:textfield] disabled:text-slate-500 sm:text-sm dark:border-slate-700 dark:text-slate-100 [&::-webkit-inner-spin-button]:appearance-none [&::-webkit-outer-spin-button]:appearance-none"
          />
          <button type="button" onClick={() => step(1)} disabled={disabled || value >= max} aria-label={t('Augmenter : {label}', { label })} className={button}><Plus size={16} aria-hidden /></button>
        </div>
        <span className="text-sm font-medium text-slate-700 dark:text-slate-300">{unit}</span>
      </div>
    </div>
  );
}

/** A choice among a few (a recommended value, a duration): outlined, filled and ringed when chosen — the selection is a border and a tint, not colour alone. */
export const choiceChip = (active: boolean) => `inline-flex min-h-9 items-center justify-center gap-1.5 rounded-lg border px-3 text-sm font-medium tabular-nums transition-colors motion-reduce:transition-none ${focusRing} ${active ? 'border-violet-500 bg-violet-50 text-violet-900 dark:bg-violet-500/15 dark:text-violet-100' : 'border-slate-200 bg-white text-slate-700 hover:border-slate-300 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-200'}`;
