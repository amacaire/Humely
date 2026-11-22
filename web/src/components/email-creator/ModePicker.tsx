"use client";

import { Check, Code2, LayoutGrid, Sparkles } from 'lucide-react';
import type { ReactNode } from 'react';

export type Mode = 'ai' | 'visual' | 'code';

export type ModeOption = { mode: Mode; title: string; text: string; icon: ReactNode };
const OPTIONS: ModeOption[] = [
  { mode: 'ai', title: 'Avec l’IA', text: 'Décrivez la situation : l’IA rédige un brouillon à relire.', icon: <Sparkles size={18} aria-hidden /> },
  { mode: 'visual', title: 'Page blanche', text: 'Composez votre message bloc par bloc, dans l’éditeur visuel.', icon: <LayoutGrid size={18} aria-hidden /> },
  { mode: 'code', title: 'Code HTML', text: 'Écrivez ou collez votre propre HTML (avancé).', icon: <Code2 size={18} aria-hidden /> },
];

/**
 * How to start: three ways that all end in the same place — a template that opens in the editor. A real radio group (arrow keys move the choice, the chosen one is announced and carries a tick,
 * not only a colour). Choosing never loses what was typed in another way: each way keeps its own state in the page.
 */
export function ModePicker({ mode, onChange, options = OPTIONS, label = 'Comment voulez-vous créer ce modèle ?' }: { mode: Mode; onChange: (mode: Mode) => void; options?: ModeOption[]; label?: string }) {
  return (
    <div role="radiogroup" aria-label={label} className="grid gap-3 sm:grid-cols-3">
      {options.map((option) => {
        const on = option.mode === mode;
        return (
          <label key={option.mode} className={`relative flex cursor-pointer items-start gap-3 rounded-2xl border p-4 transition-colors has-[:focus-visible]:ring-2 has-[:focus-visible]:ring-violet-400 motion-reduce:transition-none ${on ? 'border-violet-400 bg-violet-50/70 dark:border-violet-500/60 dark:bg-violet-500/10' : 'border-slate-200 bg-white hover:border-slate-300 dark:border-slate-800 dark:bg-slate-900 dark:hover:border-slate-700'}`}>
            <input type="radio" name="creation-mode" value={option.mode} checked={on} onChange={() => onChange(option.mode)} className="sr-only" />
            <span aria-hidden className={`flex h-9 w-9 shrink-0 items-center justify-center rounded-xl ${on ? 'bg-violet-600 text-white' : 'bg-slate-100 text-slate-500 dark:bg-slate-800 dark:text-slate-400'}`}>{option.icon}</span>
            <span className="min-w-0">
              <span className="block text-[15px] font-semibold text-slate-900 dark:text-slate-100">{option.title}</span>
              <span className="mt-0.5 block text-sm leading-5 text-slate-500 dark:text-slate-400">{option.text}</span>
            </span>
            {on && <Check size={16} aria-hidden className="absolute right-3.5 top-3.5 text-violet-600 dark:text-violet-300" />}
          </label>
        );
      })}
    </div>
  );
}
