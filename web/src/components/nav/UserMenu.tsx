"use client";

import Link from 'next/link';
import { ChevronDown, Compass, LogOut, UserRound } from 'lucide-react';
import { useEffect, useId, useRef, useState, type KeyboardEvent } from 'react';
import { UserAvatar } from '../UserAvatar';
import { ROLE_LABELS } from '../RoleBadge';
import { useProductTour } from '../tour/ProductTour';
import { useT } from '../../lib/i18n';
import { POPOVER } from './topbar-styles';

/**
 * The signed-in person's button at the right of the top bar. It opens a small menu with their PERSONAL settings and the sign-out —
 * organization settings live under "Configuration" and never appear here. Closes on Escape (the focus goes back to the button), on an
 * outside click, when the focus leaves it and on navigation. As a menu, it is walked with the arrows: Down/Up move, Home/End jump.
 */
export function UserMenu({ name, role, avatarDataUrl, onLogout }: { name: string; role?: string; avatarDataUrl?: string | null; onLogout: () => void }) {
  const t = useT();
  const [open, setOpen] = useState(false);
  const rootRef = useRef<HTMLDivElement>(null);
  const triggerRef = useRef<HTMLButtonElement>(null);
  const menuRef = useRef<HTMLDivElement>(null);
  const menuId = useId();
  const roleLabel = role ? t(ROLE_LABELS[role] ?? role) : '';
  const tour = useProductTour();

  useEffect(() => {
    if (!open) return;
    // Opened: the first entry takes the focus, so the menu can be walked at once from the keyboard.
    requestAnimationFrame(() => menuRef.current?.querySelector<HTMLElement>('[role="menuitem"]')?.focus());
    const onPointer = (event: PointerEvent) => { if (rootRef.current && !rootRef.current.contains(event.target as Node)) setOpen(false); };
    const onKey = (event: globalThis.KeyboardEvent) => { if (event.key === 'Escape') { setOpen(false); triggerRef.current?.focus(); } };
    document.addEventListener('pointerdown', onPointer);
    document.addEventListener('keydown', onKey);
    return () => { document.removeEventListener('pointerdown', onPointer); document.removeEventListener('keydown', onKey); };
  }, [open]);

  function onMenuKeyDown(event: KeyboardEvent<HTMLDivElement>) {
    const items = Array.from(menuRef.current?.querySelectorAll<HTMLElement>('[role="menuitem"]') ?? []);
    if (items.length === 0) return;
    const index = items.indexOf(document.activeElement as HTMLElement);
    const go = (i: number) => { event.preventDefault(); items[(i + items.length) % items.length].focus(); };
    if (event.key === 'ArrowDown') go(index + 1);
    else if (event.key === 'ArrowUp') go(index - 1);
    else if (event.key === 'Home') go(0);
    else if (event.key === 'End') go(items.length - 1);
  }

  const itemClass = 'flex min-h-10 w-full items-center gap-3 rounded-lg px-3 text-left text-[13px] font-medium text-slate-700 outline-none transition-colors hover:bg-slate-100/70 focus-visible:bg-slate-100 focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-violet-400 motion-reduce:transition-none max-md:min-h-11 dark:text-slate-200 dark:hover:bg-slate-800/70 dark:focus-visible:bg-slate-800';
  const iconClass = 'shrink-0 text-slate-500 dark:text-slate-400';

  return (
    <div ref={rootRef} className="relative" onBlur={(e) => { if (open && !rootRef.current?.contains(e.relatedTarget as Node | null) && e.relatedTarget) setOpen(false); }}>
      <button
        ref={triggerRef}
        type="button"
        onClick={() => setOpen((v) => !v)}
        aria-haspopup="menu"
        aria-expanded={open}
        aria-controls={open ? menuId : undefined}
        className="flex h-10 items-center gap-2 rounded-lg py-1 pl-1 pr-2 outline-none transition-colors duration-150 hover:bg-slate-100 focus-visible:ring-2 focus-visible:ring-violet-400 aria-expanded:bg-slate-100 motion-reduce:transition-none dark:hover:bg-slate-800 dark:aria-expanded:bg-slate-800"
      >
        {/* The name is the button's accessible name (it is what is shown from md up, and spoken always); the initials only repeat it. */}
        <span aria-hidden className="contents"><UserAvatar name={name || '?'} avatarDataUrl={avatarDataUrl} size="sm" className="bg-violet-100 text-violet-700 dark:bg-violet-500/20 dark:text-violet-200" /></span>
        <span className="sr-only">{t('Menu utilisateur :')} </span>
        <span className="sr-only max-w-[150px] truncate text-[13px] font-medium text-slate-800 md:not-sr-only md:block dark:text-slate-100">{name}</span>
        <ChevronDown size={14} strokeWidth={2} aria-hidden className={`shrink-0 text-slate-400 transition-transform duration-200 motion-reduce:transition-none dark:text-slate-500 ${open ? 'rotate-180' : ''}`} />
      </button>

      {open && (
        <div ref={menuRef} id={menuId} role="menu" aria-label={t('Menu utilisateur')} onKeyDown={onMenuKeyDown} className={`${POPOVER} lx-panel-in absolute right-0 top-[calc(100%+8px)] z-40 w-64 overflow-hidden`}>
          <div className="flex items-center gap-3 border-b border-slate-100 px-4 py-3.5 dark:border-slate-800">
            <UserAvatar name={name || '?'} avatarDataUrl={avatarDataUrl} size="md" className="bg-violet-100 text-violet-700 dark:bg-violet-500/20 dark:text-violet-200" />
            <span className="min-w-0"><span className="block truncate text-sm font-semibold text-slate-900 dark:text-slate-100">{name}</span>{roleLabel && <span className="block truncate text-xs text-slate-500 dark:text-slate-400">{roleLabel}</span>}</span>
          </div>
          <div className="p-1.5">
            <Link role="menuitem" href="/settings/account/profile" onClick={() => setOpen(false)} className={itemClass}><UserRound size={16} strokeWidth={1.75} aria-hidden className={iconClass} />{t('Paramètres du compte')}</Link>
            {tour.available && <button type="button" role="menuitem" onClick={() => { setOpen(false); tour.start(); }} className={itemClass}><Compass size={16} strokeWidth={1.75} aria-hidden className={iconClass} />{t('Revoir la visite guidée')}</button>}
          </div>
          <div className="border-t border-slate-100 p-1.5 dark:border-slate-800">
            <button type="button" role="menuitem" onClick={() => { setOpen(false); onLogout(); }} className={itemClass}><LogOut size={16} strokeWidth={1.75} aria-hidden className={iconClass} />{t('Se déconnecter')}</button>
          </div>
        </div>
      )}
    </div>
  );
}
