'use client';

import Image from 'next/image';
import { useEffect } from 'react';
import { X } from 'lucide-react';
import { DirectorySelectionPanel } from './DirectorySelectionPanel';

export type Connection = { id: string; tenantId: string; tenantName: string | null };

/** Standalone window for choosing the people to import from a directory (used from the employees section). */
export function DirectorySelectionDialog({ open, onClose, connections, initialConnectionId }: { open: boolean; onClose: () => void; connections: Connection[]; initialConnectionId: string | null }) {
  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => { if (e.key === 'Escape') onClose(); };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [open, onClose]);

  if (!open) return null;

  return (
    <div role="dialog" aria-modal="true" aria-labelledby="picker-title" onMouseDown={(e) => { if (e.target === e.currentTarget) onClose(); }} className="fixed inset-0 z-[100] flex items-center justify-center bg-slate-900/40 p-4 backdrop-blur-sm">
      <div className="flex max-h-[92vh] w-full max-w-5xl flex-col overflow-hidden rounded-3xl bg-white dark:bg-slate-900 shadow-2xl shadow-indigo-900/20">
        <header className="relative shrink-0 overflow-hidden bg-gradient-to-br from-sky-100 via-indigo-50 to-amber-50 px-7 pb-5 pt-6">
          <button type="button" onClick={onClose} aria-label="Fermer" className="absolute right-4 top-4 z-10 flex h-9 w-9 items-center justify-center rounded-full bg-white/80 dark:bg-slate-900 text-slate-500 dark:text-slate-400 shadow-sm outline-none hover:bg-white dark:hover:bg-slate-900 hover:text-slate-800 dark:hover:text-slate-200 focus-visible:ring-2 focus-visible:ring-violet-400"><X size={17} aria-hidden /></button>
          <div className="relative flex items-end gap-4 pr-10">
            <Image src="/brand/mascot/mascot-wave-hq.png" alt="" width={274} height={356} unoptimized className="-mb-2 h-20 w-auto shrink-0 drop-shadow-lg" />
            <div className="min-w-0 pb-1">
              <h2 id="picker-title" className="text-xl font-bold tracking-tight text-slate-900 dark:text-slate-100">Choisir les collaborateurs à importer</h2>
              <p className="mt-1 text-sm text-slate-600 dark:text-slate-400">Seules les personnes cochées entrent dans Humely.</p>
            </div>
          </div>
        </header>
        <DirectorySelectionPanel connections={connections} initialConnectionId={initialConnectionId} />
      </div>
    </div>
  );
}
