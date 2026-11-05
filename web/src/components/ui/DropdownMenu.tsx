"use client";

import { useEffect, useRef, useState } from 'react';

type Item = {
  label: string;
  icon?: React.ReactNode;
  onClick: () => void;
  danger?: boolean;
  disabled?: boolean;
  /** A short line under the label — e.g. why a disabled action cannot be used. */
  hint?: string;
};

/** Row-level "..." action menu. Used where a row has more actions than fit as inline icon
 * buttons — grouping them behind one trigger keeps the table calm at a glance while still
 * surfacing every action within a click. */
export function DropdownMenu({
  trigger,
  items,
  align = 'end',
  ariaLabel = 'Actions',
}: {
  trigger: React.ReactNode;
  items: Array<Item | 'separator'>;
  align?: 'start' | 'end';
  ariaLabel?: string;
}) {
  const [open, setOpen] = useState(false);
  const ref = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!open) return;
    function onClick(event: MouseEvent) {
      if (ref.current && !ref.current.contains(event.target as Node)) setOpen(false);
    }
    function onKeyDown(event: KeyboardEvent) {
      if (event.key === 'Escape') setOpen(false);
    }
    document.addEventListener('mousedown', onClick);
    document.addEventListener('keydown', onKeyDown);
    return () => {
      document.removeEventListener('mousedown', onClick);
      document.removeEventListener('keydown', onKeyDown);
    };
  }, [open]);

  return (
    <div ref={ref} className="relative inline-block text-left">
      <button
        type="button"
        onClick={(event) => {
          event.stopPropagation();
          setOpen((v) => !v);
        }}
        aria-haspopup="menu"
        aria-expanded={open}
        aria-label={ariaLabel}
        className="rounded-lg p-1.5 text-slate-400 dark:text-slate-500 hover:bg-slate-100 dark:hover:bg-slate-800 hover:text-slate-700 dark:hover:text-slate-300"
      >
        {trigger}
      </button>
      {open && (
        <div
          role="menu"
          onClick={(event) => event.stopPropagation()}
          className={`absolute z-20 mt-1 ${items.some((i) => i !== 'separator' && i.hint) ? 'w-64' : 'w-52'} overflow-hidden rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 py-1 shadow-lg shadow-slate-900/10 ${align === 'end' ? 'right-0' : 'left-0'}`}
        >
          {items.map((item, index) =>
            item === 'separator' ? (
              <div key={index} className="my-1 h-px bg-slate-100 dark:bg-slate-800" />
            ) : (
              <button
                key={item.label}
                role="menuitem"
                disabled={item.disabled}
                onClick={() => {
                  setOpen(false);
                  item.onClick();
                }}
                className={`flex w-full items-center gap-2.5 px-3.5 py-2 text-left text-xs font-medium disabled:cursor-not-allowed ${item.hint ? '' : 'disabled:opacity-40'} ${
                  item.danger ? 'text-rose-600 hover:bg-rose-50 dark:text-rose-400 dark:hover:bg-rose-500/10 disabled:hover:bg-transparent' : 'text-slate-700 dark:text-slate-300 hover:bg-slate-50 dark:hover:bg-slate-800'
                }`}
              >
                {item.icon}
                {item.hint ? (
                  <span className="min-w-0"><span className={`block ${item.disabled ? 'opacity-50' : ''}`}>{item.label}</span><span className="mt-0.5 block text-[11px] font-normal leading-4 text-slate-500 dark:text-slate-400">{item.hint}</span></span>
                ) : item.label}
              </button>
            ),
          )}
        </div>
      )}
    </div>
  );
}
