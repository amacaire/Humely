"use client";

import { useRouter } from 'next/navigation';
import { useEffect, useState } from 'react';
import { ConfirmDialog } from '../ui/ConfirmDialog';
import { useT } from '../../lib/i18n';

/** Warns before leaving the page (reload / close / external link) while there are unsaved changes. */
export function useUnsavedChangesWarning(dirty: boolean) {
  useEffect(() => {
    if (!dirty) return;
    const onBeforeUnload = (event: BeforeUnloadEvent) => { event.preventDefault(); event.returnValue = ''; };
    window.addEventListener('beforeunload', onBeforeUnload);
    return () => window.removeEventListener('beforeunload', onBeforeUnload);
  }, [dirty]);
}

/**
 * The same warning for a link inside the app (the settings menu, the sidebar…): Next's client-side navigation never fires
 * `beforeunload`, so a click would silently drop the staged changes. Caught on `document`, in the capture phase — before the
 * link's own handler — and handed to `onLeave` with the destination. New tabs, downloads, external links (left to
 * `beforeunload`) and anchors on the same page are not intercepted. Not covered: the browser's Back button.
 */
export function useInAppLeaveGuard(dirty: boolean, onLeave: (href: string) => void) {
  useEffect(() => {
    if (!dirty) return;
    function onClick(event: MouseEvent) {
      if (event.button !== 0 || event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) return;
      const anchor = (event.target as Element | null)?.closest?.('a[href]') as HTMLAnchorElement | null;
      if (!anchor || anchor.target === '_blank' || anchor.hasAttribute('download')) return;
      const url = new URL(anchor.href, window.location.href);
      if (url.origin !== window.location.origin) return;
      if (url.pathname === window.location.pathname && url.search === window.location.search) return;
      event.preventDefault();
      event.stopPropagation();
      onLeave(`${url.pathname}${url.search}${url.hash}`);
    }
    document.addEventListener('click', onClick, true);
    return () => document.removeEventListener('click', onClick, true);
  }, [dirty, onLeave]);
}

/**
 * Sticky "Enregistrer" bar for a settings page. Changes are only STAGED in the page until this button is pressed; "Annuler"
 * drops every staged change (nothing was sent to the server). It appears only while there is something to save, and leaving
 * the page meanwhile — by a link in the app or by closing the tab — asks first. `error`: what must be fixed first — said in
 * the bar, and "Enregistrer" stays disabled until then.
 */
export function SaveBar({ dirty, saving, summary, onSave, onCancel, error }: { dirty: boolean; saving: boolean; summary?: string[]; onSave: () => void; onCancel: () => void; error?: string | null }) {
  const t = useT();
  const router = useRouter();
  const [leavingTo, setLeavingTo] = useState<string | null>(null);
  useUnsavedChangesWarning(dirty);
  useInAppLeaveGuard(dirty, setLeavingTo);
  if (!dirty) return null;
  return (
    <>
      <div role="region" aria-label={t('Enregistrer les modifications')} className="sticky bottom-4 z-30 w-full">
        <div className="flex flex-wrap items-center gap-3 rounded-2xl border border-slate-200 bg-white/95 px-5 py-3.5 shadow-xl shadow-slate-900/10 backdrop-blur dark:border-slate-700 dark:bg-slate-900/95 dark:shadow-black/30">
          <div className="min-w-0 flex-1" aria-live="polite">
            <p className="text-sm font-semibold text-slate-900 dark:text-slate-100">{t('Modifications non enregistrées')}</p>
            {error ? <p className="mt-0.5 text-xs font-medium text-rose-600 dark:text-rose-400">{error}</p> : summary && summary.length > 0 && <p className="mt-0.5 truncate text-xs text-slate-500 dark:text-slate-400">{summary.join(' · ')}</p>}
          </div>
          <button type="button" onClick={onCancel} disabled={saving} className="min-h-10 rounded-xl border border-slate-200 px-4 text-sm font-semibold text-slate-700 hover:bg-slate-50 disabled:opacity-50 dark:border-slate-700 dark:text-slate-300 dark:hover:bg-slate-800">{t('Annuler')}</button>
          <button type="button" onClick={onSave} disabled={saving || Boolean(error)} className="min-h-10 rounded-xl bg-slate-950 px-5 text-sm font-semibold text-white hover:bg-slate-800 disabled:opacity-50 dark:bg-violet-600 dark:hover:bg-violet-500">{saving ? t('Enregistrement…') : t('Enregistrer')}</button>
        </div>
      </div>
      <ConfirmDialog
        open={leavingTo !== null}
        onClose={() => setLeavingTo(null)}
        onConfirm={() => { const href = leavingTo; setLeavingTo(null); if (href) router.push(href); }}
        title={t('Quitter sans enregistrer ?')}
        description={summary && summary.length > 0 ? t('Modifié : {fields}.', { fields: summary.join(', ') }) : undefined}
        consequences={[t('Les modifications de cette page n’ont pas été enregistrées : elles seront perdues.')]}
        confirmLabel={t('Quitter sans enregistrer')}
        tone="warning"
      />
    </>
  );
}
