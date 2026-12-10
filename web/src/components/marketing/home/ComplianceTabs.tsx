'use client';

import Link from 'next/link';
import { useRef, useState } from 'react';
import { ArrowRight, Check, Minus } from 'lucide-react';
import { COMPLIANCE } from './content';

/**
 * NIS2 / RGPD / ISO 27001 as an ARIA tab list (arrow keys, Home/End). Each panel says what Humely brings and, just as
 * visibly, what it does not cover. Inactive panels stay in the DOM (hidden), so the content is indexable.
 */
export function ComplianceTabs() {
  const [active, setActive] = useState(0);
  const tabs = useRef<(HTMLButtonElement | null)[]>([]);

  const onKey = (e: React.KeyboardEvent, i: number) => {
    const n = COMPLIANCE.length;
    const next = e.key === 'ArrowRight' ? (i + 1) % n : e.key === 'ArrowLeft' ? (i - 1 + n) % n : e.key === 'Home' ? 0 : e.key === 'End' ? n - 1 : -1;
    if (next < 0) return;
    e.preventDefault();
    setActive(next);
    tabs.current[next]?.focus();
  };

  return (
    <div>
      <div role="tablist" aria-label="Référentiels" className="flex gap-1 border-b border-hairline">
        {COMPLIANCE.map((c, i) => (
          <button
            key={c.id}
            ref={(el) => { tabs.current[i] = el; }}
            id={`hm-tab-${c.id}`}
            role="tab"
            type="button"
            aria-selected={active === i}
            aria-controls={`hm-panel-${c.id}`}
            tabIndex={active === i ? 0 : -1}
            onClick={() => setActive(i)}
            onKeyDown={(e) => onKey(e, i)}
            className={`relative -mb-px min-h-12 px-4 text-base font-semibold tracking-tight outline-none transition-colors focus-visible:bg-paper sm:px-6 sm:text-lg ${active === i ? 'text-ink' : 'text-slate-500 hover:text-ink'}`}
          >
            {c.name}
            <span aria-hidden className={`absolute inset-x-3 bottom-0 h-0.5 origin-left bg-signal transition-transform duration-300 motion-reduce:transition-none sm:inset-x-5 ${active === i ? 'scale-x-100' : 'scale-x-0'}`} />
          </button>
        ))}
      </div>

      {COMPLIANCE.map((c, i) => (
        <div key={c.id} id={`hm-panel-${c.id}`} role="tabpanel" aria-labelledby={`hm-tab-${c.id}`} hidden={active !== i} tabIndex={0} className="hm-tabpanel pt-8 outline-none">
          <p className="font-mono text-xs uppercase tracking-[0.14em] text-slate-500">{c.context}</p>
          <div className="mt-8 grid gap-10 md:grid-cols-[1.35fr_1fr] md:gap-14">
            <div>
              <h3 className="text-sm font-semibold text-ink">Ce que Humely apporte</h3>
              <ul className="mt-4 space-y-4">
                {c.brings.map((b) => (
                  <li key={b} className="flex gap-3 leading-7 text-slate-700"><Check size={18} aria-hidden className="mt-1 shrink-0 text-signal" />{b}</li>
                ))}
              </ul>
            </div>
            <div className="md:border-l md:border-hairline md:pl-10">
              <h3 className="text-sm font-semibold text-ink">Ce qu’il ne couvre pas</h3>
              <ul className="mt-4 space-y-4">
                {c.not.map((b) => (
                  <li key={b} className="flex gap-3 leading-7 text-slate-500"><Minus size={18} aria-hidden className="mt-1 shrink-0 text-slate-400" />{b}</li>
                ))}
              </ul>
            </div>
          </div>
          <Link href={c.href} className="hm-link mt-10 inline-flex items-center gap-2">Lire la page {c.name}, articles et limites compris <ArrowRight size={14} aria-hidden /></Link>
        </div>
      ))}
    </div>
  );
}
