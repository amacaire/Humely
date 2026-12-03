"use client";

import { Check, Minus } from 'lucide-react';
import { useId } from 'react';
import { useT } from '../../lib/i18n';
import { TEMPLATE_COPIED, TEMPLATE_NEVER } from '../../lib/organization-form';
import { inputClass } from '../ui/FormField';
import { Reveal } from '../ui/Reveal';

export type StartMode = 'empty' | 'copy';

/**
 * How the new organisation starts: empty (the default, nothing to do) or from the settings of one of the clients the person owns or administers. The two
 * lists that answer "what do I get, what do I not" are on screen as soon as the second choice is made — no menu to open. Nothing here copies people.
 */
export function StartingPoint({ mode, onMode, models, templateId, onTemplate, error, disabled }: {
  mode: StartMode; onMode: (m: StartMode) => void; models: Array<{ id: string; name: string }>; templateId: string; onTemplate: (id: string) => void; error?: string; disabled?: boolean;
}) {
  const t = useT();
  const id = useId();
  const options: Array<{ value: StartMode; title: string; text: string }> = [
    { value: 'empty', title: t('Organisation vide'), text: t('Elle démarre avec les réglages par défaut de Humely.') },
    { value: 'copy', title: t('Reprendre les réglages d’un client'), text: t('Repartez des réglages d’un de vos clients, sans rien de ses données.') },
  ];
  const source = models.find((m) => m.id === templateId);

  return (
    <div>
      <div role="radiogroup" aria-label={t('Point de départ')} className="grid gap-2 sm:grid-cols-2">
        {options.map((o) => {
          const selected = mode === o.value;
          return (
            <button
              key={o.value} type="button" role="radio" aria-checked={selected} disabled={disabled} onClick={() => onMode(o.value)}
              className={`flex min-h-[4.5rem] items-start gap-3 rounded-xl border p-3.5 text-left outline-none transition-[border-color,background-color,box-shadow] duration-150 focus-visible:ring-2 focus-visible:ring-violet-500 focus-visible:ring-offset-2 disabled:opacity-60 motion-reduce:transition-none dark:focus-visible:ring-offset-slate-900 ${selected ? 'border-violet-500 bg-violet-50/50 shadow-[0_0_0_1px_rgb(139_92_246)] dark:border-violet-400 dark:bg-violet-500/10' : 'border-slate-200 bg-white hover:border-slate-300 dark:border-slate-700 dark:bg-slate-900 dark:hover:border-slate-600'}`}
            >
              <span aria-hidden className={`mt-0.5 flex h-[18px] w-[18px] shrink-0 items-center justify-center rounded-full border ${selected ? 'border-violet-600 bg-violet-600 text-white dark:border-violet-400 dark:bg-violet-500' : 'border-slate-300 bg-white dark:border-slate-600 dark:bg-slate-900'}`}>{selected && <Check size={11} strokeWidth={3} />}</span>
              <span className="min-w-0">
                <span className="block text-sm font-semibold text-slate-900 dark:text-slate-100">{o.title}</span>
                <span className="mt-0.5 block text-[13px] leading-5 text-slate-600 dark:text-slate-400">{o.text}</span>
              </span>
            </button>
          );
        })}
      </div>

      <Reveal open={mode === 'copy'}>
        <div className="pt-4">
          <label htmlFor={`${id}-source`} className="mb-1.5 block text-[13px] font-medium text-slate-700 dark:text-slate-200">{t('Client dont reprendre les réglages')}</label>
          <select id={`${id}-source`} value={templateId} disabled={disabled} onChange={(e) => onTemplate(e.target.value)} aria-invalid={Boolean(error)} aria-describedby={error ? `${id}-source-error` : undefined} className={`${inputClass({ invalid: Boolean(error) })} !h-11`}>
            <option value="">{t('Choisir un client…')}</option>
            {models.map((m) => <option key={m.id} value={m.id}>{m.name}</option>)}
          </select>
          {error && <p id={`${id}-source-error`} role="alert" className="mt-1.5 text-xs font-medium text-rose-600 dark:text-rose-400">{error}</p>}

          <div className="mt-4 grid gap-x-8 gap-y-4 sm:grid-cols-2" aria-live="polite">
            <section aria-labelledby={`${id}-in`}>
              <h5 id={`${id}-in`} className="text-xs font-semibold text-emerald-800 dark:text-emerald-300">{source ? t('Repris de « {name} »', { name: source.name }) : t('Repris')}</h5>
              <ul className="mt-2 space-y-1.5">
                {TEMPLATE_COPIED.map((item) => <li key={item} className="flex items-start gap-2 text-[13px] leading-5 text-slate-800 dark:text-slate-200"><Check size={14} strokeWidth={2.25} aria-hidden className="mt-0.5 shrink-0 text-emerald-600 dark:text-emerald-400" />{t(item)}</li>)}
              </ul>
            </section>
            <section aria-labelledby={`${id}-out`}>
              <h5 id={`${id}-out`} className="text-xs font-semibold text-slate-700 dark:text-slate-300">{t('Jamais repris')}</h5>
              <ul className="mt-2 space-y-1.5">
                {TEMPLATE_NEVER.map((item) => <li key={item} className="flex items-start gap-2 text-[13px] leading-5 text-slate-600 dark:text-slate-400"><Minus size={14} strokeWidth={2.25} aria-hidden className="mt-0.5 shrink-0 text-slate-400 dark:text-slate-500" />{t(item)}</li>)}
              </ul>
            </section>
          </div>
          <p className="mt-3 text-xs leading-5 text-slate-600 dark:text-slate-400">{t('Un réglage resté par défaut chez ce client n’est pas repris.')}</p>
        </div>
      </Reveal>
    </div>
  );
}
