"use client";

import { ChevronDown } from 'lucide-react';
import { useId, useState } from 'react';
import { BAND_META, MATURITY_THRESHOLDS, type ProfileBehavior } from '../../../lib/risk';
import { BEHAVIOR_TEACHING } from '../../../lib/risk-people';
import { distinctFacts } from '../../../lib/risk-report';
import { FOCUS } from '../risk-ui';

const H = 'text-[11px] font-semibold uppercase tracking-[0.1em] text-slate-500 dark:text-slate-400';

/** A behaviour on its OWN 0–100 scale (higher = better), the two thresholds marked: it is never to be compared with the index of risk, which runs the other way. */
export function MasteryBar({ behavior }: { behavior: ProfileBehavior }) {
  const band = BAND_META[behavior.band];
  return (
    <div className="relative h-2 overflow-hidden rounded-full bg-slate-100 dark:bg-slate-800" role="img" aria-label={behavior.mastery === null ? `${behavior.label} : pas encore mesuré` : `${behavior.label} : maîtrise ${behavior.mastery} sur 100, niveau ${band.label}`}>
      {behavior.mastery !== null && <div className={`h-full rounded-full ${band.bar}`} style={{ width: `${behavior.mastery}%` }} />}
      {[MATURITY_THRESHOLDS.practice, MATURITY_THRESHOLDS.solid].map((t) => <span key={t} aria-hidden className="absolute top-0 h-full w-0.5 bg-white dark:bg-slate-900" style={{ left: `${t}%` }} />)}
    </div>
  );
}

/**
 * One behaviour: its name, its level in words and on its bar, what was observed in a sentence — and, one click away, why it matters in general, the reflex to strengthen
 * and the facts the evaluation holds on it. `featured` is the behaviour to start with: open from the start, set apart by a rule on its side, not by an alarm.
 */
export function BehaviorRow({ behavior, facts, featured = false }: { behavior: ProfileBehavior; facts: string[]; featured?: boolean }) {
  const band = BAND_META[behavior.band];
  const [open, setOpen] = useState(featured);
  const regionId = useId();
  const teaching = BEHAVIOR_TEACHING[behavior.key];
  const extra = distinctFacts(behavior.finding, facts);
  return (
    <li className={`relative ${featured ? 'rounded-xl bg-orange-50/60 p-4 ring-1 ring-inset ring-orange-200/70 dark:bg-orange-500/10 dark:ring-orange-500/25' : ''}`}>
      {featured && <p className="mb-2 text-[11px] font-bold uppercase tracking-[0.12em] text-orange-800 dark:text-orange-300">À travailler en premier</p>}
      <div className="flex items-baseline justify-between gap-3">
        <h4 className="text-[15px] font-bold text-slate-950 dark:text-slate-100">{behavior.label}</h4>
        <span className={`shrink-0 text-xs font-bold ${band.text}`}>{band.label}{behavior.mastery !== null ? ` · ${behavior.mastery}/100` : ''}</span>
      </div>
      <div className="mt-2"><MasteryBar behavior={behavior} /></div>
      <p className="mt-2 text-[13px] leading-6 text-slate-800 dark:text-slate-200">{behavior.finding}</p>
      <button type="button" onClick={() => setOpen((v) => !v)} aria-expanded={open} aria-controls={regionId} className={`mt-1 inline-flex min-h-9 items-center gap-1.5 rounded-md px-1 text-xs font-semibold text-violet-700 hover:underline dark:text-violet-300 ${FOCUS}`}>
        {open ? 'Masquer le détail' : 'Pourquoi et quel réflexe'}<ChevronDown size={13} aria-hidden className={`transition-transform duration-200 motion-reduce:transition-none ${open ? 'rotate-180' : ''}`} />
      </button>
      <div id={regionId} className={`grid transition-[grid-template-rows] duration-200 ease-out motion-reduce:transition-none ${open ? 'grid-rows-[1fr]' : 'grid-rows-[0fr]'}`} {...(open ? {} : { inert: true })}>
        <div className="min-h-0 overflow-hidden">
          <dl className="space-y-3 pb-1 pt-2">
            <div><dt className={H}>Pourquoi c’est important</dt><dd className="mt-1 text-[13px] leading-6 text-slate-700 dark:text-slate-300">{teaching.why}</dd></div>
            <div><dt className={H}>Le réflexe à renforcer</dt><dd className="mt-1 text-[13px] leading-6 text-slate-700 dark:text-slate-300">{behavior.definition}</dd></div>
            {extra.length > 0 && <div><dt className={H}>Autres faits relevés</dt><dd><ul className="mt-1 space-y-1">{extra.map((f) => <li key={f} className="flex gap-2 text-[13px] leading-5 text-slate-700 dark:text-slate-300"><span aria-hidden className="mt-2 h-1 w-1 shrink-0 rounded-full bg-slate-400" />{f}</li>)}</ul></dd></div>}
          </dl>
        </div>
      </div>
    </li>
  );
}
