'use client';

import { useRef } from 'react';
import { Check, Clock } from 'lucide-react';
import { tx, useT } from '../../lib/i18n';
import { ProviderLogo } from './provider-logos';
import type { DirectoryProvider } from './directory-providers';

export type Availability = 'loading' | 'ready' | 'unavailable';

const CHOICES: { key: DirectoryProvider; name: string; pitch: string }[] = [
  { key: 'microsoft', name: 'Microsoft Entra ID', pitch: tx('Pour les organisations qui utilisent Microsoft 365.') },
  { key: 'google', name: 'Google Workspace', pitch: tx('Pour les organisations qui utilisent Google Workspace.') },
];

/**
 * The first decision of the journey: which directory the organisation uses. Two large choices with the providers' own logos, a selection that
 * shows by a check mark and a ring (never by colour alone), and the availability said where the person is looking: a provider the server has not
 * activated says so on its card, and is still selectable so the reason can be read. A radio group: arrows move and select, Tab leaves.
 */
export function DirectoryProviderChoice({ value, onChange, availability, disabled, autoFocusSelected }: { value: DirectoryProvider; onChange: (provider: DirectoryProvider) => void; availability: Record<DirectoryProvider, Availability>; disabled?: boolean; /** On a phone, the dialog opens on the choice (not on a field, which would raise the keyboard and scroll past it). */ autoFocusSelected?: boolean }) {
  const t = useT();
  const refs = useRef<Partial<Record<DirectoryProvider, HTMLButtonElement | null>>>({});

  function onKeyDown(event: React.KeyboardEvent, index: number) {
    const forward = event.key === 'ArrowRight' || event.key === 'ArrowDown';
    const backward = event.key === 'ArrowLeft' || event.key === 'ArrowUp';
    if (!forward && !backward) return;
    event.preventDefault();
    const next = CHOICES[(index + (forward ? 1 : CHOICES.length - 1)) % CHOICES.length].key;
    onChange(next);
    refs.current[next]?.focus();
  }

  return (
    <div role="radiogroup" aria-label={t('Fournisseur d’annuaire')} className="grid gap-3 sm:grid-cols-2">
      {CHOICES.map((choice, index) => {
        const selected = value === choice.key;
        const unavailable = availability[choice.key] === 'unavailable';
        return (
          <button
            key={choice.key}
            ref={(node) => { refs.current[choice.key] = node; }}
            type="button"
            role="radio"
            aria-checked={selected}
            data-autofocus={autoFocusSelected && selected ? '' : undefined}
            tabIndex={selected ? 0 : -1}
            disabled={disabled}
            onClick={() => onChange(choice.key)}
            onKeyDown={(event) => onKeyDown(event, index)}
            className={`group relative flex min-h-[84px] items-center gap-4 rounded-2xl border p-4 text-left outline-none transition-[border-color,background-color,box-shadow] duration-200 focus-visible:ring-2 focus-visible:ring-violet-500 focus-visible:ring-offset-2 disabled:cursor-not-allowed disabled:opacity-60 motion-reduce:transition-none dark:focus-visible:ring-offset-slate-900 ${selected ? 'border-violet-500 bg-violet-50/60 shadow-[0_0_0_1px_rgb(139_92_246)] dark:border-violet-400 dark:bg-violet-500/10 dark:shadow-[0_0_0_1px_rgb(167_139_250)]' : 'border-slate-200 bg-white hover:border-slate-300 hover:bg-slate-50/70 dark:border-slate-700 dark:bg-slate-900 dark:hover:border-slate-600 dark:hover:bg-slate-800/60'}`}
          >
            <span className="flex h-12 w-12 shrink-0 items-center justify-center rounded-xl border border-slate-200 bg-white dark:border-slate-600"><ProviderLogo provider={choice.key} size={26} /></span>
            <span className="min-w-0 flex-1 pr-6">
              <span className="block text-sm font-semibold text-slate-950 dark:text-slate-100">{choice.name}</span>
              <span className="mt-0.5 block text-[13px] leading-5 text-slate-600 dark:text-slate-400">{t(choice.pitch)}</span>
              {unavailable && <span className="mt-1.5 flex items-center gap-1.5 text-xs font-medium text-amber-800 dark:text-amber-300"><Clock size={12} aria-hidden />{t('Pas encore activé sur ce serveur')}</span>}
            </span>
            <span aria-hidden className={`absolute right-3.5 top-3.5 flex h-5 w-5 items-center justify-center rounded-full border transition-colors duration-200 motion-reduce:transition-none ${selected ? 'border-violet-600 bg-violet-600 text-white dark:border-violet-400 dark:bg-violet-500' : 'border-slate-300 bg-white dark:border-slate-600 dark:bg-slate-900'}`}>{selected && <Check size={12} strokeWidth={3} />}</span>
          </button>
        );
      })}
    </div>
  );
}
