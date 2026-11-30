"use client";

import type { ReactNode } from 'react';
import { ShieldCheck } from 'lucide-react';
import { useT } from '../../lib/i18n';

/**
 * The building blocks of a settings page, so that every page reads the same way: a titled section holding rows, a row being one setting — what it
 * is and what it changes on the left, the control on the right (stacked on a narrow screen). A row can carry an `id`: it is the anchor that the
 * settings search (and a link from another page) lands on.
 */
export function SettingsSection({ id, title, description, children }: { id: string; title: string; description?: string; children: ReactNode }) {
  return (
    <section aria-labelledby={id} className="rounded-2xl border border-slate-200/80 bg-white px-6 dark:border-slate-800 dark:bg-slate-900">
      <div className="border-b border-slate-100 py-4 dark:border-slate-800">
        <h2 id={id} className="text-base font-semibold text-slate-950 dark:text-slate-100">{title}</h2>
        {description && <p className="mt-0.5 text-sm text-slate-600 dark:text-slate-400">{description}</p>}
      </div>
      <div className="divide-y divide-slate-100 dark:divide-slate-800">{children}</div>
    </section>
  );
}

export function SettingsRow({ id, label, htmlFor, labelId, help, children }: { id?: string; label: string; htmlFor?: string; labelId?: string; help?: ReactNode; children: ReactNode }) {
  return (
    <div id={id} className="grid gap-x-10 gap-y-3 py-5 lg:grid-cols-[minmax(0,17rem)_minmax(0,1fr)]">
      <div>
        {htmlFor
          ? <label htmlFor={htmlFor} className="text-sm font-medium text-slate-900 dark:text-slate-100">{label}</label>
          : <p id={labelId} className="text-sm font-medium text-slate-900 dark:text-slate-100">{label}</p>}
        {help && <div id={htmlFor ? `${htmlFor}-help` : undefined} className="mt-1 text-xs leading-5 text-slate-600 dark:text-slate-400">{help}</div>}
      </div>
      <div className="min-w-0 max-w-xl">{children}</div>
    </div>
  );
}

/** What a setting changes, said plainly and in one place: a short list under the setting, not a paragraph in its label. */
export function SettingsFacts({ title, items }: { title?: string; items: Array<{ label?: string; text: string }> }) {
  return (
    <div className="py-5">
      {title && <p className="mb-2 text-xs font-semibold text-slate-700 dark:text-slate-300">{title}</p>}
      <ul className="space-y-2 text-[13px] leading-5 text-slate-700 dark:text-slate-300">
        {items.map((item) => (
          <li key={item.text} className="flex items-start gap-2">
            <ShieldCheck size={15} aria-hidden className="mt-0.5 shrink-0 text-emerald-600 dark:text-emerald-400" />
            <span>{item.label && <strong className="font-semibold text-slate-900 dark:text-slate-100">{item.label} </strong>}{item.text}</span>
          </li>
        ))}
      </ul>
    </div>
  );
}

export const settingsInput = 'h-11 w-full rounded-xl border border-slate-200 bg-white px-3.5 text-sm text-slate-900 outline-none placeholder:text-slate-500 focus-visible:border-violet-400 focus-visible:ring-2 focus-visible:ring-violet-400/30 disabled:opacity-60 dark:border-slate-700 dark:bg-slate-950 dark:text-slate-100 dark:placeholder:text-slate-400';

/**
 * An on/off setting. The switch states its position in words ("Activé" / "Désactivé"), not only in colour, and the line under the description says what
 * happens in the state it is in — so nobody has to guess what flipping it will do. `children` are the settings that only exist while it is on.
 */
export function SettingsToggle({ id, label, description, checked, onChange, disabled, consequence, badge, children }: {
  id: string;
  label: string;
  description?: ReactNode;
  checked: boolean;
  onChange: (next: boolean) => void;
  disabled?: boolean;
  /** What happens when it is on / off. */
  consequence?: { on?: string; off?: string };
  badge?: ReactNode;
  children?: ReactNode;
}) {
  const t = useT();
  const labelId = `${id}-label`;
  const stateText = checked ? t('Activé') : t('Désactivé');
  const line = checked ? consequence?.on : consequence?.off;
  return (
    <div id={id} className="py-5">
      <div className="flex items-start justify-between gap-6">
        <div className="min-w-0">
          <p id={labelId} className="flex flex-wrap items-center gap-2 text-sm font-medium text-slate-900 dark:text-slate-100">{label}{badge}</p>
          {description && <div id={`${id}-help`} className="mt-1 max-w-2xl text-xs leading-5 text-slate-600 dark:text-slate-400">{description}</div>}
          {line && <p className="mt-1.5 max-w-2xl text-[13px] leading-5 text-slate-700 dark:text-slate-300">{line}</p>}
        </div>
        <div className="flex shrink-0 items-center gap-2.5">
          <span aria-hidden className={`w-[4.5rem] text-right text-xs font-semibold ${checked ? 'text-violet-700 dark:text-violet-300' : 'text-slate-600 dark:text-slate-400'}`}>{stateText}</span>
          <button
            type="button"
            role="switch"
            aria-checked={checked}
            aria-labelledby={labelId}
            aria-describedby={description ? `${id}-help` : undefined}
            disabled={disabled}
            onClick={() => onChange(!checked)}
            className={`relative inline-flex h-6 w-11 shrink-0 items-center rounded-full outline-none transition-colors focus-visible:ring-2 focus-visible:ring-violet-400 focus-visible:ring-offset-2 disabled:cursor-not-allowed disabled:opacity-50 motion-reduce:transition-none dark:focus-visible:ring-offset-slate-900 ${checked ? 'bg-violet-600 dark:bg-violet-500' : 'bg-slate-300 dark:bg-slate-600'}`}
          >
            <span aria-hidden className={`inline-block h-5 w-5 rounded-full bg-white shadow transition-transform motion-reduce:transition-none ${checked ? 'translate-x-[22px]' : 'translate-x-0.5'}`} />
          </button>
        </div>
      </div>
      {checked && children && <div className="mt-4 max-w-xl">{children}</div>}
    </div>
  );
}
