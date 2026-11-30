import type { ReactNode } from 'react';

/** Three (or two) short facts side by side, set apart by hairlines — not boxes. Each is a title and a sentence; stacked on a narrow screen. */
export function FactColumns({ items, label }: { items: Array<{ title: string; text: ReactNode }>; label: string }) {
  return (
    <dl aria-label={label} className={`grid gap-y-6 ${items.length === 2 ? 'md:grid-cols-2' : 'md:grid-cols-3'} md:divide-x md:divide-slate-200 dark:md:divide-slate-700`}>
      {items.map((item, i) => (
        <div key={item.title} className={`${i > 0 ? 'md:pl-6' : ''} ${i < items.length - 1 ? 'md:pr-6' : ''}`}>
          <dt className="text-sm font-semibold text-slate-950 dark:text-slate-100">{item.title}</dt>
          <dd className="mt-1 text-[13px] leading-5 text-slate-600 dark:text-slate-400">{item.text}</dd>
        </div>
      ))}
    </dl>
  );
}
