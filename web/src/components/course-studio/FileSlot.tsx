"use client";

import { FileText, Loader2, Trash2, Upload } from 'lucide-react';
import { useRef, useState } from 'react';
import { HttpError } from '../../lib/api';
import { formatFileSize } from '../../lib/course-embed';
import type { TrainingScopeConfig } from '../../lib/training-scope';
import { errorClass, hintClass, labelClass } from './field-styles';
import { uploadCourseFile, type UploadedFile } from './course-files';

const button = 'inline-flex min-h-9 items-center gap-1.5 rounded-lg border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 px-3 text-xs font-semibold text-slate-600 dark:text-slate-400 outline-none hover:bg-slate-50 dark:hover:bg-slate-800 focus-visible:ring-2 focus-visible:ring-violet-400 disabled:opacity-40';

/** One uploadable file of a content (the PDF, the video, its subtitles): what is there now, send, replace or remove. The browser only does a first,
 * friendly size check — the API decides (the file's own bytes) and its message is shown as is. */
export function FileSlot({ id, label, kind, accept, maxBytes, current, hint, scope, trainingId, onUploaded, onRemove, openUrl }: {
  id: string; label: string; kind: UploadedFile['kind']; accept: string; maxBytes: number;
  current: { name: string; size: number } | null; hint?: string; scope: TrainingScopeConfig; trainingId: string;
  onUploaded: (file: UploadedFile) => void; onRemove: () => void; openUrl?: string;
}) {
  const input = useRef<HTMLInputElement>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const pick = async (file: File | undefined) => {
    if (!file) return;
    setError(null);
    if (file.size > maxBytes) { setError(`Fichier trop volumineux (${formatFileSize(maxBytes)} maximum).`); return; }
    setBusy(true);
    try { onUploaded(await uploadCourseFile(scope, trainingId, kind, file)); }
    catch (cause) { setError(cause instanceof HttpError ? cause.message : 'Le fichier n’a pas pu être importé. Réessayez.'); }
    finally { setBusy(false); }
  };

  return (
    <div>
      <span className={labelClass} id={`${id}-label`}>{label}</span>
      <div className="mt-1.5 flex flex-wrap items-center gap-2.5 rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-3">
        {current ? (
          <>
            <FileText size={18} className="shrink-0 text-slate-400" aria-hidden />
            <span className="min-w-0 flex-1 truncate text-sm text-slate-800 dark:text-slate-200">{openUrl ? <a href={openUrl} target="_blank" rel="noopener noreferrer" className="hover:underline">{current.name}</a> : current.name}{current.size > 0 && <span className="ml-2 text-xs text-slate-400">{formatFileSize(current.size)}</span>}</span>
          </>
        ) : <span className="flex-1 text-sm text-slate-400 dark:text-slate-500">Aucun fichier</span>}
        <button type="button" className={button} disabled={busy} onClick={() => input.current?.click()} aria-labelledby={`${id}-label`}>
          {busy ? <Loader2 size={13} className="animate-spin" aria-hidden /> : <Upload size={13} aria-hidden />}{busy ? 'Importation…' : current ? 'Remplacer' : 'Importer'}
        </button>
        {current && !busy && <button type="button" className={button} onClick={onRemove}><Trash2 size={13} aria-hidden />Retirer</button>}
        <input ref={input} id={id} type="file" accept={accept} className="hidden" onChange={(e) => { const file = e.target.files?.[0]; e.target.value = ''; void pick(file); }} />
      </div>
      {error ? <p role="alert" className={errorClass}>{error}</p> : hint ? <p className={hintClass}>{hint}</p> : null}
    </div>
  );
}
