"use client";

import { useEffect, useLayoutEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { useT } from '../../lib/i18n';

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
 * surfacing every action within a click.
 *
 * The menu is drawn in <body>, positioned against the viewport (and flipped upward near the bottom edge), NOT inside
 * the row: a list card with `overflow-hidden` (rounded corners) used to clip it, cutting off the last items and their text. */
export function DropdownMenu({
  trigger,
  items,
  align = 'end',
  ariaLabel,
  triggerClassName,
}: {
  trigger: React.ReactNode;
  items: Array<Item | 'separator'>;
  align?: 'start' | 'end';
  ariaLabel?: string;
  /** Replaces the quiet row-level look of the trigger (e.g. a bordered button in a page header). */
  triggerClassName?: string;
}) {
  const t = useT();
  const [open, setOpen] = useState(false);
  const ref = useRef<HTMLDivElement>(null);
  const menuRef = useRef<HTMLDivElement>(null);

  // Placed before paint, straight on the element (no state, so no second render): under the trigger, aligned to its
  // `align` edge, kept inside the viewport, and flipped above the trigger when there is no room below.
  useLayoutEffect(() => {
    const menu = menuRef.current;
    const trigger = ref.current;
    if (!open || !menu || !trigger) return;
    const t = trigger.getBoundingClientRect();
    const m = menu.getBoundingClientRect();
    const gap = 4;
    const pad = 8;
    const left = Math.max(pad, Math.min(align === 'end' ? t.right - m.width : t.left, window.innerWidth - m.width - pad));
    const below = t.bottom + gap;
    const top = below + m.height > window.innerHeight - pad && t.top - gap - m.height >= pad ? t.top - gap - m.height : below;
    menu.style.left = `${left}px`;
    menu.style.top = `${top}px`;
  }, [open, align, items.length]);

  useEffect(() => {
    if (!open) return;
    function onClick(event: MouseEvent) {
      const target = event.target as Node;
      if (ref.current?.contains(target) || menuRef.current?.contains(target)) return;
      setOpen(false);
    }
    function onKeyDown(event: KeyboardEvent) {
      if (event.key === 'Escape') setOpen(false);
    }
    // A fixed menu would drift away from its row: it closes when the page moves under it.
    const close = () => setOpen(false);
    document.addEventListener('mousedown', onClick);
    document.addEventListener('keydown', onKeyDown);
    window.addEventListener('scroll', close, true);
    window.addEventListener('resize', close);
    return () => {
      document.removeEventListener('mousedown', onClick);
      document.removeEventListener('keydown', onKeyDown);
      window.removeEventListener('scroll', close, true);
      window.removeEventListener('resize', close);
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
        aria-label={ariaLabel ?? t('Actions')}
        className={triggerClassName ?? 'rounded-lg p-1.5 text-slate-400 dark:text-slate-500 hover:bg-slate-100 dark:hover:bg-slate-800 hover:text-slate-700 dark:hover:text-slate-300'}
      >
        {trigger}
      </button>
      {open && createPortal(
        <div
          ref={menuRef}
          role="menu"
          style={{ position: 'fixed', top: 0, left: 0 }}
          onClick={(event) => event.stopPropagation()}
          className={`z-[120] w-max ${items.some((i) => i !== 'separator' && i.hint) ? 'min-w-64' : 'min-w-52'} max-w-[min(20rem,calc(100vw-2rem))] overflow-hidden rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 py-1 shadow-lg shadow-slate-900/10 `}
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
                {item.icon && <span aria-hidden className="flex shrink-0 items-center">{item.icon}</span>}
                {item.hint ? (
                  <span className="min-w-0"><span className={`block ${item.disabled ? 'opacity-50' : ''}`}>{item.label}</span><span className="mt-0.5 block text-[11px] font-normal leading-4 text-slate-500 dark:text-slate-400">{item.hint}</span></span>
                ) : item.label}
              </button>
            ),
          )}
        </div>,
        document.body,
      )}
    </div>
  );
}
