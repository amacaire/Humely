"use client";

import Link from 'next/link';
import { ChevronDown, Compass, LogOut, Settings } from 'lucide-react';
import { useEffect, useId, useRef, useState } from 'react';
import { UserAvatar } from '../UserAvatar';
import { ROLE_LABELS } from '../RoleBadge';
import { useProductTour } from '../tour/ProductTour';
import { useT } from '../../lib/i18n';

/**
 * The signed-in person's button at the right of the top bar. It opens a small menu with their PERSONAL settings and the sign-out —
 * organization settings live under "Configuration" and never appear here. Closes on Escape, on an outside click and on navigation.
 */
export function UserMenu({ name, role, avatarDataUrl, onLogout }: { name: string; role?: string; avatarDataUrl?: string | null; onLogout: () => void }) {
  const t = useT();
  const [open, setOpen] = useState(false);
  const rootRef = useRef<HTMLDivElement>(null);
  const triggerRef = useRef<HTMLButtonElement>(null);
  const menuId = useId();
  const roleLabel = role ? t(ROLE_LABELS[role] ?? role) : '';
  const tour = useProductTour();

  useEffect(() => {
    if (!open) return;
    const onPointer = (event: PointerEvent) => { if (rootRef.current && !rootRef.current.contains(event.target as Node)) setOpen(false); };
    const onKey = (event: KeyboardEvent) => { if (event.key === 'Escape') { setOpen(false); triggerRef.current?.focus(); } };
    document.addEventListener('pointerdown', onPointer);
    document.addEventListener('keydown', onKey);
    return () => { document.removeEventListener('pointerdown', onPointer); document.removeEventListener('keydown', onKey); };
  }, [open]);

  const itemClass = 'flex w-full items-center gap-2.5 rounded-lg px-3 py-2 text-left text-[13px] font-medium text-slate-700 outline-none transition-colors hover:bg-slate-50 focus-visible:bg-slate-50 focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-violet-400 dark:text-slate-300 dark:hover:bg-slate-800 dark:focus-visible:bg-slate-800';

  return (
    <div ref={rootRef} className="relative">
      <button
        ref={triggerRef}
        type="button"
        onClick={() => setOpen((v) => !v)}
        aria-haspopup="menu"
        aria-expanded={open}
        aria-controls={open ? menuId : undefined}
        className={`flex items-center gap-2 rounded-full border py-1 pl-1 pr-2 outline-none transition-colors focus-visible:ring-2 focus-visible:ring-violet-400 sm:pr-2.5 ${open ? 'border-slate-300 bg-slate-100 dark:border-slate-600 dark:bg-slate-800' : 'border-slate-200 bg-white hover:bg-slate-50 dark:border-slate-700 dark:bg-slate-900 dark:hover:bg-slate-800'}`}
      >
        {/* The name is the button's accessible name (it is what is shown from md up, and spoken always); the initials only repeat it. */}
        <span aria-hidden className="contents"><UserAvatar name={name || '?'} avatarDataUrl={avatarDataUrl} size="sm" className="bg-gradient-to-br from-violet-500 to-indigo-600 text-white" /></span>
        <span className="sr-only">{t('Menu utilisateur :')} </span>
        <span className="sr-only max-w-[140px] truncate text-xs font-semibold text-slate-800 md:not-sr-only md:block dark:text-slate-200">{name}</span>
        <ChevronDown size={14} aria-hidden className={`shrink-0 text-slate-400 transition-transform motion-reduce:transition-none ${open ? 'rotate-180' : ''}`} />
      </button>

      {open && (
        <div id={menuId} role="menu" aria-label={t('Menu utilisateur')} className="absolute right-0 top-[calc(100%+8px)] z-40 w-64 overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-xl shadow-slate-900/10 dark:border-slate-700 dark:bg-slate-900 dark:shadow-black/30">
          <div className="flex items-center gap-3 border-b border-slate-100 px-4 py-3.5 dark:border-slate-800">
            <UserAvatar name={name || '?'} avatarDataUrl={avatarDataUrl} size="md" className="bg-slate-100 text-slate-600 dark:bg-slate-800 dark:text-slate-300" />
            <span className="min-w-0"><span className="block truncate text-sm font-bold text-slate-900 dark:text-slate-100">{name}</span>{roleLabel && <span className="block truncate text-xs text-slate-400 dark:text-slate-500">{roleLabel}</span>}</span>
          </div>
          <div className="p-1.5">
            <Link role="menuitem" href="/settings/account/profile" onClick={() => setOpen(false)} className={itemClass}><Settings size={15} aria-hidden className="text-slate-400" />{t('Paramètres du compte')}</Link>
            {tour.available && <button type="button" role="menuitem" onClick={() => { setOpen(false); tour.start(); }} className={itemClass}><Compass size={15} aria-hidden className="text-slate-400" />{t('Revoir la visite guidée')}</button>}
          </div>
          <div className="border-t border-slate-100 p-1.5 dark:border-slate-800">
            <button type="button" role="menuitem" onClick={() => { setOpen(false); onLogout(); }} className={itemClass}><LogOut size={15} aria-hidden className="text-slate-400" /><span className="text-[13px] font-medium">{t('Se déconnecter')}</span></button>
          </div>
        </div>
      )}
    </div>
  );
}
