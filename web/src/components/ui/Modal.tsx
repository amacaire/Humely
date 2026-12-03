"use client";

import { X } from 'lucide-react';
import { useEffect, useId, useRef } from 'react';
import { useT } from '../../lib/i18n';

export function Modal({
  open,
  onClose,
  title,
  description,
  children,
  footer,
  width = 'md',
  layer = 'base',
  variant = 'default',
  icon,
  closeOnBackdrop = true,
}: {
  open: boolean;
  onClose: () => void;
  title: string;
  description?: string;
  children: React.ReactNode;
  footer?: React.ReactNode;
  width?: 'sm' | 'md' | 'lg' | 'xl' | 'wide';
  /** 'top': above a full-screen dialog (z-100, e.g. the campaign wizard) — a confirmation asked from inside it. */
  layer?: 'base' | 'top';
  /** 'form': a form dialog — an icon tile beside the title, a soft entrance, a footer that holds a note on the left and the actions on the right, and, below `sm`, a sheet rising from the bottom edge. Every other dialog keeps the default look. */
  variant?: 'default' | 'form';
  /** The tile shown before the title (form variant only). */
  icon?: React.ReactNode;
  /** false: a click beside the dialog does nothing (Escape and the close button still close it) — for a dialog holding work that a stray click would lose. */
  closeOnBackdrop?: boolean;
}) {
  const t = useT();
  const titleId = useId();
  const descriptionId = useId();
  const panelRef = useRef<HTMLDivElement>(null);
  // Read through a ref so a parent re-rendering with a new onClose does not re-run the focus effect below.
  const onCloseRef = useRef(onClose);
  useEffect(() => { onCloseRef.current = onClose; }, [onClose]);

  // A real modal dialog: focus moves into it (the field marked data-autofocus, else its first field, or the dialog itself so its title is read), Tab stays inside,
  // Escape closes it, and focus returns to what opened it.
  useEffect(() => {
    if (!open) return;
    const opener = document.activeElement as HTMLElement | null;
    const panel = panelRef.current;
    const focusables = () => Array.from(panel?.querySelectorAll<HTMLElement>('a[href], button:not([disabled]), input:not([disabled]):not([type="hidden"]), select:not([disabled]), textarea:not([disabled]), [tabindex]:not([tabindex="-1"])') ?? []);
    // `data-autofocus` names the field to start in when it is not the first one (e.g. a message under a choice of type).
    (panel?.querySelector<HTMLElement>('[data-autofocus]') ?? panel?.querySelector<HTMLElement>('input:not([disabled]):not([type="hidden"]), textarea:not([disabled]), select:not([disabled])') ?? panel)?.focus();
    function onKeyDown(event: KeyboardEvent) {
      // The key belongs to the dialog: left to travel on, it would also trigger whatever the page behind it does on Escape.
      // A control inside that used Escape for itself (a list of countries closing) has said so with preventDefault: the dialog stays.
      if (event.key === 'Escape') { if (event.defaultPrevented) return; event.stopPropagation(); onCloseRef.current(); return; }
      if (event.key !== 'Tab') return;
      const items = focusables();
      if (items.length === 0) { event.preventDefault(); return; }
      const first = items[0];
      const last = items[items.length - 1];
      if (event.shiftKey && (document.activeElement === first || document.activeElement === panel)) { event.preventDefault(); last.focus(); }
      else if (!event.shiftKey && document.activeElement === last) { event.preventDefault(); first.focus(); }
    }
    document.addEventListener('keydown', onKeyDown);
    return () => {
      document.removeEventListener('keydown', onKeyDown);
      if (opener && document.contains(opener)) opener.focus();
    };
  }, [open]);

  if (!open) return null;

  const form = variant === 'form';
  const widthClass = width === 'sm' ? 'max-w-sm' : width === 'wide' ? 'max-w-4xl' : width === 'xl' ? 'max-w-2xl' : width === 'lg' ? 'max-w-xl' : 'max-w-md';

  return (
    <div className={`fixed inset-0 ${layer === 'top' ? 'z-[110]' : 'z-[90]'} flex justify-center ${form ? 'items-end p-0 sm:items-center sm:p-4' : 'items-center p-4'}`}>
      <button
        aria-label={t('Fermer')}
        tabIndex={-1}
        onClick={closeOnBackdrop ? onClose : undefined}
        className="absolute inset-0 bg-slate-950/40 backdrop-blur-[1px] dark:bg-black/60"
      />
      <div ref={panelRef} role="dialog" aria-modal="true" aria-labelledby={titleId} aria-describedby={description ? descriptionId : undefined} tabIndex={-1} className={`relative w-full ${widthClass} outline-none border border-slate-200 bg-white dark:border-slate-700 dark:bg-slate-900 ${form ? 'pt-rise flex max-h-[94dvh] flex-col rounded-t-2xl shadow-xl shadow-slate-900/10 dark:shadow-black/40 sm:rounded-2xl' : 'rounded-2xl shadow-2xl shadow-slate-900/10 dark:shadow-black/30'}`}>
        {form ? (
          <div className="flex items-start gap-3.5 px-6 pb-1 pt-6">
            {icon && <span aria-hidden className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-violet-50 text-violet-600 ring-1 ring-inset ring-violet-100 dark:bg-violet-500/15 dark:text-violet-300 dark:ring-violet-500/20">{icon}</span>}
            <div className="min-w-0 flex-1 pt-0.5">
              <h3 id={titleId} className="text-base font-semibold tracking-tight text-slate-950 dark:text-slate-100">{title}</h3>
              {description && <p id={descriptionId} className="mt-0.5 text-[13px] leading-5 text-slate-500 dark:text-slate-400">{description}</p>}
            </div>
            <button type="button" onClick={onClose} aria-label={t('Fermer')} className="-mr-1.5 -mt-1 flex h-9 w-9 shrink-0 items-center justify-center rounded-lg text-slate-400 outline-none transition-colors hover:bg-slate-100 hover:text-slate-700 focus-visible:ring-2 focus-visible:ring-violet-400 dark:text-slate-500 dark:hover:bg-slate-800 dark:hover:text-slate-200">
              <X size={16} />
            </button>
          </div>
        ) : (
          <div className="flex items-start justify-between gap-4 border-b border-slate-100 px-6 py-4 dark:border-slate-800">
            <div>
              <h3 id={titleId} className="text-sm font-bold text-slate-900 dark:text-slate-100">{title}</h3>
              {description && <p id={descriptionId} className="mt-1 text-xs text-slate-500 dark:text-slate-400">{description}</p>}
            </div>
            <button type="button" onClick={onClose} aria-label={t('Fermer')} className="rounded-lg p-1 outline-none focus-visible:ring-2 focus-visible:ring-violet-400 text-slate-400 hover:bg-slate-100 hover:text-slate-600 dark:text-slate-500 dark:hover:bg-slate-800 dark:hover:text-slate-300">
              <X size={16} />
            </button>
          </div>
        )}
        <div className={form ? 'min-h-0 flex-1 overflow-y-auto px-6 pb-6 pt-5' : 'max-h-[70vh] overflow-y-auto px-6 py-5'}>{children}</div>
        {footer && <div className={form ? 'flex flex-wrap items-center justify-between gap-x-4 gap-y-3 rounded-b-2xl border-t border-slate-100 bg-slate-50/70 px-6 py-4 dark:border-slate-800 dark:bg-slate-950/40' : 'flex items-center justify-end gap-2 border-t border-slate-100 px-6 py-4 dark:border-slate-800'}>{footer}</div>}
      </div>
    </div>
  );
}
