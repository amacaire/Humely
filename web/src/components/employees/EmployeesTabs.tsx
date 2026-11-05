"use client";

import Link from 'next/link';

/** Employés | Groupes: the two views of the same population, one click apart — each with its count when known. */
export function EmployeesTabs({ current, counts }: { current: 'employees' | 'groups'; counts?: { employees?: number; groups?: number } }) {
  const tabs = [{ id: 'employees', label: 'Employés', href: '/employees', count: counts?.employees }, { id: 'groups', label: 'Groupes', href: '/employees/groups', count: counts?.groups }] as const;
  return (
    <nav aria-label="Sections" className="flex gap-1 border-b border-slate-200 dark:border-slate-800">
      {tabs.map((t) => (
        <Link key={t.id} href={t.href} aria-current={current === t.id ? 'page' : undefined} className={`-mb-px inline-flex min-h-11 items-center gap-1.5 border-b-2 px-4 text-sm font-semibold ${current === t.id ? 'border-violet-600 text-violet-700 dark:border-violet-400 dark:text-violet-300' : 'border-transparent text-slate-500 hover:text-slate-800 dark:text-slate-400 dark:hover:text-slate-200'}`}>
          {t.label}{t.count !== undefined && <span className="text-xs font-medium tabular-nums text-slate-400 dark:text-slate-500">{t.count}</span>}
        </Link>
      ))}
    </nav>
  );
}
