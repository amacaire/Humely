"use client";

import { Suspense } from 'react';
import { PortfolioNav } from './PortfolioNav';
import { ScopeBar } from './ScopeBar';

/**
 * The frame the portfolio pages share: a title with what it is for, the page's own actions, the five areas (tabs), and — on the pages that look at several clients —
 * the scope. Same structure everywhere, so that "where am I, and which clients am I looking at" is always answered in the same place.
 */
export function PortfolioShell({ title, description, actions, scoped = true, tools = true, shown, width = 'max-w-[1450px]', children }: {
  title: string; description?: React.ReactNode; actions?: React.ReactNode; scoped?: boolean;
  /** Show the tabs and the scope. A single-organisation account has no portfolio to navigate: it sees the title and the list only. */
  tools?: boolean; shown?: number | null; width?: string; children: React.ReactNode;
}) {
  return (
    <div className={`mx-auto space-y-6 ${width}`}>
      <div className="flex flex-wrap items-end justify-between gap-x-6 gap-y-3">
        <div className="min-w-0 max-w-3xl">
          <h1 className="text-2xl font-bold tracking-tight text-slate-950 dark:text-slate-100">{title}</h1>
          {description && <p className="mt-1 text-sm leading-6 text-slate-600 dark:text-slate-400">{description}</p>}
        </div>
        {actions && <div className="flex flex-wrap items-center gap-2">{actions}</div>}
      </div>
      {tools && <PortfolioNav />}
      {tools && scoped && <Suspense fallback={<div className="h-12 rounded-xl border border-slate-200 dark:border-slate-800" aria-hidden />}><ScopeBar shown={shown} /></Suspense>}
      {children}
    </div>
  );
}

/** Every page that reads the scope from the URL is wrapped in this: Next needs a Suspense boundary around `useSearchParams`. */
export function PageLoading() {
  return <p role="status" className="text-sm text-slate-600 dark:text-slate-400">Chargement…</p>;
}
