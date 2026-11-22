"use client";

import { Link2, Plus, Trash2 } from 'lucide-react';
import { useEffect, useRef } from 'react';
import { MAX_ASSOCIATION_PAIRS, MAX_ASSOCIATION_TEXT, MIN_ASSOCIATION_PAIRS, createAssociationPair, type AssociationItem } from '../../lib/course-content';
import { fieldLgClass, hintLgClass, labelLgClass } from './field-styles';

/** One line of text that may wrap on screen but never holds a line break (each side sits in a button of a two-column layout). */
const singleLine = (value: string) => value.replace(/\s*\n+\s*/g, ' ');
const noEnter = (event: React.KeyboardEvent) => { if (event.key === 'Enter') event.preventDefault(); };
const cellClass = `${fieldLgClass} resize-none overflow-hidden [field-sizing:content]`;

/**
 * « Éléments à relier »: the author writes the pairs — a left element and the right one it goes with. The learner sees the right column in
 * another order and draws the lines; the author never has to place anything, only to write what goes with what.
 */
export function AssociationEditor({ item, onChange }: { item: AssociationItem; onChange: (item: AssociationItem) => void }) {
  const focusNext = useRef<string | null>(null);
  const canAdd = item.pairs.length < MAX_ASSOCIATION_PAIRS;
  const canRemove = item.pairs.length > MIN_ASSOCIATION_PAIRS;

  // A freshly added pair takes the keyboard focus, so a whole list is typed without the mouse.
  useEffect(() => {
    const id = focusNext.current;
    if (!id) return;
    focusNext.current = null;
    document.getElementById(`assoc-left-${id}`)?.focus();
  }, [item.pairs]);

  const update = (id: string, side: 'left' | 'right', text: string) => onChange({ ...item, pairs: item.pairs.map((pair) => (pair.id === id ? { ...pair, [side]: singleLine(text) } : pair)) });
  const add = () => {
    if (!canAdd) return;
    const pair = createAssociationPair();
    focusNext.current = pair.id;
    onChange({ ...item, pairs: [...item.pairs, pair] });
  };
  const remove = (id: string) => canRemove && onChange({ ...item, pairs: item.pairs.filter((pair) => pair.id !== id) });

  return (
    <div className="mx-auto max-w-4xl space-y-10 p-6 sm:p-10">
      <div className="space-y-6">
        <div>
          <label htmlFor="assoc-title" className={labelLgClass}>Titre <span className="font-normal text-slate-500 dark:text-slate-400">(facultatif)</span></label>
          <input id="assoc-title" value={item.title} onChange={(e) => onChange({ ...item, title: e.target.value })} maxLength={200} placeholder="Ex. Reliez chaque menace à sa définition" className={`mt-2 ${fieldLgClass} text-lg font-semibold leading-7`} />
        </div>
        <div>
          <label htmlFor="assoc-instruction" className={labelLgClass}>Consigne</label>
          <textarea id="assoc-instruction" value={item.instruction} onChange={(e) => onChange({ ...item, instruction: e.target.value })} maxLength={2000} rows={2} placeholder="Ce que l’apprenant doit faire." className={`mt-2 ${fieldLgClass}`} />
        </div>
      </div>

      <section className="space-y-4">
        <div className="flex items-end justify-between gap-4">
          <div>
            <h3 className="text-base font-semibold text-slate-950 dark:text-slate-50">Les éléments à relier</h3>
            <p className="mt-0.5 text-sm leading-5 text-slate-500 dark:text-slate-400">Écrivez chaque paire : un élément à gauche, celui qui lui correspond à droite. L’apprenant verra la colonne de droite dans un autre ordre.</p>
          </div>
          <span className="shrink-0 pb-0.5 text-xs font-medium tabular-nums text-slate-500 dark:text-slate-400">{item.pairs.length} / {MAX_ASSOCIATION_PAIRS}</span>
        </div>

        <div className="hidden grid-cols-[minmax(0,1fr)_2rem_minmax(0,1fr)_2.25rem] gap-3 text-xs font-semibold text-slate-600 dark:text-slate-400 sm:grid" aria-hidden>
          <span>Élément de gauche</span><span /><span>Élément de droite</span><span />
        </div>
        <ul className="space-y-3">
          {item.pairs.map((pair, index) => (
            <li key={pair.id} className="lx-rise grid grid-cols-[minmax(0,1fr)_2.25rem] items-start gap-x-3 gap-y-2 sm:grid-cols-[minmax(0,1fr)_2rem_minmax(0,1fr)_2.25rem]">
              <textarea id={`assoc-left-${pair.id}`} rows={1} value={pair.left} onChange={(e) => update(pair.id, 'left', e.target.value)} onKeyDown={noEnter} maxLength={MAX_ASSOCIATION_TEXT} aria-label={`Paire ${index + 1}, élément de gauche`} placeholder={`Élément ${index + 1}`} className={cellClass} />
              <span aria-hidden className="col-start-1 hidden h-[3.0625rem] items-center justify-center text-violet-500 sm:col-start-2 sm:flex"><Link2 size={16} /></span>
              <textarea id={`assoc-right-${pair.id}`} rows={1} value={pair.right} onChange={(e) => update(pair.id, 'right', e.target.value)} onKeyDown={noEnter} maxLength={MAX_ASSOCIATION_TEXT} aria-label={`Paire ${index + 1}, élément de droite`} placeholder="Ce qui lui correspond" className={`${cellClass} col-start-1 sm:col-start-3`} />
              <button type="button" onClick={() => remove(pair.id)} disabled={!canRemove} aria-label={`Supprimer la paire ${index + 1}`} className="col-start-2 row-span-2 row-start-1 mt-1.5 grid size-9 place-items-center rounded-lg text-slate-500 outline-none transition-colors hover:bg-rose-50 hover:text-rose-600 focus-visible:ring-2 focus-visible:ring-violet-400 disabled:pointer-events-none disabled:opacity-30 dark:text-slate-400 dark:hover:bg-rose-500/15 dark:hover:text-rose-400 sm:col-start-4 sm:row-span-1"><Trash2 size={16} aria-hidden /></button>
            </li>
          ))}
        </ul>
        {canAdd && (
          <button type="button" onClick={add} className="flex min-h-12 w-full items-center justify-center gap-2 rounded-xl border-2 border-dashed border-slate-300 text-sm font-semibold text-slate-600 outline-none transition-colors hover:border-violet-400 hover:bg-violet-50/50 hover:text-violet-700 focus-visible:ring-2 focus-visible:ring-violet-400 dark:border-slate-600 dark:text-slate-400 dark:hover:border-violet-500 dark:hover:bg-violet-500/10 dark:hover:text-violet-300 motion-reduce:transition-none">
            <Plus size={16} aria-hidden />Ajouter une paire
          </button>
        )}
        <p className={hintLgClass}>Deux paires au minimum. Dans une même colonne, deux éléments ne peuvent pas être identiques.</p>
      </section>

      <div>
        <label htmlFor="assoc-debrief" className={labelLgClass}>Message de fin <span className="font-normal text-slate-500 dark:text-slate-400">(facultatif)</span></label>
        <textarea id="assoc-debrief" value={item.debrief} onChange={(e) => onChange({ ...item, debrief: e.target.value })} maxLength={2000} rows={3} placeholder="Ce qu’il faut retenir de ces associations." className={`mt-2 ${fieldLgClass}`} />
        <p className={hintLgClass}>Affiché quand toutes les liaisons sont justes.</p>
      </div>
    </div>
  );
}
