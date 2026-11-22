"use client";

import { ChevronDown } from 'lucide-react';
import { createContext, useContext, useId, useState, type ReactNode } from 'react';

// The Studio's form controls. One look for every property: a small label above, a control below, no chrome of its own — the
// panel decides the rhythm. Everything is keyboard-operable and labelled for assistive technology.

const field = 'h-9 w-full rounded-lg border border-slate-200 bg-white px-2.5 text-[13px] text-slate-900 outline-none transition focus:border-violet-400 focus:ring-2 focus:ring-violet-400/25 disabled:opacity-50 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-100';
export const fieldClass = field;
const label = 'mb-1 block text-[11px] font-semibold text-slate-500 dark:text-slate-400';

/** Which of a block's tabs is showing: a Section belonging to another tab renders nothing. `null` (no provider) shows every Section — the page-wide settings have no tabs. */
export type PanelGroup = 'content' | 'style' | 'layout';
export const PanelTabContext = createContext<PanelGroup | null>(null);
const SECTION_GROUP: Record<string, PanelGroup> = {
  Texte: 'style', Typographie: 'style', Apparence: 'style', Style: 'style', Dimensions: 'style', Ligne: 'style', Espacement: 'style', 'Style d’une colonne': 'style',
  'Espacement et fond': 'layout', Avancé: 'layout',
};
/** Everything not named above — what the block says or links to — is its content. */
export const groupOfSection = (title: string): PanelGroup => SECTION_GROUP[title] ?? 'content';

/** A collapsible group of properties. Essentials sit in open sections; the rarely-needed ones in a closed "Avancé". */
export function Section({ title, defaultOpen = true, count, open: controlledOpen, onOpenChange, children }: { title: string; defaultOpen?: boolean; count?: number; /** Controlled mode: the caller owns the open state (e.g. to open a section by itself when it has something to say). */ open?: boolean; onOpenChange?: (open: boolean) => void; children: ReactNode }) {
  const [innerOpen, setInnerOpen] = useState(defaultOpen);
  const open = controlledOpen ?? innerOpen;
  const setOpen = (next: boolean) => { setInnerOpen(next); onOpenChange?.(next); };
  const id = useId();
  const active = useContext(PanelTabContext);
  if (active !== null && groupOfSection(title) !== active) return null;
  return (
    <section className="border-b border-slate-100 dark:border-slate-800">
      <h3>
        <button type="button" onClick={() => setOpen(!open)} aria-expanded={open} aria-controls={id} className="flex w-full items-center justify-between gap-2 px-4 py-3 text-left text-xs font-bold text-slate-800 outline-none hover:bg-slate-50 focus-visible:bg-slate-50 dark:text-slate-200 dark:hover:bg-slate-800/60">
          <span>{title}{count ? <span className="ml-1.5 rounded-full bg-violet-100 px-1.5 py-0.5 text-[10px] font-semibold text-violet-700 dark:bg-violet-500/20 dark:text-violet-300">{count}</span> : null}</span>
          <ChevronDown size={14} aria-hidden className={`shrink-0 text-slate-400 transition-transform ${open ? '' : '-rotate-90'}`} />
        </button>
      </h3>
      {open && <div id={id} className="space-y-3.5 px-4 pb-4">{children}</div>}
    </section>
  );
}

export function Field({ label: text, hint, error, htmlFor, children }: { label: string; hint?: string; error?: string | null; htmlFor?: string; children: ReactNode }) {
  return (
    <div>
      <label htmlFor={htmlFor} className={label}>{text}</label>
      {children}
      {error ? <p role="alert" className="mt-1 text-[11px] font-medium text-rose-600 dark:text-rose-400">{error}</p> : hint ? <p className="mt-1 text-[11px] leading-4 text-slate-400 dark:text-slate-500">{hint}</p> : null}
    </div>
  );
}

export function TextField({ label: text, value, onChange, placeholder, hint, error, mono = false, maxLength }: { label: string; value: string; onChange: (v: string) => void; placeholder?: string; hint?: string; error?: string | null; mono?: boolean; maxLength?: number }) {
  const id = useId();
  return <Field label={text} hint={hint} error={error} htmlFor={id}><input id={id} value={value} onChange={(e) => onChange(e.target.value)} placeholder={placeholder} maxLength={maxLength} aria-invalid={Boolean(error)} className={`${field} ${mono ? 'font-mono text-xs' : ''} ${error ? 'border-rose-400' : ''}`} /></Field>;
}

export function TextArea({ label: text, value, onChange, rows = 3, hint }: { label: string; value: string; onChange: (v: string) => void; rows?: number; hint?: string }) {
  const id = useId();
  return <Field label={text} hint={hint} htmlFor={id}><textarea id={id} value={value} onChange={(e) => onChange(e.target.value)} rows={rows} className={`${field} h-auto resize-y py-2 leading-5`} /></Field>;
}

export function SelectField<T extends string>({ label: text, value, options, onChange }: { label: string; value: T; options: { value: T; label: string }[]; onChange: (v: T) => void }) {
  const id = useId();
  return <Field label={text} htmlFor={id}><select id={id} value={value} onChange={(e) => onChange(e.target.value as T)} className={field}>{options.map((o) => <option key={o.value} value={o.value}>{o.label}</option>)}</select></Field>;
}

const HEX = /^#([0-9a-fA-F]{3}|[0-9a-fA-F]{6})$/;
/** A colour as a swatch + its hex. `onClear` adds a "none" action for optional colours (a background that can be absent). */
export function ColorField({ label: text, value, onChange, onClear, fallback = '#ffffff' }: { label: string; value: string | null; onChange: (v: string) => void; onClear?: () => void; fallback?: string }) {
  const id = useId();
  const [draft, setDraft] = useState<string | null>(null);
  const shown = draft ?? value ?? '';
  const swatch = value && HEX.test(value) ? (value.length === 4 ? `#${value[1]}${value[1]}${value[2]}${value[2]}${value[3]}${value[3]}` : value) : fallback;
  return (
    <Field label={text} htmlFor={id}>
      <div className="flex items-center gap-2">
        <input type="color" aria-label={`${text} — sélecteur`} value={swatch} onChange={(e) => { setDraft(null); onChange(e.target.value); }} className="h-9 w-10 shrink-0 cursor-pointer rounded-lg border border-slate-200 bg-white p-1 dark:border-slate-700 dark:bg-slate-900" />
        <input id={id} value={shown} onChange={(e) => { setDraft(e.target.value); if (HEX.test(e.target.value)) onChange(e.target.value); }} onBlur={() => setDraft(null)} placeholder={onClear ? 'Aucune' : '#000000'} spellCheck={false} className={`${field} font-mono text-xs uppercase`} />
        {onClear && value && <button type="button" onClick={() => { setDraft(null); onClear(); }} className="h-9 shrink-0 rounded-lg px-2 text-[11px] font-semibold text-slate-500 hover:bg-slate-100 dark:text-slate-400 dark:hover:bg-slate-800">Aucune</button>}
      </div>
    </Field>
  );
}

/** A number as a slider AND an exact value. */
export function SliderField({ label: text, value, min, max, step = 1, unit = 'px', onChange }: { label: string; value: number; min: number; max: number; step?: number; unit?: string; onChange: (v: number) => void }) {
  const id = useId();
  const clamp = (n: number) => Math.min(max, Math.max(min, n));
  return (
    <div>
      <div className="mb-1 flex items-center justify-between">
        <label htmlFor={id} className="text-[11px] font-semibold text-slate-500 dark:text-slate-400">{text}</label>
        <span className="flex items-center gap-1">
          <input aria-label={`${text} — valeur`} type="number" min={min} max={max} step={step} value={Number.isFinite(value) ? value : min} onChange={(e) => { const n = Number(e.target.value); if (!Number.isNaN(n)) onChange(clamp(n)); }} className="h-6 w-14 rounded-md border border-slate-200 bg-white px-1.5 text-right text-[11px] tabular-nums outline-none focus:border-violet-400 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-100" />
          <span className="text-[10px] text-slate-400">{unit}</span>
        </span>
      </div>
      <input id={id} type="range" min={min} max={max} step={step} value={clamp(value)} onChange={(e) => onChange(Number(e.target.value))} className="h-1.5 w-full cursor-pointer accent-violet-600" />
    </div>
  );
}

export function Segmented<T extends string | number>({ label: text, value, options, onChange }: { label?: string; value: T; options: { value: T; label: ReactNode; title?: string }[]; onChange: (v: T) => void }) {
  return (
    <div>
      {text && <span className={label}>{text}</span>}
      <div role="radiogroup" aria-label={text} className="flex rounded-lg bg-slate-100 p-0.5 dark:bg-slate-800">
        {options.map((o) => (
          <button key={String(o.value)} type="button" role="radio" aria-checked={value === o.value} title={o.title} onClick={() => onChange(o.value)} className={`flex h-8 min-w-0 flex-1 items-center justify-center gap-1 rounded-md px-2 text-xs font-semibold outline-none transition focus-visible:ring-2 focus-visible:ring-violet-400 ${value === o.value ? 'bg-white text-violet-700 shadow-sm dark:bg-slate-900 dark:text-violet-300' : 'text-slate-500 hover:text-slate-800 dark:text-slate-400 dark:hover:text-slate-200'}`}>{o.label}</button>
        ))}
      </div>
    </div>
  );
}

export function Switch({ label: text, hint, checked, onChange }: { label: string; hint?: string; checked: boolean; onChange: (v: boolean) => void }) {
  const id = useId();
  return (
    <div className="flex items-start justify-between gap-3">
      <label htmlFor={id} className="min-w-0 cursor-pointer"><span className="block text-xs font-semibold text-slate-700 dark:text-slate-300">{text}</span>{hint && <span className="mt-0.5 block text-[11px] leading-4 text-slate-400 dark:text-slate-500">{hint}</span>}</label>
      <button id={id} type="button" role="switch" aria-checked={checked} onClick={() => onChange(!checked)} className={`relative mt-0.5 h-5 w-9 shrink-0 rounded-full outline-none transition focus-visible:ring-2 focus-visible:ring-violet-400 focus-visible:ring-offset-1 ${checked ? 'bg-violet-600' : 'bg-slate-300 dark:bg-slate-600'}`}>
        <span aria-hidden className={`absolute left-0.5 top-0.5 h-4 w-4 rounded-full bg-white shadow transition-transform ${checked ? 'translate-x-4' : ''}`} />
      </button>
    </div>
  );
}

/** Icon-only action with a visible tooltip and an accessible name. */
export function IconButton({ label: text, onClick, disabled, children, active = false, danger = false, shortcut }: { label: string; onClick: () => void; disabled?: boolean; children: ReactNode; active?: boolean; danger?: boolean; shortcut?: string }) {
  return (
    <button type="button" onClick={onClick} disabled={disabled} aria-label={text} title={shortcut ? `${text} (${shortcut})` : text} className={`flex h-8 w-8 shrink-0 items-center justify-center rounded-lg outline-none transition focus-visible:ring-2 focus-visible:ring-violet-400 disabled:cursor-not-allowed disabled:opacity-30 ${danger ? 'text-rose-600 hover:bg-rose-50 dark:text-rose-400 dark:hover:bg-rose-500/10' : active ? 'bg-violet-100 text-violet-700 dark:bg-violet-500/20 dark:text-violet-300' : 'text-slate-500 hover:bg-slate-100 hover:text-slate-800 dark:text-slate-400 dark:hover:bg-slate-800 dark:hover:text-slate-200'}`}>{children}</button>
  );
}

const SPACING_PRESETS = [{ label: 'Aucun', value: 0 }, { label: 'Serré', value: 4 }, { label: 'Normal', value: 8 }, { label: 'Aéré', value: 24 }] as const;

/** Space around a block, said the way a person would: a preset for the usual cases, and the exact top, bottom and side values when wanted. */
export function SpacingField({ top, bottom, side, onChange }: { top: number; bottom: number; side: number; onChange: (change: { paddingTop?: number; paddingBottom?: number; paddingX?: number }) => void }) {
  const clamp = (n: number) => Math.min(120, Math.max(0, Math.round(n)));
  const preset = top === bottom ? SPACING_PRESETS.find((p) => p.value === top)?.value ?? null : null;
  const number = (name: string, value: number, key: 'paddingTop' | 'paddingBottom' | 'paddingX') => (
    <label className="block">
      <span className="mb-1 block text-center text-[11px] font-semibold text-slate-500 dark:text-slate-400">{name}</span>
      <input type="number" min={0} max={120} step={4} value={value} onChange={(e) => { const n = Number(e.target.value); if (!Number.isNaN(n)) onChange({ [key]: clamp(n) }); }} className="h-9 w-full rounded-lg border border-slate-200 bg-white px-2 text-center text-[13px] tabular-nums outline-none focus:border-violet-400 focus:ring-2 focus:ring-violet-400/25 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-100" />
    </label>
  );
  return (
    <div className="space-y-2.5">
      <Segmented label="Espace autour du bloc" value={preset ?? -1} options={SPACING_PRESETS.map((p) => ({ value: p.value as number, label: p.label }))} onChange={(v) => { if (v >= 0) onChange({ paddingTop: v, paddingBottom: v }); }} />
      <div className="grid grid-cols-3 gap-2">{number('Haut', top, 'paddingTop')}{number('Bas', bottom, 'paddingBottom')}{number('Côtés', side, 'paddingX')}</div>
    </div>
  );
}
