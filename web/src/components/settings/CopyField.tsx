"use client";

import { Check, Copy } from 'lucide-react';
import { useEffect, useRef, useState } from 'react';
import { useT } from '../../lib/i18n';

/**
 * A technical value (a URL, a key, a DNS record) that people copy rather than read: shown whole in a monospace field that wraps, with one button that copies it
 * and says so. The label is the name of the value, so the button's accessible name says what it copies. A secret can be masked until it is asked for.
 */
export function CopyField({ label, value, secret = false, hint }: { label: string; value: string; secret?: boolean; hint?: string }) {
  const t = useT();
  const [copied, setCopied] = useState(false);
  const [revealed, setRevealed] = useState(!secret);
  const timer = useRef<number | undefined>(undefined);
  useEffect(() => () => window.clearTimeout(timer.current), []);

  async function copy() {
    try {
      await navigator.clipboard.writeText(value);
    } catch {
      // Clipboard API refused (insecure context, permissions): fall back to selecting the text so that Ctrl+C works.
      const el = document.getElementById(`copy-${label}`);
      if (el) { const range = document.createRange(); range.selectNodeContents(el); const sel = window.getSelection(); sel?.removeAllRanges(); sel?.addRange(range); }
      return;
    }
    setCopied(true);
    window.clearTimeout(timer.current);
    timer.current = window.setTimeout(() => setCopied(false), 2000);
  }

  return (
    <div>
      <p className="mb-1.5 text-xs font-semibold text-slate-700 dark:text-slate-300">{label}</p>
      <div className="flex items-stretch gap-2">
        <code id={`copy-${label}`} className="min-w-0 flex-1 break-all rounded-xl border border-slate-200 bg-slate-50 px-3.5 py-2.5 font-mono text-[13px] leading-5 text-slate-900 dark:border-slate-700 dark:bg-slate-950 dark:text-slate-100">
          {revealed ? value : '•'.repeat(Math.min(value.length, 32))}
        </code>
        {secret && (
          <button type="button" onClick={() => setRevealed((v) => !v)} aria-pressed={revealed} className="shrink-0 rounded-xl border border-slate-200 bg-white px-3 text-xs font-semibold text-slate-700 outline-none hover:bg-slate-50 focus-visible:ring-2 focus-visible:ring-violet-400 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-200 dark:hover:bg-slate-800">
            {revealed ? t('Masquer') : t('Afficher')}<span className="sr-only"> {label}</span>
          </button>
        )}
        <button type="button" onClick={() => void copy()} className="inline-flex shrink-0 items-center gap-1.5 rounded-xl border border-slate-200 bg-white px-3 text-xs font-semibold text-slate-800 outline-none hover:bg-slate-50 focus-visible:ring-2 focus-visible:ring-violet-400 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-100 dark:hover:bg-slate-800">
          {copied ? <Check size={14} aria-hidden className="text-emerald-600 dark:text-emerald-400" /> : <Copy size={14} aria-hidden />}
          {copied ? t('Copié') : t('Copier')}<span className="sr-only"> {label}</span>
        </button>
      </div>
      <span role="status" aria-live="polite" className="sr-only">{copied ? t('{label} copié dans le presse-papiers.', { label }) : ''}</span>
      {hint && <p className="mt-1.5 text-xs leading-5 text-slate-600 dark:text-slate-400">{hint}</p>}
    </div>
  );
}
