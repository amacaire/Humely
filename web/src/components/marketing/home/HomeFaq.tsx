'use client';

import { useId, useState } from 'react';
import { Plus } from 'lucide-react';

/**
 * Accordion of the last objections. Real buttons with aria-expanded/aria-controls; the panel opens with a 220 ms
 * grid-row transition (no height measurement, no layout thrash) and stays in the DOM so search engines and
 * in-page search find every answer. Several answers can be open at once.
 */
export function HomeFaq({ items }: { items: { q: string; a: string }[] }) {
  const [open, setOpen] = useState<number | null>(0);
  const base = useId();

  return (
    <ul className="border-t border-hairline">
      {items.map((f, i) => {
        const isOpen = open === i;
        const panel = `${base}-p${i}`;
        const btn = `${base}-b${i}`;
        return (
          <li key={f.q} data-up className="border-b border-hairline">
            <h3>
              <button
                id={btn}
                type="button"
                aria-expanded={isOpen}
                aria-controls={panel}
                onClick={() => setOpen(isOpen ? null : i)}
                className="group flex min-h-16 w-full items-center justify-between gap-6 py-5 text-left text-lg font-medium tracking-tight text-ink outline-none transition-colors hover:text-signal focus-visible:text-signal focus-visible:underline"
              >
                {f.q}
                <span aria-hidden className={`flex h-9 w-9 shrink-0 items-center justify-center rounded-full ring-1 transition-[transform,background-color,color] duration-200 motion-reduce:transition-none ${isOpen ? 'rotate-45 bg-ink text-white ring-ink' : 'text-ink ring-hairline group-hover:ring-signal/40'}`}>
                  <Plus size={16} />
                </span>
              </button>
            </h3>
            <div id={panel} role="region" aria-labelledby={btn} className={`grid transition-[grid-template-rows] duration-200 ease-out motion-reduce:transition-none ${isOpen ? 'grid-rows-[1fr]' : 'grid-rows-[0fr]'}`}>
              <div className="overflow-hidden" inert={!isOpen}>
                <p className="max-w-[62ch] pb-6 pr-12 leading-7 text-slate-600">{f.a}</p>
              </div>
            </div>
          </li>
        );
      })}
    </ul>
  );
}
