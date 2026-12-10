'use client';

import Link from 'next/link';
import { useId, useRef, useState } from 'react';
import { LEVELS, MATRIX, type Level } from './content';

const PRODUCT_LINK: Record<string, { href: string; tone: string }> = {
  Simulation: { href: '/produits/simulation', tone: 'bg-rose-50 text-rose-800 ring-rose-200' },
  Sensibilisation: { href: '/produits/sensibilisation', tone: 'bg-sky-50 text-sky-800 ring-sky-200' },
  'Risque humain': { href: '/produits/risques-humains', tone: 'bg-amber-50 text-amber-900 ring-amber-200' },
  Sentinel: { href: '/produits/sentinel', tone: 'bg-cyan-50 text-cyan-900 ring-cyan-200' },
};

const FILTERS: Array<{ key: Level | 'tout'; label: string }> = [
  { key: 'tout', label: 'Tout' },
  { key: 'directe', label: 'Directe' },
  { key: 'partielle', label: 'Partielle' },
  { key: 'complementaire', label: 'Complémentaire' },
  { key: 'hors', label: 'Hors périmètre' },
];

function Detail({ row }: { row: (typeof MATRIX)[number] }) {
  const lv = LEVELS[row.level];
  return (
    <div key={row.id} className="hm-matrix-in">
      <div className="flex flex-wrap items-center gap-3">
        <span className="rounded-md border border-violet-200 bg-white px-2 py-0.5 font-mono text-[12px] text-violet-800">{row.ref}</span>
        <span className={`rounded-full px-2.5 py-1 text-[12px] font-semibold ${lv.chip}`}>{lv.label}</span>
      </div>
      <h3 className="mt-4 text-[clamp(1.35rem,2.2vw,1.75rem)] font-semibold leading-tight tracking-[-0.03em]">{row.title}</h3>
      <dl className="mt-6 space-y-5">
        <div>
          <dt className="font-mono text-[11px] uppercase tracking-[0.14em] text-slate-500">L’enjeu, en substance</dt>
          <dd className="mt-1.5 leading-7 text-slate-700">{row.stake}</dd>
        </div>
        <div>
          <dt className="font-mono text-[11px] uppercase tracking-[0.14em] text-slate-500">Ce que l’organisation cherche à mettre en place</dt>
          <dd className="mt-1.5 leading-7 text-slate-700">{row.expect}</dd>
        </div>
        <div className={`rounded-xl p-4 ${row.level === 'hors' ? 'bg-slate-50' : 'bg-violet-50/70'}`}>
          <dt className="font-mono text-[11px] uppercase tracking-[0.14em] text-violet-800">Ce que Humely permet</dt>
          <dd className="mt-1.5 leading-7 text-ink">{row.humely}</dd>
          {row.products.length > 0 && (
            <dd className="mt-3 flex flex-wrap gap-2">
              {row.products.map((p, i) => (
                <Link key={p} href={PRODUCT_LINK[p].href} style={{ animationDelay: `${120 + i * 90}ms` }} className={`hm-matrix-chip rounded-full px-3 py-1 text-[13px] font-semibold ring-1 outline-none transition-transform hover:-translate-y-px focus-visible:ring-2 focus-visible:ring-violet-600 ${PRODUCT_LINK[p].tone}`}>
                  Humely {p}
                </Link>
              ))}
            </dd>
          )}
        </div>
        <div>
          <dt className="font-mono text-[11px] uppercase tracking-[0.14em] text-slate-500">Limites</dt>
          <dd className="mt-1.5 leading-7 text-slate-600">{row.limit}</dd>
        </div>
      </dl>
    </div>
  );
}

/**
 * The NIS2 / Humely matrix: pick a dimension, read the stake, what the organisation must set up, what Humely really does
 * and where it stops. A filter narrows the list by level of contribution. Desktop: list + sticky panel. Phone: the detail
 * opens under the chosen row. Arrows move between rows. Contribution levels qualify a function, never compliance.
 */
export function NisMatrix() {
  const [filter, setFilter] = useState<Level | 'tout'>('tout');
  const [selected, setSelected] = useState(MATRIX[0].id);
  const base = useId();
  const buttons = useRef<Record<string, HTMLButtonElement | null>>({});
  const rows = MATRIX.filter((r) => filter === 'tout' || r.level === filter);
  const current = MATRIX.find((r) => r.id === selected) ?? MATRIX[0];

  const pickFilter = (f: Level | 'tout') => {
    setFilter(f);
    const first = MATRIX.find((r) => f === 'tout' || r.level === f);
    if (first) setSelected(first.id);
  };
  const onKey = (e: React.KeyboardEvent, i: number) => {
    const next = e.key === 'ArrowDown' ? i + 1 : e.key === 'ArrowUp' ? i - 1 : null;
    if (next === null) return;
    e.preventDefault();
    const r = rows[(next + rows.length) % rows.length];
    setSelected(r.id);
    buttons.current[r.id]?.focus();
  };

  return (
    <div>
      <div role="group" aria-label="Filtrer par niveau de contribution" className="-mx-5 flex gap-2 overflow-x-auto px-5 pb-1 sm:mx-0 sm:flex-wrap sm:px-0">
        {FILTERS.map((f) => (
          <button
            key={f.key}
            type="button"
            aria-pressed={filter === f.key}
            onClick={() => pickFilter(f.key)}
            className={`shrink-0 rounded-full px-4 py-2 text-[13.5px] font-medium outline-none transition-colors focus-visible:ring-2 focus-visible:ring-violet-600 ${filter === f.key ? 'bg-ink text-white' : 'bg-white text-slate-700 ring-1 ring-hairline hover:ring-violet-300'}`}
          >
            {f.key !== 'tout' && <span aria-hidden className={`mr-2 inline-block h-2.5 w-2.5 rounded-full align-middle ${LEVELS[f.key].dot}`} />}
            {f.label}
          </button>
        ))}
      </div>

      <div className="mt-8 grid gap-8 lg:grid-cols-[minmax(0,0.9fr)_minmax(0,1.1fr)] lg:gap-12">
        <ul aria-label="Dimensions de NIS2" className="border-t border-hairline">
          {rows.map((r, i) => {
            const on = r.id === current.id;
            return (
              <li key={r.id} className="border-b border-hairline">
                <button
                  ref={(el) => { buttons.current[r.id] = el; }}
                  type="button"
                  aria-pressed={on}
                  aria-controls={`${base}-detail`}
                  onClick={() => setSelected(r.id)}
                  onKeyDown={(e) => onKey(e, i)}
                  className={`group grid w-full grid-cols-[1rem_minmax(0,1fr)_auto] items-center gap-3 py-4 pl-3 pr-2 text-left outline-none transition-colors focus-visible:bg-violet-50 ${on ? 'bg-white shadow-[inset_3px_0_0_#7c3aed]' : 'hover:bg-white/70'}`}
                >
                  <span aria-hidden className={`h-3 w-3 rounded-full ${LEVELS[r.level].dot}`} />
                  <span className="min-w-0">
                    <span className={`block font-semibold tracking-tight ${r.level === 'hors' ? 'text-slate-500' : 'text-ink'}`}>{r.title}</span>
                    <span className="mt-0.5 block text-[13px] text-slate-500">{LEVELS[r.level].label}</span>
                  </span>
                  <span className="font-mono text-[12px] text-violet-700">{r.ref}</span>
                </button>
                {on && (
                  <div className="border-t border-hairline bg-white px-4 py-6 lg:hidden">
                    <Detail row={r} />
                  </div>
                )}
              </li>
            );
          })}
        </ul>
        <div className="hidden lg:block">
          <div id={`${base}-detail`} aria-live="polite" className="sticky top-[136px] rounded-[20px] bg-white p-8 ring-1 ring-hairline shadow-[0_30px_60px_-40px_rgba(30,27,75,0.35)]">
            <Detail row={current} />
          </div>
        </div>
      </div>
    </div>
  );
}
