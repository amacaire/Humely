"use client";

import { ShieldAlert } from 'lucide-react';

export type TemplateVariable = { token: string; label: string; sample: string };

/** Reference list next to a code editor — hovering a token explains what it resolves to; clicking
 * inserts it at the cursor (a no-op reference when `onInsert` is omitted, e.g. a read-only system template). */
export function TemplateVariablesPanel({ variables, onInsert }: { variables: TemplateVariable[]; onInsert?: (token: string) => void }) {
  return (
    <div className="w-full shrink-0 rounded-lg border border-slate-200 dark:border-slate-800 bg-slate-50/60 dark:bg-slate-800/40 p-3 lg:w-60">
      <p className="flex items-center gap-1.5 text-[11px] font-semibold uppercase tracking-wide text-slate-500 dark:text-slate-400"><ShieldAlert size={12} aria-hidden />Variables disponibles</p>
      <ul className="mt-2 space-y-1">
        {variables.map((v) => (
          <li key={v.token} className="group relative">
            <button
              type="button"
              // Keeps the textarea focused (and its selection intact) through the click — a plain button click
              // would blur it first and lose the cursor position the insertion handler needs to read.
              onMouseDown={(e) => e.preventDefault()}
              onClick={() => onInsert?.(v.token)}
              disabled={!onInsert}
              className="flex min-h-9 w-full items-center rounded-md px-2 text-left font-mono text-xs text-violet-700 dark:text-violet-300 outline-offset-2 hover:bg-violet-50 dark:hover:bg-violet-500/15 focus-visible:outline-2 focus-visible:outline-violet-500 disabled:cursor-default disabled:hover:bg-transparent"
            >
              {'{{' + v.token + '}}'}
            </button>
            <div role="tooltip" className="pointer-events-none absolute right-full top-1/2 z-10 mr-2 w-56 -translate-y-1/2 rounded-lg bg-slate-900 p-2.5 text-xs text-white opacity-0 shadow-lg transition-opacity group-hover:opacity-100 group-focus-within:opacity-100">
              <p className="font-semibold">{v.label}</p>
              <p className="mt-0.5 text-slate-300">Exemple : {v.sample}</p>
            </div>
          </li>
        ))}
      </ul>
      {onInsert && <p className="mt-2 text-[10px] leading-4 text-slate-400 dark:text-slate-500">Cliquez pour insérer dans le code.</p>}
    </div>
  );
}
