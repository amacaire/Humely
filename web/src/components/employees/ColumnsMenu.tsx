"use client";

import { Columns3 } from 'lucide-react';
import { useEffect, useRef, useState } from 'react';
import { useT } from '../../lib/i18n';
import { COLUMN_LABELS, type OptionalColumn } from './useEmployeeColumns';

/** A small checklist popover: choose which optional columns the table shows. */
export function ColumnsMenu({ columns, onToggle, available }: { columns: Record<OptionalColumn, boolean>; onToggle: (column: OptionalColumn) => void; available: OptionalColumn[] }) {
  const t = useT();
  const [open, setOpen] = useState(false);
  const ref = useRef<HTMLDivElement>(null);
  useEffect(() => {
    if (!open) return;
    const onDown = (e: MouseEvent) => { if (!ref.current?.contains(e.target as Node)) setOpen(false); };
    const onKey = (e: KeyboardEvent) => { if (e.key === 'Escape') setOpen(false); };
    document.addEventListener('mousedown', onDown);
    document.addEventListener('keydown', onKey);
    return () => { document.removeEventListener('mousedown', onDown); document.removeEventListener('keydown', onKey); };
  }, [open]);
  return (
    <div ref={ref} className="relative hidden md:block">
      <button type="button" aria-haspopup="true" aria-expanded={open} onClick={() => setOpen((v) => !v)} className="inline-flex h-11 items-center gap-1.5 rounded-xl border border-slate-200 bg-white px-3 text-sm font-medium text-slate-700 outline-none transition-colors hover:bg-slate-50 focus-visible:ring-2 focus-visible:ring-violet-400/40 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-200 dark:hover:bg-slate-800"><Columns3 size={14} aria-hidden />{t('Colonnes')}</button>
      {open && (
        <div role="group" aria-label={t('Colonnes affichées')} className="absolute right-0 z-20 mt-1.5 w-56 rounded-xl border border-slate-200 bg-white p-2 shadow-lg dark:border-slate-700 dark:bg-slate-900">
          {available.map((column) => (
            <label key={column} className="flex min-h-9 cursor-pointer items-center gap-2.5 rounded-lg px-2.5 text-sm text-slate-700 hover:bg-slate-50 dark:text-slate-200 dark:hover:bg-slate-800">
              <input type="checkbox" checked={columns[column]} onChange={() => onToggle(column)} className="h-4 w-4 rounded border-slate-300 text-violet-600 focus:ring-violet-400" />
              {t(COLUMN_LABELS[column])}
            </label>
          ))}
        </div>
      )}
    </div>
  );
}
