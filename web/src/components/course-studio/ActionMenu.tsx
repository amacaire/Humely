"use client";

import { MoreHorizontal, type LucideIcon } from 'lucide-react';
import { useEffect, useRef, useState } from 'react';

export type ActionMenuItem = { label: string; icon?: LucideIcon; onSelect: () => void; danger?: boolean; disabled?: boolean };

/** The discreet "⋯" menu of secondary actions (duplicate, delete, move…). A real menu: Escape and an outside click close it, the arrow keys move through it,
 * focus returns to the button. The first item takes the focus when it opens by keyboard. */
export function ActionMenu({ label, items, align = 'right', buttonClassName = '' }: { label: string; items: ActionMenuItem[]; align?: 'left' | 'right'; buttonClassName?: string }) {
  const [open, setOpen] = useState(false);
  const root = useRef<HTMLDivElement>(null);
  const button = useRef<HTMLButtonElement>(null);

  useEffect(() => {
    if (!open) return;
    const onClick = (e: MouseEvent) => { if (root.current && !root.current.contains(e.target as Node)) setOpen(false); };
    const onKey = (e: KeyboardEvent) => {
      // The key is this menu's alone: left to travel on, it would also leave the content being edited (the studio listens for Escape on the window).
      if (e.key === 'Escape') { e.stopPropagation(); setOpen(false); button.current?.focus(); return; }
      if (e.key !== 'ArrowDown' && e.key !== 'ArrowUp') return;
      const entries = Array.from(root.current?.querySelectorAll<HTMLButtonElement>('[role="menuitem"]:not([disabled])') ?? []);
      if (entries.length === 0) return;
      e.preventDefault();
      const index = entries.indexOf(document.activeElement as HTMLButtonElement);
      entries[(index + (e.key === 'ArrowDown' ? 1 : -1) + entries.length) % entries.length].focus();
    };
    document.addEventListener('mousedown', onClick);
    document.addEventListener('keydown', onKey);
    return () => { document.removeEventListener('mousedown', onClick); document.removeEventListener('keydown', onKey); };
  }, [open]);

  return (
    <div ref={root} className="relative">
      <button
        ref={button}
        type="button"
        onClick={() => setOpen((v) => !v)}
        onKeyDown={(e) => { if (e.key === 'ArrowDown' && !open) { e.preventDefault(); setOpen(true); requestAnimationFrame(() => root.current?.querySelector<HTMLButtonElement>('[role="menuitem"]:not([disabled])')?.focus()); } }}
        aria-haspopup="menu"
        aria-expanded={open}
        aria-label={label}
        className={`flex h-9 w-9 items-center justify-center rounded-lg text-slate-500 dark:text-slate-400 outline-none hover:bg-slate-100 dark:hover:bg-slate-800 hover:text-slate-800 dark:hover:text-slate-200 focus-visible:ring-2 focus-visible:ring-violet-400 ${buttonClassName}`}
      >
        <MoreHorizontal size={17} aria-hidden />
      </button>
      {open && (
        <div role="menu" aria-label={label} className={`absolute top-[calc(100%+4px)] z-30 w-52 overflow-hidden rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 py-1 shadow-xl shadow-slate-900/10 ${align === 'right' ? 'right-0' : 'left-0'}`}>
          {items.map(({ label: itemLabel, icon: Icon, onSelect, danger, disabled }) => (
            <button
              key={itemLabel}
              type="button"
              role="menuitem"
              disabled={disabled}
              onClick={() => { setOpen(false); button.current?.focus(); onSelect(); }}
              className={`flex w-full items-center gap-2.5 px-3 py-2 text-left text-[13px] font-medium outline-none disabled:opacity-40 ${danger ? 'text-rose-600 dark:text-rose-400 hover:bg-rose-50 dark:hover:bg-rose-500/10 focus-visible:bg-rose-50 dark:focus-visible:bg-rose-500/10' : 'text-slate-800 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800 focus-visible:bg-slate-50 dark:focus-visible:bg-slate-800'}`}
            >
              {Icon && <Icon size={15} className="shrink-0" aria-hidden />}{itemLabel}
            </button>
          ))}
        </div>
      )}
    </div>
  );
}
