'use client';

import { Building2, UserRoundCheck } from 'lucide-react';
import { tx, useT } from '../../lib/i18n';

export type GroupMode = 'manual' | 'department';

const MODES = [
  { value: 'manual' as const, icon: UserRoundCheck, title: tx('Sélection manuelle'), text: tx('Vous choisissez les personnes. Le groupe ne change que si vous le modifiez.') },
  { value: 'department' as const, icon: Building2, title: tx('Groupe lié à un département'), text: tx('Tout le département en fait partie. Arrivées et changements sont pris en compte seuls.') },
];

/**
 * The first decision, said as what it is: two ways of composing a group, each with what it means for the days after. A radio group (arrows choose, the
 * choice shows by a ring and a filled mark, never by colour alone). The cards are the only boxed element of the form: they are the choice.
 */
export function GroupModeChoice({ value, onChange, disabled }: { value: GroupMode; onChange: (mode: GroupMode) => void; disabled?: boolean }) {
  const t = useT();
  return (
    <fieldset disabled={disabled}>
      <legend className="mb-2 text-sm font-semibold text-slate-950 dark:text-slate-100">{t('Comment ce groupe est-il composé ?')}</legend>
      <div className="grid gap-3 sm:grid-cols-2">
        {MODES.map(({ value: mode, icon: Icon, title, text }) => {
          const on = value === mode;
          return (
            <label key={mode} className={`relative flex cursor-pointer gap-3.5 rounded-2xl border p-3.5 transition-[border-color,background-color,box-shadow] duration-200 has-[:focus-visible]:ring-2 has-[:focus-visible]:ring-violet-500 has-[:focus-visible]:ring-offset-2 motion-reduce:transition-none dark:has-[:focus-visible]:ring-offset-slate-900 ${on ? 'border-violet-500 bg-violet-50/60 shadow-[0_0_0_1px_rgb(139_92_246)] dark:border-violet-400 dark:bg-violet-500/10 dark:shadow-[0_0_0_1px_rgb(167_139_250)]' : 'border-slate-200 bg-white hover:border-slate-300 hover:bg-slate-50/70 dark:border-slate-700 dark:bg-slate-900 dark:hover:border-slate-600'}`}>
              <input type="radio" name="group-mode" value={mode} checked={on} onChange={() => onChange(mode)} className="sr-only" />
              <span aria-hidden className={`flex h-10 w-10 shrink-0 items-center justify-center rounded-xl transition-colors duration-200 motion-reduce:transition-none ${on ? 'bg-violet-600 text-white dark:bg-violet-500' : 'bg-slate-100 text-slate-600 dark:bg-slate-800 dark:text-slate-300'}`}><Icon size={19} /></span>
              <span className="min-w-0 flex-1 pr-6">
                <span className="block text-sm font-semibold text-slate-950 dark:text-slate-100">{t(title)}</span>
                <span className="mt-0.5 block text-[13px] leading-5 text-slate-600 dark:text-slate-400">{t(text)}</span>
              </span>
              <span aria-hidden className={`absolute right-3.5 top-3.5 flex h-5 w-5 items-center justify-center rounded-full border transition-colors duration-200 motion-reduce:transition-none ${on ? 'border-violet-600 bg-violet-600 dark:border-violet-400 dark:bg-violet-500' : 'border-slate-300 bg-white dark:border-slate-600 dark:bg-slate-900'}`}>{on && <span className="h-2 w-2 rounded-full bg-white" />}</span>
            </label>
          );
        })}
      </div>
    </fieldset>
  );
}
