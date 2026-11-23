"use client";

import { AlertCircle, FileText, Upload, X } from 'lucide-react';
import { useId, useRef, useState } from 'react';
import { checkSourceFile, fileTag, formatFileSize, SOURCE_ACCEPT, SOURCE_FORMATS_LABEL } from './source-file';

const button = 'inline-flex min-h-10 items-center justify-center gap-1.5 rounded-lg border border-slate-200 bg-white px-3.5 text-[13px] font-semibold text-slate-700 outline-none transition-colors hover:border-violet-300 hover:text-violet-700 focus-visible:ring-2 focus-visible:ring-violet-400 disabled:opacity-50 motion-reduce:transition-none dark:border-slate-700 dark:bg-slate-900 dark:text-slate-300 dark:hover:border-violet-700 dark:hover:text-violet-300';

/**
 * The optional source document: dropped on the zone or picked from the files. Nothing is uploaded here — the file is only held until the generation is launched, and
 * the zone says so. A refused file (format, empty, over 10 Mo) is explained next to the zone and leaves the previous choice untouched.
 */
export function SourceDropzone({ file, onChange, disabled = false }: { file: File | null; onChange: (file: File | null) => void; disabled?: boolean }) {
  const id = useId();
  const input = useRef<HTMLInputElement>(null);
  const depth = useRef(0);
  const [dragging, setDragging] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const take = (files: FileList | File[] | null | undefined) => {
    const list = files ? Array.from(files) : [];
    if (list.length === 0) return;
    if (list.length > 1) { setError('Importez un seul document à la fois.'); return; }
    const problem = checkSourceFile(list[0]);
    if (problem) { setError(problem); return; }
    setError(null);
    onChange(list[0]);
  };
  const browse = () => input.current?.click();
  const remove = () => { setError(null); onChange(null); if (input.current) input.current.value = ''; };

  const isFiles = (e: React.DragEvent) => Array.from(e.dataTransfer?.types ?? []).includes('Files');
  const dragHandlers = disabled ? {} : {
    onDragEnter: (e: React.DragEvent) => { if (!isFiles(e)) return; e.preventDefault(); depth.current += 1; setDragging(true); },
    onDragOver: (e: React.DragEvent) => { if (!isFiles(e)) return; e.preventDefault(); },
    onDragLeave: (e: React.DragEvent) => { if (!isFiles(e)) return; depth.current = Math.max(0, depth.current - 1); if (depth.current === 0) setDragging(false); },
    onDrop: (e: React.DragEvent) => { if (!isFiles(e)) return; e.preventDefault(); depth.current = 0; setDragging(false); take(e.dataTransfer.files); },
  };

  return (
    <div>
      <div {...dragHandlers} className={`rounded-xl border transition-colors motion-reduce:transition-none ${dragging ? 'border-violet-500 bg-violet-50 dark:border-violet-400 dark:bg-violet-500/10' : file ? 'border-slate-200 bg-white dark:border-slate-700 dark:bg-slate-900' : error ? 'border-dashed border-rose-300 bg-white dark:border-rose-500/50 dark:bg-slate-900' : 'border-dashed border-slate-300 bg-slate-50/60 dark:border-slate-700 dark:bg-slate-900/40'}`}>
        {file ? (
          <div className="flex flex-wrap items-center gap-3 p-3">
            <span aria-hidden className="flex h-11 w-11 shrink-0 flex-col items-center justify-center rounded-lg bg-violet-50 text-violet-700 dark:bg-violet-500/15 dark:text-violet-300"><FileText size={16} /><span className="text-[9px] font-bold leading-none tracking-wide">{fileTag(file)}</span></span>
            <span className="min-w-0 flex-1">
              <span className="block truncate text-sm font-semibold text-slate-900 dark:text-slate-100" title={file.name}>{file.name}</span>
              <span className="block text-xs text-slate-500 dark:text-slate-400">{fileTag(file)} · {formatFileSize(file.size)} · prêt à être envoyé avec votre demande</span>
            </span>
            <span className="flex shrink-0 items-center gap-2">
              <button type="button" onClick={browse} disabled={disabled} className={button}>Remplacer</button>
              <button type="button" onClick={remove} disabled={disabled} aria-label={`Retirer le document ${file.name}`} className={`${button} !px-2.5 hover:!border-rose-300 hover:!text-rose-700`}><X size={15} aria-hidden /><span className="max-sm:sr-only">Retirer</span></button>
            </span>
          </div>
        ) : (
          <div className="flex flex-wrap items-center gap-x-4 gap-y-3 p-3.5">
            <span aria-hidden className="flex h-10 w-10 shrink-0 items-center justify-center rounded-lg bg-white text-slate-500 ring-1 ring-inset ring-slate-200 dark:bg-slate-800 dark:text-slate-400 dark:ring-slate-700"><Upload size={17} /></span>
            <span className="min-w-0 flex-1 basis-48">
              <span className="block text-sm font-medium text-slate-800 dark:text-slate-200">{dragging ? 'Déposez le document pour l’importer' : 'Glissez un document ici'}</span>
              <span id={`${id}-formats`} className="block text-xs text-slate-500 dark:text-slate-400">{SOURCE_FORMATS_LABEL} · 10 Mo maximum</span>
            </span>
            <button type="button" onClick={browse} disabled={disabled} aria-describedby={`${id}-formats`} className={button}>Parcourir mes fichiers</button>
          </div>
        )}
        <input ref={input} type="file" accept={SOURCE_ACCEPT} tabIndex={-1} aria-hidden className="hidden" onChange={(e) => { take(e.target.files); e.target.value = ''; }} />
      </div>
      {error && <p role="alert" className="mt-2 flex items-start gap-1.5 text-[13px] leading-5 text-rose-700 dark:text-rose-400"><AlertCircle size={15} className="mt-0.5 shrink-0" aria-hidden />{error}</p>}
    </div>
  );
}
