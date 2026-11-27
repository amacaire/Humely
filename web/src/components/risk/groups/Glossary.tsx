"use client";

import { ChevronDown } from 'lucide-react';
import { GLOSSARY, type GlossaryKey } from '../../../lib/risk-groups';
import { FOCUS } from '../risk-ui';

const ORDER: GlossaryKey[] = ['maturity', 'measured', 'coverage', 'evolution', 'reporting', 'focus'];

/** The same definitions as the information buttons, readable without hovering — the way in on a phone and for assistive technology. Closed by default: no permanent text. */
export function Glossary() {
  return (
    <details className="group rounded-2xl border border-slate-200/80 bg-white dark:border-slate-800 dark:bg-slate-900">
      <summary className={`flex min-h-11 cursor-pointer list-none items-center justify-between gap-3 rounded-2xl px-5 py-3 text-sm font-semibold text-slate-800 sm:px-6 dark:text-slate-200 [&::-webkit-details-marker]:hidden ${FOCUS}`}>
        Comment lire ces indicateurs
        <ChevronDown size={16} aria-hidden className="shrink-0 text-slate-500 transition-transform group-open:rotate-180 motion-reduce:transition-none" />
      </summary>
      <dl className="grid gap-x-8 gap-y-4 border-t border-slate-100 px-5 py-5 sm:grid-cols-2 sm:px-6 dark:border-slate-800">
        {ORDER.map((key) => (
          <div key={key}>
            <dt className="text-[13px] font-semibold text-slate-950 dark:text-slate-100">{GLOSSARY[key].term}</dt>
            <dd className="mt-0.5 text-xs leading-5 text-slate-600 dark:text-slate-400">{GLOSSARY[key].text}</dd>
          </div>
        ))}
      </dl>
    </details>
  );
}
