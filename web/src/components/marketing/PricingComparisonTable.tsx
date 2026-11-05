'use client';

import { Check, ChevronDown, Minus } from 'lucide-react';
import { FEATURE_CATEGORIES, type FeatureValue } from '../../lib/pricing';

function Cell({ value }: { value: FeatureValue }) {
  if (value === true) return <Check size={18} aria-label="Inclus" className="mx-auto text-violet-600" />;
  if (value === false) return <Minus size={18} aria-label="Non inclus" className="mx-auto text-slate-300" />;
  return <span className="text-xs font-bold text-emerald-700">{value}</span>;
}

/**
 * The detailed comparison, grouped by category (mirroring the three Humely products plus two
 * cross-cutting groups) rather than one long undifferentiated list. Each category is a collapsible
 * `<details>` — on mobile this replaces a cramped, horizontally-scrolled table with something that
 * actually fits: short category headers, one opened by default, the rest a tap away. On desktop the
 * same markup reads as a clean grouped table; there is no separate mobile layout to keep in sync.
 */
export function PricingComparisonTable() {
  return (
    <div>
      <div className="mb-4 flex flex-wrap items-center justify-center gap-x-5 gap-y-1.5 text-xs text-slate-500">
        <span className="flex items-center gap-1.5"><Check size={13} aria-hidden className="text-violet-600" />Inclus</span>
        <span className="flex items-center gap-1.5"><Minus size={13} aria-hidden className="text-slate-300" />Non inclus</span>
        <span>Texte = précision sur ce qui est inclus</span>
      </div>

      <div className="overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-sm">
        <div className="grid grid-cols-[1fr_88px_88px] items-center gap-3 border-b border-slate-200 bg-slate-50 px-5 py-3 text-xs font-semibold text-slate-600 sm:grid-cols-[1fr_120px_120px]">
          <span>Fonctionnalité</span>
          <span className="text-center">Essentiel</span>
          <span className="rounded-md bg-violet-100 py-1 text-center text-violet-700">Pro</span>
        </div>

        <div className="divide-y divide-slate-100">
          {FEATURE_CATEGORIES.map((category, i) => (
            <details key={category.id} open={i === 0} className="group">
              <summary className="flex cursor-pointer list-none items-center justify-between gap-3 px-5 py-4 text-sm font-semibold text-slate-900 outline-none hover:bg-slate-50 focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-violet-400">
                {category.label}
                <ChevronDown size={16} aria-hidden className="shrink-0 text-slate-400 transition-transform group-open:rotate-180" />
              </summary>
              <div className="divide-y divide-slate-50 border-t border-slate-100 bg-slate-50/30">
                {category.rows.map((row) => (
                  <div key={row.label} className="grid grid-cols-[1fr_88px_88px] items-center gap-3 px-5 py-3 text-sm sm:grid-cols-[1fr_120px_120px]">
                    <span className="min-w-0">
                      <span className="block text-slate-700">{row.label}</span>
                      {row.hint && <span className="mt-0.5 block text-xs leading-4 text-slate-400">{row.hint}</span>}
                    </span>
                    <span className="text-center"><Cell value={row.essentiel} /></span>
                    <span className="rounded-md bg-violet-50/50 py-1.5 text-center"><Cell value={row.pro} /></span>
                  </div>
                ))}
              </div>
            </details>
          ))}
        </div>
      </div>
    </div>
  );
}
