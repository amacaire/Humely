"use client";

import { X } from 'lucide-react';
import { useEffect, useRef, type ReactNode } from 'react';
import { useT } from '../../lib/i18n';

/**
 * Left slide-over holding the same navigation as the desktop sidebar. Below `lg` there is no permanent sidebar, so
 * this is the ONLY way to navigate: it must be reachable by keyboard, closable with Escape / backdrop / the close
 * button, and must not let the page scroll behind it.
 */
export function MobileNavDrawer({ open, onClose, children }: { open: boolean; onClose: () => void; children: ReactNode }) {
  const t = useT();
  const closeRef = useRef<HTMLButtonElement>(null);

  useEffect(() => {
    if (!open) return;
    const onKey = (event: KeyboardEvent) => event.key === 'Escape' && onClose();
    document.addEventListener('keydown', onKey);
    const previous = document.body.style.overflow;
    // Whatever opened the drawer (the menu button) gets the focus back when it closes, so a keyboard user does not start again from the top of the page.
    const opener = document.activeElement as HTMLElement | null;
    document.body.style.overflow = 'hidden';
    closeRef.current?.focus();
    return () => {
      document.removeEventListener('keydown', onKey);
      document.body.style.overflow = previous;
      opener?.focus?.();
    };
  }, [open, onClose]);

  return (
    <div className={`fixed inset-0 z-[80] lg:hidden ${open ? '' : 'pointer-events-none'}`} aria-hidden={!open} {...(open ? {} : { inert: true })}>
      <button type="button" tabIndex={-1} aria-label={t('Fermer le menu')} onClick={onClose} className={`absolute inset-0 bg-slate-950/40 transition-opacity duration-200 motion-reduce:transition-none ${open ? 'opacity-100' : 'opacity-0'}`} />
      <div
        role="dialog"
        aria-modal="true"
        aria-label={t('Menu de navigation')}
        className={`absolute inset-y-0 left-0 flex w-[290px] max-w-[86vw] flex-col bg-white shadow-2xl shadow-slate-900/20 transition-transform duration-200 motion-reduce:transition-none dark:bg-slate-900 dark:shadow-black/40 ${open ? 'translate-x-0' : '-translate-x-full'}`}
      >
        <button ref={closeRef} type="button" onClick={onClose} aria-label={t('Fermer le menu')} className="absolute right-3 top-4 z-10 flex h-9 w-9 items-center justify-center rounded-lg text-slate-400 outline-none hover:bg-slate-100 hover:text-slate-700 focus-visible:ring-2 focus-visible:ring-violet-400 dark:hover:bg-slate-800 dark:hover:text-slate-200">
          <X size={18} aria-hidden />
        </button>
        {children}
      </div>
    </div>
  );
}
