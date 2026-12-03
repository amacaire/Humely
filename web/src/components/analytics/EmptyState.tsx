"use client";

import { type LucideIcon, Sparkles } from 'lucide-react';

export function EmptyState({
  icon: Icon = Sparkles,
  title,
  description,
  action,
}: {
  icon?: LucideIcon;
  title: string;
  description: string;
  action?: React.ReactNode;
}) {
  return (
    <div className="flex flex-col items-center justify-center gap-3 rounded-2xl border border-dashed border-slate-200 bg-slate-50/50 px-6 py-12 text-center dark:border-slate-700 dark:bg-slate-900/50">
      <span className="flex h-10 w-10 items-center justify-center rounded-xl bg-white text-violet-500 shadow-sm dark:bg-slate-800 dark:text-violet-400 dark:shadow-none"><Icon size={18} aria-hidden /></span>
      <p className="text-sm font-semibold text-slate-700 dark:text-slate-200">{title}</p>
      <p className="max-w-md text-sm leading-6 text-slate-600 dark:text-slate-400">{description}</p>
      {action && <div className="mt-1">{action}</div>}
    </div>
  );
}
