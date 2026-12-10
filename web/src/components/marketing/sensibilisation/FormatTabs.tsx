'use client';

import Image from 'next/image';
import { useId, useRef, useState } from 'react';

export type FormatItem = {
  key: string;
  tab: string;
  verb: string;
  title: string;
  text: string;
  img: { src: string; width: number; height: number; alt: string };
};

/**
 * The learning formats, as a player you can switch: a real capture per format in one stage, chosen from a tab list.
 * Keyboard: arrows move between tabs (automatic activation), Home/End jump to the ends. Every panel stays in the DOM
 * (stacked in one grid cell, so the stage keeps the height of the tallest), inactive ones are inert and hidden from
 * assistive technologies; the change is a short cross-fade, none with reduced motion.
 */
export function FormatTabs({ items, caption }: { items: FormatItem[]; caption: string }) {
  const [active, setActive] = useState(0);
  const base = useId();
  const tabs = useRef<Array<HTMLButtonElement | null>>([]);

  const select = (i: number) => {
    const n = (i + items.length) % items.length;
    setActive(n);
    tabs.current[n]?.focus();
  };
  const onKey = (e: React.KeyboardEvent) => {
    const keys: Record<string, () => void> = {
      ArrowDown: () => select(active + 1), ArrowRight: () => select(active + 1),
      ArrowUp: () => select(active - 1), ArrowLeft: () => select(active - 1),
      Home: () => select(0), End: () => select(items.length - 1),
    };
    const run = keys[e.key];
    if (run) { e.preventDefault(); run(); }
  };

  return (
    <div className="grid gap-8 lg:grid-cols-[minmax(0,0.36fr)_minmax(0,1fr)] lg:gap-12">
      <div role="tablist" aria-label="Formats d’apprentissage" aria-orientation="vertical" onKeyDown={onKey} className="hm-fmt-tabs -mx-5 flex gap-2 overflow-x-auto px-5 pb-1 sm:-mx-8 sm:px-8 lg:mx-0 lg:flex-col lg:gap-1 lg:overflow-visible lg:px-0">
        {items.map((f, i) => {
          const on = i === active;
          return (
            <button
              key={f.key}
              ref={(el) => { tabs.current[i] = el; }}
              id={`${base}-t${i}`}
              type="button"
              role="tab"
              aria-selected={on}
              aria-controls={`${base}-p${i}`}
              tabIndex={on ? 0 : -1}
              onClick={() => setActive(i)}
              className={`hm-fmt-tab group shrink-0 rounded-full px-4 py-2.5 text-left outline-none transition-colors lg:rounded-xl lg:px-5 lg:py-4 ${on ? 'bg-white text-ink lg:bg-white/[0.07] lg:text-white' : 'bg-white/[0.06] text-mist hover:text-white lg:bg-transparent'}`}
            >
              <span className={`hidden font-mono text-[11px] uppercase tracking-[0.16em] lg:block ${on ? 'text-sky-300' : 'text-white/35'}`}>{String(i + 1).padStart(2, '0')} · {f.verb}</span>
              <span className="block whitespace-nowrap text-[15px] font-semibold tracking-tight lg:mt-1 lg:text-lg">{f.tab}</span>
            </button>
          );
        })}
      </div>

      <div data-fmt-stage className="grid min-w-0">
        {items.map((f, i) => {
          const on = i === active;
          return (
            <div
              key={f.key}
              id={`${base}-p${i}`}
              role="tabpanel"
              aria-labelledby={`${base}-t${i}`}
              aria-hidden={!on}
              inert={!on}
              data-on={on}
              className="hm-fmt-panel min-w-0 [grid-area:1/1]"
            >
              <div className="overflow-hidden rounded-[16px] bg-white ring-1 ring-white/10 shadow-[0_50px_100px_-40px_rgba(0,0,0,0.75)]">
                <div aria-hidden className="flex h-8 items-center gap-2 border-b border-slate-200/80 bg-[#f6f5fb] px-3.5">
                  <span className="h-2 w-2 rounded-full bg-sky-600/70" />
                  <span className="truncate font-mono text-[11px] tracking-wide text-slate-500">Formation · {f.tab}</span>
                </div>
                <Image src={f.img.src} width={f.img.width} height={f.img.height} alt={f.img.alt} sizes="(min-width: 1248px) 760px, (min-width: 1024px) 62vw, 100vw" className="block h-auto w-full" />
              </div>
              <div className="mt-7 grid gap-3 lg:grid-cols-[minmax(0,0.9fr)_minmax(0,1.1fr)] lg:gap-10">
                <h3 className="text-[clamp(1.35rem,2.2vw,1.75rem)] font-semibold leading-tight tracking-[-0.03em] text-white">{f.title}</h3>
                <p className="leading-7 text-mist">{f.text}</p>
              </div>
            </div>
          );
        })}
        <p className="mt-6 text-xs leading-5 text-mist/80 [grid-row:2]">{caption}</p>
      </div>
    </div>
  );
}
