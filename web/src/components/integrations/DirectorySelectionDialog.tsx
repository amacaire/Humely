'use client';

import { useEffect, useId } from 'react';
import { Lock, ShieldCheck, UserCheck, Users, X } from 'lucide-react';
import { useT } from '../../lib/i18n';
import { DirectorySelectionPanel } from './DirectorySelectionPanel';
import { DIRECTORY_PROVIDERS, providerOf, type DirectoryConnection } from './directory-providers';

export type Connection = DirectoryConnection;

/**
 * Choosing the people to import from the organisation's directory. Same frame as the quick-start dialog: a full-height sheet on a phone, a centred
 * panel on a screen, and on the left the rules of the import (what is read, what is not, what happens to people already here). The list and the
 * import button live in DirectorySelectionPanel, which the quick start uses as well.
 */
export function DirectorySelectionDialog({ open, onClose, connections, initialConnectionId }: { open: boolean; onClose: () => void; connections: Connection[]; initialConnectionId: string | null }) {
  const t = useT();
  const titleId = useId();

  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => { if (e.key === 'Escape') onClose(); };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [open, onClose]);

  if (!open) return null;
  const initial = connections.find((c) => c.id === initialConnectionId) ?? connections[0];
  const info = DIRECTORY_PROVIDERS[providerOf(initial)];
  const mixed = new Set(connections.map(providerOf)).size > 1;

  return (
    <div onMouseDown={(e) => { if (e.target === e.currentTarget) onClose(); }} className="fixed inset-0 z-[100] flex items-stretch justify-center bg-slate-950/50 motion-safe:animate-[login-in_200ms_ease-out_both] sm:items-center sm:p-4">
      <div role="dialog" aria-modal="true" aria-labelledby={titleId} className="flex h-dvh w-full flex-col overflow-hidden bg-white text-slate-900 shadow-2xl shadow-slate-950/30 sm:h-[min(720px,calc(100dvh-2rem))] sm:max-w-[980px] sm:rounded-2xl md:flex-row dark:bg-slate-900 dark:text-slate-100">
        <aside className="shrink-0 border-b border-slate-200 bg-slate-50 px-5 py-4 md:flex md:w-[264px] md:flex-col md:border-b-0 md:border-r md:px-6 md:py-7 dark:border-slate-800 dark:bg-slate-950/40">
          <div className="flex items-start justify-between gap-3">
            <div className="min-w-0">
              <p className="text-xs font-semibold uppercase tracking-[0.12em] text-violet-700 dark:text-violet-300">{mixed ? t('Vos annuaires') : info.label}</p>
              <h2 id={titleId} className="mt-1 text-lg font-semibold tracking-tight text-slate-950 dark:text-white">{t('Choisir les collaborateurs')}</h2>
            </div>
            <button type="button" onClick={onClose} aria-label={t('Fermer')} className="-mr-1 flex h-10 w-10 shrink-0 items-center justify-center rounded-lg text-slate-500 outline-none hover:bg-slate-200/70 hover:text-slate-900 focus-visible:ring-2 focus-visible:ring-violet-500 md:hidden dark:text-slate-400 dark:hover:bg-slate-800"><X size={17} aria-hidden /></button>
          </div>
          <p className="mt-2 hidden text-[13px] leading-5 text-slate-500 md:block dark:text-slate-400">{t('Seules les personnes que vous cochez entrent dans Humely.')}</p>

          <div className="mt-7 hidden space-y-4 md:block">
            <p className="text-xs font-semibold text-slate-900 dark:text-slate-100">{t('Ce que Humely lit')}</p>
            <ul className="space-y-2.5 text-xs leading-5 text-slate-600 dark:text-slate-400">
              <li className="flex gap-2.5"><UserCheck size={14} aria-hidden className="mt-0.5 shrink-0 text-violet-600 dark:text-violet-400" />{t(info.reads)}</li>
              <li className="flex gap-2.5"><Lock size={14} aria-hidden className="mt-0.5 shrink-0 text-violet-600 dark:text-violet-400" />{t(info.neverReads)}</li>
              <li className="flex gap-2.5"><ShieldCheck size={14} aria-hidden className="mt-0.5 shrink-0 text-violet-600 dark:text-violet-400" />{t('Aucun mot de passe demandé ni conservé.')}</li>
            </ul>
            <div className="border-t border-slate-200 pt-4 dark:border-slate-800">
              <p className="text-xs font-semibold text-slate-900 dark:text-slate-100">{t('Déjà dans Humely')}</p>
              <p className="mt-1.5 flex items-start gap-2 text-xs leading-5 text-slate-600 dark:text-slate-400"><Users size={14} aria-hidden className="mt-0.5 shrink-0 text-slate-400" />{t('Une personne déjà présente n’est pas recréée. Un ancien employé est restauré avec son historique.')}</p>
            </div>
          </div>
        </aside>

        <div className="relative flex min-h-0 min-w-0 flex-1 flex-col">
          <button type="button" onClick={onClose} aria-label={t('Fermer')} className="absolute right-4 top-4 z-10 hidden h-10 w-10 items-center justify-center rounded-lg text-slate-500 outline-none hover:bg-slate-100 hover:text-slate-900 focus-visible:ring-2 focus-visible:ring-violet-500 md:flex dark:text-slate-400 dark:hover:bg-slate-800 dark:hover:text-slate-100"><X size={17} aria-hidden /></button>
          <DirectorySelectionPanel connections={connections} initialConnectionId={initialConnectionId} />
        </div>
      </div>
    </div>
  );
}
