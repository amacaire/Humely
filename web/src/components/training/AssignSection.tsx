import type { ReactNode } from 'react';

/** One step of the assignment form: a heading, what it is for, and its content — the same spacing everywhere, no box around it. */
export function AssignSection({ title, optional = false, hint, children }: { title: string; optional?: boolean; hint?: ReactNode; children: ReactNode }) {
  return (
    <section className="space-y-3">
      <div>
        <h4 className="text-sm font-semibold text-slate-950 dark:text-slate-50">{title}{optional && <span className="ml-1.5 font-normal text-slate-600 dark:text-slate-400">(facultatif)</span>}</h4>
        {hint && <p className="mt-0.5 text-[13px] leading-5 text-slate-600 dark:text-slate-400">{hint}</p>}
      </div>
      {children}
    </section>
  );
}
