'use client';

import { Check, Copy, Lock } from 'lucide-react';
import { useEffect, useRef, useState } from 'react';
import { useT } from '../../lib/i18n';
import { focusRing } from '../ui/button-styles';

/** A long value shortened in the middle (« https://humely.exemple…/manifest.xml ») — the copy still carries the whole value. */
export function middleEllipsis(value: string, max = 58): string {
  if (value.length <= max) return value;
  const keep = max - 1;
  const head = Math.ceil(keep * 0.62);
  return `${value.slice(0, head)}…${value.slice(value.length - (keep - head))}`;
}

/** A secret shown by its ends only: enough to recognise it, never enough to use it. */
export function maskKey(value: string): string {
  return value.length <= 12 ? '•'.repeat(value.length) : `${value.slice(0, 4)}${'•'.repeat(8)}${value.slice(-4)}`;
}

/** Copies a value to the clipboard and says whether it worked, for a couple of seconds. The Clipboard API is refused on a non-secure page: a temporary field and the old command then copy the real value. */
export function useCopy() {
  const [copied, setCopied] = useState<'yes' | 'no' | null>(null);
  const timer = useRef<number | undefined>(undefined);
  useEffect(() => () => window.clearTimeout(timer.current), []);
  async function copy(value: string) {
    let ok = true;
    try { await navigator.clipboard.writeText(value); } catch {
      try { const area = document.createElement('textarea'); area.value = value; area.setAttribute('readonly', ''); area.style.position = 'fixed'; area.style.opacity = '0'; document.body.appendChild(area); area.select(); ok = document.execCommand('copy'); area.remove(); } catch { ok = false; }
    }
    setCopied(ok ? 'yes' : 'no');
    window.clearTimeout(timer.current);
    timer.current = window.setTimeout(() => setCopied(null), 2400);
  }
  return { copied, copy };
}

/**
 * A technical value people copy rather than read: its label, a one-line read-out (shortened, or masked for a secret), and ONE button that copies the whole real value and says so.
 * What is on screen is a read-out only — the full value is never laid out in the page, so it cannot be photographed, selected by accident or pasted by a stray triple-click.
 */
export function CopyLine({ label, value, display, sensitive = false, hint, disabled = false }: { label: string; value: string; display?: string; sensitive?: boolean; hint?: string; disabled?: boolean }) {
  const t = useT();
  const { copied, copy } = useCopy();
  const shown = display ?? (sensitive ? maskKey(value) : middleEllipsis(value));

  return (
    <div>
      <p className="mb-1.5 flex items-center gap-1.5 text-[13px] font-medium text-slate-700 dark:text-slate-200">{sensitive && <Lock size={13} aria-hidden className="text-slate-500 dark:text-slate-400" />}{label}</p>
      <div className="flex items-stretch gap-2">
        <p aria-label={t('{label} (aperçu raccourci)', { label })} className="min-w-0 flex-1 truncate rounded-xl border border-slate-200 bg-slate-50 px-3.5 py-2.5 font-mono text-[13px] leading-5 text-slate-800 dark:border-slate-700 dark:bg-slate-950 dark:text-slate-200">{shown}</p>
        <button type="button" onClick={() => void copy(value)} disabled={disabled || !value} className={`inline-flex min-h-10 shrink-0 items-center gap-2 rounded-xl px-4 text-sm font-semibold disabled:opacity-50 ${focusRing} ${copied === 'yes' ? 'bg-emerald-600 text-white' : 'bg-slate-950 text-white hover:bg-slate-800 dark:bg-violet-600 dark:hover:bg-violet-500'}`}>
          {copied === 'yes' ? <Check size={16} aria-hidden /> : <Copy size={16} aria-hidden />}{copied === 'yes' ? t('Copié') : t('Copier')}<span className="sr-only"> {label}</span>
        </button>
      </div>
      <span role="status" aria-live="polite" className="sr-only">{copied === 'yes' ? t('{label} copié dans le presse-papiers.', { label }) : copied === 'no' ? t('La copie a échoué.') : ''}</span>
      {copied === 'no' && <p role="alert" className="mt-1.5 text-xs font-medium text-rose-700 dark:text-rose-300">{t('La copie a échoué : votre navigateur la refuse sur cette page.')}</p>}
      {hint && <p className="mt-1.5 text-xs leading-5 text-slate-600 dark:text-slate-400">{hint}</p>}
    </div>
  );
}
