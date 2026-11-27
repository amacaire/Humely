'use client';

import { Dices, SlidersHorizontal } from 'lucide-react';
import { useId } from 'react';
import { MAX_GENERATED_LENGTH, MIN_GENERATED_LENGTH, type GeneratorKinds } from '../../../lib/password-simulator/generator';

const KINDS: Array<{ id: keyof GeneratorKinds; label: string; sample: string }> = [
  { id: 'lower', label: 'Minuscules', sample: 'abc' },
  { id: 'upper', label: 'Majuscules', sample: 'ABC' },
  { id: 'digits', label: 'Chiffres', sample: '123' },
  { id: 'symbols', label: 'Symboles', sample: '!@#' },
];

type Props = { open: boolean; onToggle: () => void; length: number; kinds: GeneratorKinds; onLength: (n: number) => void; onKinds: (k: GeneratorKinds) => void; onGenerate: () => void };

/**
 * The generator: one click for a random password, and — one more click away — its length and its kinds of characters. It draws from `crypto.getRandomValues` (see
 * lib/password-simulator/generator), never Math.random, keeps nothing, and puts the result in the field below so the visitor sees its level at once. The last kind
 * cannot be switched off: a password needs at least one family of characters.
 */
export function Generator({ open, onToggle, length, kinds, onLength, onKinds, onGenerate }: Props) {
  const id = useId();
  const on = KINDS.filter((k) => kinds[k.id]).length;
  return (
    <div>
      <div className="flex flex-wrap items-center gap-2">
        <button type="button" onClick={onGenerate} className="inline-flex min-h-11 items-center gap-2 rounded-full bg-indigo-600 px-5 text-sm font-semibold text-white shadow-md shadow-indigo-600/20 outline-none transition-colors hover:bg-indigo-500 focus-visible:ring-2 focus-visible:ring-indigo-600 focus-visible:ring-offset-2 motion-reduce:transition-none"><Dices size={16} aria-hidden />Générer un mot de passe</button>
        <button type="button" onClick={onToggle} aria-expanded={open} aria-controls={`${id}-panel`} className="inline-flex min-h-11 items-center gap-2 rounded-full border border-slate-300 bg-white px-4 text-sm font-semibold text-slate-700 outline-none transition-colors hover:border-indigo-300 hover:text-indigo-700 focus-visible:ring-2 focus-visible:ring-indigo-600 motion-reduce:transition-none"><SlidersHorizontal size={15} aria-hidden />Options</button>
        <span className="text-xs text-slate-600">{length} caractères · tiré au sort dans votre navigateur</span>
      </div>
      <div id={`${id}-panel`} className={`grid transition-[grid-template-rows] duration-200 ease-out motion-reduce:transition-none ${open ? 'grid-rows-[1fr]' : 'grid-rows-[0fr]'}`} {...(open ? {} : { inert: true })}>
        <div className="min-h-0 overflow-hidden">
          <div className="mt-4 grid gap-x-8 gap-y-5 rounded-2xl bg-slate-50 p-4 sm:grid-cols-[1fr_1.2fr] sm:p-5">
            <div>
              <label htmlFor={`${id}-len`} className="flex items-baseline justify-between text-sm font-semibold text-slate-900">Longueur<span className="text-base font-bold tabular-nums text-indigo-700">{length}</span></label>
              <input id={`${id}-len`} type="range" min={MIN_GENERATED_LENGTH} max={MAX_GENERATED_LENGTH} value={length} onChange={(e) => onLength(Number(e.target.value))} className="mt-3 h-2 w-full cursor-pointer accent-indigo-600" />
              <div className="mt-1 flex justify-between text-[11px] text-slate-500 tabular-nums" aria-hidden><span>{MIN_GENERATED_LENGTH}</span><span>{MAX_GENERATED_LENGTH}</span></div>
              <p className="mt-2 text-xs leading-5 text-slate-600">Plus c’est long, mieux c’est. 16 caractères aléatoires résistent déjà très bien.</p>
            </div>
            <fieldset>
              <legend className="text-sm font-semibold text-slate-900">Caractères autorisés</legend>
              <div className="mt-3 grid grid-cols-2 gap-2">
                {KINDS.map((k) => {
                  const checked = kinds[k.id];
                  const last = checked && on === 1;
                  return (
                    <label key={k.id} className={`flex min-h-11 cursor-pointer items-center gap-2.5 rounded-xl border px-3 text-sm transition-colors motion-reduce:transition-none ${checked ? 'border-indigo-300 bg-white text-slate-900' : 'border-slate-200 bg-white/60 text-slate-600'} ${last ? 'cursor-not-allowed' : ''}`}>
                      <input type="checkbox" checked={checked} disabled={last} onChange={(e) => onKinds({ ...kinds, [k.id]: e.target.checked })} className="h-4 w-4 accent-indigo-600" />
                      <span className="flex-1 font-medium">{k.label}</span><span className="font-mono text-xs text-slate-500" aria-hidden>{k.sample}</span>
                    </label>
                  );
                })}
              </div>
              {on === 1 && <p className="mt-2 text-xs text-slate-600">Gardez au moins un type de caractères.</p>}
            </fieldset>
          </div>
        </div>
      </div>
    </div>
  );
}
