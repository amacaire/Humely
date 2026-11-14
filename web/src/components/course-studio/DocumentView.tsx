"use client";

import { Download, ExternalLink, FileText } from 'lucide-react';
import type { DocumentItem } from '../../lib/course-content';
import { formatFileSize } from '../../lib/course-embed';
import { useCourseFileUrl } from './course-files';

const primary = 'inline-flex min-h-10 items-center gap-2 rounded-full bg-slate-950 px-5 text-sm font-semibold text-white outline-none transition-opacity hover:bg-slate-800 focus-visible:ring-2 focus-visible:ring-violet-400';
const secondary = 'inline-flex min-h-10 items-center gap-2 rounded-full border border-slate-200 bg-white px-5 text-sm font-semibold text-slate-700 outline-none transition-colors hover:border-violet-300 hover:bg-violet-50 focus-visible:ring-2 focus-visible:ring-violet-400 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-200 dark:hover:bg-slate-800';

/** A PDF to read: the title, what it is for, then open it (in a new tab, the browser's own viewer) or save it. The file comes through the learner's
 * own link, or a short-lived address in the studio — never a public address. */
export function DocumentView({ item, player = false }: { item: DocumentItem; player?: boolean }) {
  const openUrl = useCourseFileUrl(item.assetId);
  const downloadUrl = useCourseFileUrl(item.assetId, true);
  return (
    <div className="space-y-5">
      <div>
        <span className="mb-3 inline-flex items-center gap-1.5 rounded-full bg-blue-50 px-2.5 py-1 text-[11px] font-bold uppercase tracking-wide text-blue-700"><FileText size={12} aria-hidden />Document</span>
        {item.title && <h2 className={`font-bold leading-tight text-slate-950 dark:text-slate-100 ${player ? 'text-2xl sm:text-3xl' : 'text-xl'}`}>{item.title}</h2>}
      </div>
      {item.description && <p className={`whitespace-pre-line text-slate-700 dark:text-slate-300 ${player ? 'text-lg leading-8' : 'text-[15px] leading-7'}`}>{item.description}</p>}
      <div className="rounded-2xl border border-slate-200 bg-white p-4 dark:border-slate-800 dark:bg-slate-900">
        {item.assetId ? (
          <>
            <div className="flex items-center gap-3">
              <span className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl bg-rose-50 text-rose-600" aria-hidden><FileText size={20} /></span>
              <div className="min-w-0">
                <p className="truncate text-sm font-semibold text-slate-900 dark:text-slate-100">{item.fileName || 'Document.pdf'}</p>
                <p className="text-xs text-slate-500 dark:text-slate-400">PDF{item.fileSize > 0 ? ` · ${formatFileSize(item.fileSize)}` : ''}</p>
              </div>
            </div>
            <div className="mt-4 flex flex-wrap gap-2.5">
              {openUrl ? <a href={openUrl} target="_blank" rel="noopener noreferrer" className={primary}><ExternalLink size={15} aria-hidden />Ouvrir le document</a> : <span className={`${primary} opacity-40`} aria-busy="true">Chargement…</span>}
              {downloadUrl && <a href={downloadUrl} download className={secondary}><Download size={15} aria-hidden />Télécharger</a>}
            </div>
          </>
        ) : (
          <p className="text-sm text-slate-500 dark:text-slate-400">Aucun fichier n’a encore été importé pour ce document.</p>
        )}
      </div>
    </div>
  );
}
