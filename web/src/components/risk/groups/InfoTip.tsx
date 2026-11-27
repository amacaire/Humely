"use client";

import { Info } from 'lucide-react';
import { useEffect, useId, useRef, useState } from 'react';
import { GLOSSARY, type GlossaryKey } from '../../../lib/risk-groups';
import { FOCUS } from '../risk-ui';

/**
 * A short definition on demand. It opens on hover, focus or click, closes on Escape, on a click elsewhere and when focus leaves; the text is tied to the button
 * (aria-describedby) so a screen reader hears it, and the same definitions are always readable in the glossary at the bottom of the page — nothing depends on hovering.
 */
export function InfoTip({ term, align = 'start' }: { term: GlossaryKey; align?: 'start' | 'end' }) {
  const { term: label, text } = GLOSSARY[term];
  const id = useId();
  const root = useRef<HTMLSpanElement>(null);
  const [open, setOpen] = useState(false);

  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => { if (e.key === 'Escape') setOpen(false); };
    const onDown = (e: PointerEvent) => { if (!root.current?.contains(e.target as Node)) setOpen(false); };
    document.addEventListener('keydown', onKey);
    document.addEventListener('pointerdown', onDown);
    return () => { document.removeEventListener('keydown', onKey); document.removeEventListener('pointerdown', onDown); };
  }, [open]);

  return (
    <span ref={root} className="relative inline-flex" onMouseEnter={() => setOpen(true)} onMouseLeave={() => setOpen(false)} onBlur={(e) => { if (!root.current?.contains(e.relatedTarget as Node)) setOpen(false); }}>
      <button type="button" aria-label={`Définition : ${label}`} aria-describedby={open ? id : undefined} aria-expanded={open} onClick={() => setOpen((v) => !v)} onFocus={() => setOpen(true)} className={`inline-flex h-5 w-5 items-center justify-center rounded-full text-slate-400 hover:text-slate-700 dark:text-slate-500 dark:hover:text-slate-200 ${FOCUS}`}>
        <Info size={13} aria-hidden />
      </button>
      {open && (
        <span id={id} role="tooltip" className={`absolute top-full z-30 mt-1.5 w-64 rounded-xl border border-slate-200 bg-white p-3 text-left text-xs font-normal normal-case leading-5 tracking-normal text-slate-700 shadow-[0_8px_24px_rgba(15,23,42,0.12)] dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200 ${align === 'end' ? 'right-0' : 'left-0'}`}>
          <span className="mb-0.5 block font-semibold text-slate-950 dark:text-white">{label}</span>
          {text}
        </span>
      )}
    </span>
  );
}
