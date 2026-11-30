import type { ReactNode } from 'react';

/** Title with the section's single main action on its row, then one sentence (and anything that qualifies it) below. */
export function SectionHeader({ id, title, description, action, children }: { id: string; title: string; description: string; action?: ReactNode; children?: ReactNode }) {
  return (
    <div>
      <div className="flex flex-wrap items-center justify-between gap-x-6 gap-y-3">
        <h2 id={id} className="text-lg font-semibold tracking-tight text-slate-950 dark:text-slate-100">{title}</h2>
        {action}
      </div>
      <p className="mt-1 max-w-2xl text-sm leading-6 text-slate-600 dark:text-slate-400">{description}</p>
      {children}
    </div>
  );
}
