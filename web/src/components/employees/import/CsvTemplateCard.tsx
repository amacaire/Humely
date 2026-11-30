'use client';

import { Download } from 'lucide-react';
import { useT } from '../../../lib/i18n';
import { IMPORT_COLUMNS, IMPORT_EXAMPLES, IMPORT_TEMPLATE_FILENAME } from '../../../lib/employee-import-template';

/**
 * The model to download, shown as what it is: a small look at the file (its real header and its two example lines), its name, and one button.
 * Beside the drop zone, lighter than it: it is a help, not the action.
 */
export function CsvTemplateCard({ onDownload }: { onDownload: () => void }) {
  const t = useT();
  const header = IMPORT_COLUMNS.map((column) => column.name);
  return (
    <section aria-labelledby="import-template" className="rounded-2xl border border-slate-200 bg-white p-5 dark:border-slate-700 dark:bg-slate-900">
      <h3 id="import-template" className="text-sm font-semibold text-slate-950 dark:text-slate-100">{t('Pas encore de fichier ?')}</h3>
      <p className="mt-1 text-[13px] leading-5 text-slate-600 dark:text-slate-400">{t('Partez du modèle : les bonnes colonnes, déjà en place, et deux lignes d’exemple à remplacer.')}</p>

      <div aria-hidden className="mt-4 overflow-hidden rounded-lg border border-slate-200 text-[11px] leading-4 dark:border-slate-700">
        <div className="grid grid-cols-[minmax(0,1fr)_max-content_max-content]">
          {header.slice(0, 3).map((name) => <span key={name} className="truncate bg-violet-50 px-2.5 py-1.5 font-semibold text-violet-800 dark:bg-violet-500/15 dark:text-violet-200">{name}</span>)}
          {IMPORT_EXAMPLES.flatMap((example) => example.slice(0, 3).map((cell, i) => <span key={`${example[0]}-${i}`} className="truncate border-t border-slate-100 px-2.5 py-1.5 text-slate-600 dark:border-slate-800 dark:text-slate-400">{cell}</span>))}
        </div>
        <div className="border-t border-slate-100 px-2.5 py-1 text-slate-400 dark:border-slate-800 dark:text-slate-500">{t('+ {count} colonnes facultatives', { count: header.length - 3 })}</div>
      </div>

      <p className="mt-3 text-xs text-slate-500 dark:text-slate-400"><span className="font-medium text-slate-700 dark:text-slate-300">{IMPORT_TEMPLATE_FILENAME}</span> · CSV · {t('s’ouvre dans Excel ou Google Sheets')}</p>
      <button type="button" onClick={onDownload} className="mt-3 inline-flex min-h-11 w-full items-center justify-center gap-2 rounded-xl border border-violet-300 bg-violet-50 px-4 text-sm font-semibold text-violet-800 outline-none hover:bg-violet-100 focus-visible:ring-2 focus-visible:ring-violet-500 dark:border-violet-500/40 dark:bg-violet-500/10 dark:text-violet-200 dark:hover:bg-violet-500/20"><Download size={16} aria-hidden />{t('Télécharger le modèle')}</button>
    </section>
  );
}
