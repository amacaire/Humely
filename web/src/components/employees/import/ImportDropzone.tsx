'use client';

import { useRef, useState } from 'react';
import { AlertTriangle, ArrowUp, FileText, Loader2, RefreshCw, Trash2 } from 'lucide-react';
import { useT } from '../../../lib/i18n';
import { formatBytes, MAX_ROWS, type FileProblem } from '../../../lib/employee-import-flow';

export type SelectedFile = { name: string; size: number; rows: number; note: string };

/** A sheet of rows with an arrow: what is about to be imported. It rises a little when a file is over the zone. */
function SheetIllustration({ lifted }: { lifted: boolean }) {
  return (
    <svg viewBox="0 0 96 96" width="88" height="88" aria-hidden focusable="false" className={`transition-transform duration-200 motion-reduce:transition-none ${lifted ? '-translate-y-1.5' : ''}`}>
      <rect x="18" y="8" width="52" height="68" rx="8" className="fill-white stroke-slate-300 dark:fill-slate-900 dark:stroke-slate-600" strokeWidth="1.5" />
      <rect x="25" y="17" width="38" height="8" rx="2.5" className="fill-violet-200 dark:fill-violet-500/40" />
      {[33, 43, 53, 63].map((y, i) => (
        <g key={y}>
          <rect x="25" y={y} width="12" height="5" rx="2" className="fill-slate-200 dark:fill-slate-700" />
          <rect x="41" y={y} width={i % 2 ? 14 : 22} height="5" rx="2" className="fill-slate-200 dark:fill-slate-700" />
        </g>
      ))}
      <circle cx="66" cy="68" r="15" className="fill-violet-600 dark:fill-violet-500" />
      <path d="M66 75V62m0 0-5.5 5.5M66 62l5.5 5.5" className="stroke-white" strokeWidth="2.6" strokeLinecap="round" strokeLinejoin="round" fill="none" />
    </svg>
  );
}

/**
 * The centre of the first step. One zone, six states: nothing chosen, a file over it (drop it), a file chosen (what it is, replace, remove, analyse),
 * a file refused (why, and what to do), the analysis running, and the API's own refusal. A file is chosen by dropping it or by the button, and the
 * button is a real button for the keyboard. The analysis is one request: it says so, with no invented progress.
 */
export function ImportDropzone({ file, problem, analysing, onFile, onClear, onAnalyse }: { file: SelectedFile | null; problem: FileProblem | null; analysing: boolean; onFile: (file: File) => void; onClear: () => void; onAnalyse: () => void }) {
  const t = useT();
  const input = useRef<HTMLInputElement>(null);
  const [depth, setDepth] = useState(0);
  const over = depth > 0;
  const hasFiles = (event: React.DragEvent) => Array.from(event.dataTransfer.types).includes('Files');
  const choose = () => input.current?.click();

  const handlers = analysing ? {} : {
    onDragEnter: (event: React.DragEvent) => { if (hasFiles(event)) { event.preventDefault(); setDepth((d) => d + 1); } },
    onDragOver: (event: React.DragEvent) => { if (hasFiles(event)) event.preventDefault(); },
    onDragLeave: (event: React.DragEvent) => { if (hasFiles(event)) setDepth((d) => Math.max(0, d - 1)); },
    onDrop: (event: React.DragEvent) => { event.preventDefault(); setDepth(0); const dropped = event.dataTransfer.files?.[0]; if (dropped) onFile(dropped); },
  };

  const frame = `relative flex min-h-[300px] flex-col items-center justify-center rounded-2xl border px-6 py-8 text-center transition-[border-color,background-color] duration-200 motion-reduce:transition-none ${over ? 'border-violet-500 bg-violet-50 dark:border-violet-400 dark:bg-violet-500/10' : problem ? 'border-rose-300 bg-rose-50/50 dark:border-rose-500/40 dark:bg-rose-500/5' : file || analysing ? 'border-slate-200 bg-white dark:border-slate-700 dark:bg-slate-900' : 'border-dashed border-slate-300 bg-slate-50/60 hover:border-violet-400 hover:bg-violet-50/40 dark:border-slate-600 dark:bg-slate-900/40 dark:hover:border-violet-400'}`;

  return (
    <div {...handlers} className={frame}>
      <input ref={input} type="file" accept=".csv,.txt,text/csv" className="sr-only" tabIndex={-1} aria-hidden onChange={(event) => { const chosen = event.target.files?.[0]; event.target.value = ''; if (chosen) onFile(chosen); }} />

      {analysing && file ? (
        <div role="status" className="pt-fade w-full max-w-sm">
          <span className="mx-auto flex h-12 w-12 items-center justify-center rounded-xl bg-violet-50 text-violet-700 dark:bg-violet-500/15 dark:text-violet-300"><Loader2 size={22} className="animate-spin motion-reduce:animate-none" aria-hidden /></span>
          <p className="mt-4 text-base font-semibold text-slate-950 dark:text-slate-100">{t('Analyse de votre fichier')}</p>
          <p className="mt-1 break-all text-[13px] text-slate-600 dark:text-slate-400">{file.name}</p>
          <div className="mx-auto mt-4 h-1.5 w-full overflow-hidden rounded-full bg-slate-200 dark:bg-slate-700" aria-hidden><div className="import-indeterminate h-full w-1/3 rounded-full bg-violet-600 dark:bg-violet-400" /></div>
          <p className="mt-4 text-sm leading-6 text-slate-600 dark:text-slate-400">{t('Humely lit chaque ligne et la compare à vos collaborateurs actuels. Rien n’est enregistré et personne n’est contacté.')}</p>
        </div>
      ) : over ? (
        <div className="pt-fade">
          <SheetIllustration lifted />
          <p className="mt-3 text-base font-semibold text-violet-800 dark:text-violet-200">{t('Déposez le fichier pour le sélectionner')}</p>
        </div>
      ) : problem ? (
        <div role="alert" className="pt-fade w-full max-w-md">
          <span className="mx-auto flex h-12 w-12 items-center justify-center rounded-xl bg-rose-100 text-rose-700 dark:bg-rose-500/15 dark:text-rose-300"><AlertTriangle size={22} aria-hidden /></span>
          <p className="mt-4 text-base font-semibold text-slate-950 dark:text-slate-100">{problem.title}</p>
          {file && <p className="mt-0.5 break-all text-[13px] text-slate-600 dark:text-slate-400">{file.name}</p>}
          <p className="mt-2 text-sm leading-6 text-slate-700 dark:text-slate-300">{problem.text}</p>
          <button type="button" onClick={file && problem.kind !== 'server' && problem.kind !== 'no-email-column' ? onClear : choose} className="mx-auto mt-5 inline-flex min-h-11 items-center gap-2 rounded-xl border border-slate-300 bg-white px-5 text-sm font-semibold text-slate-800 outline-none hover:bg-slate-50 focus-visible:ring-2 focus-visible:ring-violet-500 dark:border-slate-600 dark:bg-slate-800 dark:text-slate-100 dark:hover:bg-slate-700"><RefreshCw size={15} aria-hidden />{t('Choisir un autre fichier')}</button>
        </div>
      ) : file ? (
        <div className="pt-fade w-full max-w-lg">
          <div className="flex items-center gap-4 rounded-xl border border-slate-200 bg-slate-50 p-4 text-left dark:border-slate-700 dark:bg-slate-800/60">
            <span aria-hidden className="flex h-12 w-12 shrink-0 items-center justify-center rounded-xl bg-emerald-100 text-emerald-700 dark:bg-emerald-500/15 dark:text-emerald-300"><FileText size={22} /></span>
            <div className="min-w-0 flex-1">
              <p className="truncate text-sm font-semibold text-slate-950 dark:text-slate-100" title={file.name}>{file.name}</p>
              <p className="mt-0.5 text-[13px] text-slate-600 dark:text-slate-400">{formatBytes(file.size)} · {t('{count, plural, one {environ # ligne} other {environ # lignes}}', { count: file.rows })}</p>
            </div>
          </div>
          {file.note && <p className="mt-3 text-left text-[13px] leading-5 text-slate-600 dark:text-slate-400">{file.note}</p>}
          <div className="mt-5 flex flex-wrap items-center justify-center gap-2">
            <button type="button" onClick={onAnalyse} className="inline-flex min-h-11 items-center justify-center rounded-xl bg-slate-950 px-6 text-sm font-semibold text-white outline-none hover:bg-slate-800 focus-visible:ring-2 focus-visible:ring-violet-500 focus-visible:ring-offset-2 dark:bg-violet-600 dark:hover:bg-violet-500 dark:focus-visible:ring-offset-slate-900 max-sm:w-full">{t('Analyser le fichier')}</button>
            <button type="button" onClick={choose} className="inline-flex min-h-11 items-center gap-2 rounded-xl px-4 text-sm font-semibold text-slate-700 outline-none hover:bg-slate-100 focus-visible:ring-2 focus-visible:ring-violet-500 dark:text-slate-200 dark:hover:bg-slate-800"><RefreshCw size={15} aria-hidden />{t('Remplacer')}</button>
            <button type="button" onClick={onClear} className="inline-flex min-h-11 items-center gap-2 rounded-xl px-4 text-sm font-semibold text-slate-700 outline-none hover:bg-slate-100 focus-visible:ring-2 focus-visible:ring-violet-500 dark:text-slate-200 dark:hover:bg-slate-800"><Trash2 size={15} aria-hidden />{t('Retirer')}</button>
          </div>
          <p className="mt-4 text-xs text-slate-500 dark:text-slate-400">{t('Rien n’est enregistré tant que vous n’avez pas confirmé.')}</p>
        </div>
      ) : (
        <div>
          <SheetIllustration lifted={false} />
          <p className="mt-3 text-lg font-semibold tracking-tight text-slate-950 dark:text-slate-100">{t('Glissez votre fichier CSV ici')}</p>
          <p className="mt-1 text-sm text-slate-600 dark:text-slate-400">{t('ou choisissez-le sur votre ordinateur')}</p>
          <button type="button" onClick={choose} className="mt-5 inline-flex min-h-11 items-center gap-2 rounded-xl bg-slate-950 px-6 text-sm font-semibold text-white outline-none hover:bg-slate-800 focus-visible:ring-2 focus-visible:ring-violet-500 focus-visible:ring-offset-2 dark:bg-violet-600 dark:hover:bg-violet-500 dark:focus-visible:ring-offset-slate-900 max-sm:w-full"><ArrowUp size={16} aria-hidden />{t('Choisir un fichier')}</button>
          <p className="mt-5 text-xs text-slate-500 dark:text-slate-400">{t('Fichier .csv · jusqu’à {max} lignes · 0,9 Mo au maximum', { max: MAX_ROWS })}</p>
        </div>
      )}
    </div>
  );
}
