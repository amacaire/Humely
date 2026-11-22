"use client";

import { Bold, Braces, Italic, Link2 } from 'lucide-react';
import { useEffect, useId, useRef, useState } from 'react';
import { insertLink, insertVariable, toggleWrap, type Edit } from '../../lib/studio/rich-text';
import { STUDIO_VARIABLES, VARIABLE_GROUP_LABEL, fillSample, unknownVariablesIn, type StudioVariable } from '../../lib/studio/variables';
import { Field, fieldClass } from './controls';

const tool = 'flex h-7 w-7 items-center justify-center rounded-md text-slate-600 outline-none hover:bg-slate-100 focus-visible:ring-2 focus-visible:ring-violet-400 disabled:opacity-40 dark:text-slate-300 dark:hover:bg-slate-800';

/** The list of variables, grouped, each with what it means and an example of what it becomes. Picking one calls `onPick`. */
export function VariableList({ onPick, only }: { onPick: (key: string) => void; only?: (v: StudioVariable) => boolean }) {
  const groups = (Object.keys(VARIABLE_GROUP_LABEL) as StudioVariable['group'][]).map((g) => ({ g, items: STUDIO_VARIABLES.filter((v) => v.group === g && (!only || only(v))) })).filter((x) => x.items.length > 0);
  return (
    <div className="max-h-72 w-72 overflow-y-auto rounded-xl border border-slate-200 bg-white p-1.5 shadow-xl dark:border-slate-700 dark:bg-slate-900" role="listbox" aria-label="Variables">
      {groups.map(({ g, items }) => (
        <div key={g} className="py-1">
          <p className="px-2 pb-1 text-[10px] font-bold uppercase tracking-wider text-slate-400">{VARIABLE_GROUP_LABEL[g]}</p>
          {items.map((v) => (
            <button key={v.key} type="button" role="option" aria-selected={false} onClick={() => onPick(v.key)} className="block w-full rounded-lg px-2 py-1.5 text-left outline-none hover:bg-violet-50 focus-visible:bg-violet-50 dark:hover:bg-violet-500/10">
              <span className="flex items-baseline justify-between gap-2"><span className="text-xs font-semibold text-slate-800 dark:text-slate-100">{v.label}</span><code className="shrink-0 text-[10px] text-violet-700 dark:text-violet-300">{`{{${v.key}}}`}</code></span>
              <span className="mt-0.5 block text-[11px] leading-4 text-slate-500 dark:text-slate-400">{v.description}</span>
              <span className="mt-0.5 block truncate text-[11px] text-slate-400">Exemple : {v.sample}</span>
            </button>
          ))}
        </div>
      ))}
    </div>
  );
}

/** A "{ }" button that opens the variable list; closes on a pick, Escape or an outside click. */
export function VariableButton({ onPick, only, label = 'Insérer une variable', showLabel = false }: { onPick: (key: string) => void; only?: (v: StudioVariable) => boolean; label?: string; /** Writes « Variable » next to the icon: the bare braces say nothing to someone who has never met a placeholder. */ showLabel?: boolean }) {
  const [open, setOpen] = useState(false);
  const box = useRef<HTMLDivElement>(null);
  useEffect(() => {
    if (!open) return;
    const away = (e: PointerEvent) => { if (!box.current?.contains(e.target as Node)) setOpen(false); };
    const esc = (e: KeyboardEvent) => { if (e.key === 'Escape') { e.stopPropagation(); setOpen(false); } };
    document.addEventListener('pointerdown', away);
    document.addEventListener('keydown', esc, true);
    return () => { document.removeEventListener('pointerdown', away); document.removeEventListener('keydown', esc, true); };
  }, [open]);
  return (
    <div ref={box} className="relative">
      <button type="button" className={showLabel ? `${tool.replace('w-7 ', '')} gap-1.5 px-2 text-xs font-semibold` : tool} aria-label={showLabel ? undefined : label} title={label} aria-haspopup="listbox" aria-expanded={open} onClick={() => setOpen((o) => !o)}><Braces size={14} aria-hidden />{showLabel && 'Variable'}</button>
      {open && <div className="absolute right-0 top-8 z-30"><VariableList only={only} onPick={(k) => { setOpen(false); onPick(k); }} /></div>}
    </div>
  );
}

/**
 * A text area with a small toolbar: bold, italic, a link, and the variable picker. The value stays plain text with the closed markup
 * the renderer understands; nothing here produces HTML. Unknown `{{placeholders}}` are called out under the field.
 */
export function RichTextField({ label, value, onChange, rows = 4, allowLink = true, formatting = true, hint }: { label: string; value: string; onChange: (v: string) => void; rows?: number; allowLink?: boolean; /** false for a field the renderer does not format (a heading): only the variable picker is offered. */ formatting?: boolean; hint?: string }) {
  const id = useId();
  const area = useRef<HTMLTextAreaElement>(null);
  const [linkOpen, setLinkOpen] = useState(false);
  const [url, setUrl] = useState('https://');
  const selection = useRef({ start: 0, end: 0 });
  const unknown = unknownVariablesIn(value);

  const range = () => { const el = area.current; return el ? { start: el.selectionStart, end: el.selectionEnd } : selection.current; };
  const apply = (edit: Edit) => {
    onChange(edit.value);
    requestAnimationFrame(() => { const el = area.current; if (!el) return; el.focus(); el.setSelectionRange(edit.start, edit.end); });
  };
  const urlError = (() => { const u = url.trim(); return u === '' || u === 'https://' ? 'Saisissez une adresse.' : /^(https:\/\/\S+|mailto:\S+|\{\{[a-zA-Z_]+\}\}|#)$/i.test(u) ? null : 'Utilisez https://, mailto: ou une variable comme {{link}}.'; })();

  return (
    <Field label={label} hint={unknown.length ? undefined : hint} error={unknown.length ? `Variable inconnue : ${unknown.join(', ')}. Elle apparaîtrait telle quelle dans le message.` : null} htmlFor={id}>
      <div className="rounded-lg border border-slate-200 bg-white focus-within:border-violet-400 focus-within:ring-2 focus-within:ring-violet-400/25 dark:border-slate-700 dark:bg-slate-900">
        <div role="toolbar" aria-label="Mise en forme du texte" className="flex items-center gap-0.5 border-b border-slate-100 px-1.5 py-1 dark:border-slate-800">
          {formatting && <button type="button" className={tool} aria-label="Gras" title="Gras (Ctrl+B)" onMouseDown={(e) => e.preventDefault()} onClick={() => { const r = range(); apply(toggleWrap(value, r.start, r.end, '**')); }}><Bold size={14} aria-hidden /></button>}
          {formatting && <button type="button" className={tool} aria-label="Italique" title="Italique (Ctrl+I)" onMouseDown={(e) => e.preventDefault()} onClick={() => { const r = range(); apply(toggleWrap(value, r.start, r.end, '*')); }}><Italic size={14} aria-hidden /></button>}
          {formatting && allowLink && <button type="button" className={tool} aria-label="Insérer un lien" title="Insérer un lien" aria-expanded={linkOpen} onMouseDown={(e) => e.preventDefault()} onClick={() => { selection.current = range(); setLinkOpen((o) => !o); }}><Link2 size={14} aria-hidden /></button>}
          <span className="ml-auto" />
          <VariableButton showLabel onPick={(k) => { const r = range(); apply(insertVariable(value, r.start, r.end, k)); }} />
        </div>
        {linkOpen && (
          <div className="space-y-1.5 border-b border-slate-100 bg-slate-50 p-2 dark:border-slate-800 dark:bg-slate-800/50">
            <label className="block text-[11px] font-semibold text-slate-500" htmlFor={`${id}-url`}>Adresse du lien</label>
            <div className="flex gap-1.5">
              <input id={`${id}-url`} value={url} onChange={(e) => setUrl(e.target.value)} spellCheck={false} aria-invalid={Boolean(urlError)} className={`${fieldClass} h-8 font-mono text-xs`} onKeyDown={(e) => { if (e.key === 'Enter' && !urlError) { e.preventDefault(); apply(insertLink(value, selection.current.start, selection.current.end, url)); setLinkOpen(false); } }} />
              <button type="button" disabled={Boolean(urlError)} onClick={() => { apply(insertLink(value, selection.current.start, selection.current.end, url)); setLinkOpen(false); }} className="h-8 shrink-0 rounded-lg bg-violet-600 px-3 text-xs font-semibold text-white hover:bg-violet-500 disabled:opacity-40">Insérer</button>
            </div>
            <p className="text-[11px] text-slate-500">{urlError ?? 'Sélectionnez d’abord le texte à transformer en lien.'} <button type="button" className="font-semibold text-violet-700 underline" onClick={() => setUrl('{{link}}')}>Lien de la campagne</button></p>
          </div>
        )}
        <textarea
          id={id} ref={area} value={value} rows={rows} onChange={(e) => onChange(e.target.value)}
          onKeyDown={(e) => {
            if (!formatting || !(e.ctrlKey || e.metaKey) || e.shiftKey || e.altKey) return;
            const k = e.key.toLowerCase();
            if (k !== 'b' && k !== 'i') return;
            e.preventDefault();
            const r = range();
            apply(toggleWrap(value, r.start, r.end, k === 'b' ? '**' : '*'));
          }}
          className="block w-full resize-y rounded-b-lg bg-transparent px-2.5 py-2 text-[13px] leading-5 text-slate-900 outline-none dark:text-slate-100"
        />
      </div>
      {value.includes('{{') && unknown.length === 0 && <p className="mt-1 truncate text-[11px] text-slate-400" aria-label="Aperçu avec des données fictives">Aperçu : {(formatting ? fillSample(value).replace(/\*\*|\*/g, '') : fillSample(value))}</p>}
    </Field>
  );
}
