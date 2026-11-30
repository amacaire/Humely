"use client";

import Link from 'next/link';
import { ArrowRight, Lightbulb } from 'lucide-react';
import type { Suggestion } from '../../../lib/league-pilotage';
import { PANEL, PanelHeading } from './parts';

/** A few things worth doing, each with the figure that triggers it. Nothing here points at a person, and the list is empty when nothing needs attention. */
export function Suggestions({ items }: { items: Suggestion[] }) {
  return (
    <section aria-labelledby="pilot-suggestions" className={`${PANEL} flex flex-col`}>
      <PanelHeading id="pilot-suggestions" title={<span className="flex items-center gap-2"><Lightbulb size={18} aria-hidden className="text-amber-600" />Pour aller plus loin</span>} description="Des pistes pour l’engagement, chacune avec le chiffre qui la justifie." />
      {items.length === 0 ? <p className="text-sm leading-6 text-slate-700 dark:text-slate-300">Rien à signaler : les indicateurs de la période n’appellent pas d’action particulière.</p> : (
        <ul className="space-y-4">
          {items.map((s) => (
            <li key={s.id + s.title} className="border-l-2 border-amber-400 pl-4">
              <p className="text-sm font-bold text-slate-950 dark:text-slate-100">{s.title}</p>
              <p className="mt-1 text-sm leading-6 text-slate-700 dark:text-slate-300">{s.why}</p>
              {s.href && s.hrefLabel && (s.href.startsWith('#') ? <a href={s.href} className="mt-1.5 inline-flex min-h-9 items-center gap-1.5 text-sm font-semibold text-violet-700 hover:underline dark:text-violet-300">{s.hrefLabel}<ArrowRight size={14} aria-hidden /></a> : <Link href={s.href} className="mt-1.5 inline-flex min-h-9 items-center gap-1.5 text-sm font-semibold text-violet-700 hover:underline dark:text-violet-300">{s.hrefLabel}<ArrowRight size={14} aria-hidden /></Link>)}
            </li>
          ))}
        </ul>
      )}
    </section>
  );
}
