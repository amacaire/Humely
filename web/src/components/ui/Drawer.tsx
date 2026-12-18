"use client";

import { X } from 'lucide-react';
import { useEffect, useId, useRef } from 'react';
import { useT } from '../../lib/i18n';

/** Right-side slide-over. Preferred over a full page navigation for "check one record, then keep
 * working the list" flows — the list stays mounted (filters, scroll position, selection) behind
 * it, so closing the drawer costs nothing. */
export function Drawer({
  open,
  onClose,
  title,
  subtitle,
  children,
  footer,
}: {
  open: boolean;
  onClose: () => void;
  title: React.ReactNode;
  subtitle?: React.ReactNode;
  children: React.ReactNode;
  footer?: React.ReactNode;
}) {
  const t = useT();
  const titleId = useId();
  const panelRef = useRef<HTMLDivElement>(null);
  // Focus moves into the panel when it opens and goes back to what opened it when it closes (a keyboard user is never left behind the page).
  useEffect(() => {
    if (!open) return;
    const opener = document.activeElement as HTMLElement | null;
    panelRef.current?.focus({ preventScroll: true });
    return () => { opener?.focus?.({ preventScroll: true }); };
  }, [open]);
  useEffect(() => {
    if (!open) return;
    function onKeyDown(event: KeyboardEvent) {
      if (event.key === 'Escape') onClose();
    }
    document.addEventListener('keydown', onKeyDown);
    return () => document.removeEventListener('keydown', onKeyDown);
  }, [open, onClose]);

  // Closed, the panel stays mounted for its slide: it is hidden AND inert, so nothing in it can take the focus.
  return (
    <div className={`fixed inset-0 z-[90] ${open ? '' : 'pointer-events-none'}`} aria-hidden={!open} inert={!open}>
      <button
        aria-label={t('Fermer')}
        onClick={onClose}
        className={`absolute inset-0 bg-slate-950/30 backdrop-blur-[1px] transition-opacity duration-200 ${open ? 'opacity-100' : 'opacity-0'}`}
      />
      <div
        ref={panelRef} tabIndex={-1}
        role="dialog" aria-modal="true" aria-labelledby={titleId}
        className={`absolute right-0 top-0 flex h-full w-full max-w-lg flex-col outline-none bg-white dark:bg-slate-900 shadow-2xl shadow-slate-900/20 transition-transform duration-200 ${open ? 'translate-x-0' : 'translate-x-full'}`}
      >
        <div className="flex items-start justify-between gap-4 border-b border-slate-100 dark:border-slate-800 px-6 py-5">
          <div className="min-w-0">
            <h2 id={titleId} className="line-clamp-2 break-words text-base font-bold text-slate-950 dark:text-slate-100">{title}</h2>
            {subtitle && <div className="mt-1 text-xs text-slate-600 dark:text-slate-400">{subtitle}</div>}
          </div>
          <button onClick={onClose} aria-label={t('Fermer')} className="shrink-0 rounded-lg p-1.5 text-slate-600 dark:text-slate-400 hover:bg-slate-100 dark:hover:bg-slate-800 hover:text-slate-600 dark:hover:text-slate-400">
            <X size={17} />
          </button>
        </div>
        <div className="flex-1 overflow-y-auto px-6 py-5">{children}</div>
        {footer && <div className="border-t border-slate-100 dark:border-slate-800 px-6 py-4">{footer}</div>}
      </div>
    </div>
  );
}
