import type { ReactNode } from 'react';

/** One panel for a whole configuration: its sections are separated by hairlines, not stacked as separate cards. */
export function FormPanel({ children, className = '' }: { children: ReactNode; className?: string }) {
  return <div className={`divide-y divide-slate-100 rounded-2xl border border-slate-200/80 bg-white dark:divide-slate-800 dark:border-slate-800 dark:bg-slate-900 ${className}`}>{children}</div>;
}

/** A section of a panel: what it is for in a title and one sentence, then its fields. */
export function FormBlock({ id, title, description, children, aside }: { id: string; title: string; description?: string; children: ReactNode; aside?: ReactNode }) {
  return (
    <section id={id} aria-labelledby={`${id}-title`} className="scroll-mt-28 px-5 py-6 sm:px-6">
      <div className="flex flex-wrap items-start justify-between gap-x-6 gap-y-2">
        <div className="max-w-xl">
          <h2 id={`${id}-title`} className="text-base font-semibold text-slate-950 dark:text-slate-100">{title}</h2>
          {description && <p className="mt-0.5 text-sm leading-6 text-slate-600 dark:text-slate-400">{description}</p>}
        </div>
        {aside}
      </div>
      <div className="mt-5">{children}</div>
    </section>
  );
}
