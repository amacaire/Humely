"use client";

import Link from 'next/link';
import { ArrowLeft } from 'lucide-react';
import { FOCUS } from '../risk-ui';

/** The page's title is the group: the first thing to know is whose maturity this is. While it loads, the title stays generic — never a guessed name. */
export function GroupHeading({ group }: { group: { id: string; name: string } | null }) {
  return (
    <header>
      <Link href="/risk/groups" className={`-ml-1 inline-flex min-h-9 items-center gap-1.5 rounded-lg px-1 text-xs font-semibold text-slate-600 hover:text-slate-900 dark:text-slate-400 dark:hover:text-slate-200 ${FOCUS}`}><ArrowLeft size={14} aria-hidden />Tous les groupes</Link>
      <p className="mt-1 text-xs font-semibold uppercase tracking-[0.12em] text-slate-600 dark:text-slate-400">Maturité du groupe</p>
      <h2 className="mt-0.5 break-words text-2xl font-bold tracking-tight text-slate-950 dark:text-slate-100 sm:text-3xl">{group ? group.name : 'Chargement du groupe…'}</h2>
    </header>
  );
}
